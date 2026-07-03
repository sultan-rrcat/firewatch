#app.py 

import os
import subprocess
import time
import asyncio

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles

from routes.incidents import router as incidents_router
from routes.settings import router as settings_router
from routes.auth import router as auth_router
from routes.users import router as user_router
from routes.contacts import router as contacts_router
from routes.cameras import router as cameras_router
from routes.edge import router as edge_router

from services.ws_manager import broadcast_detections
from services.kafka_consumer_service import start_kafka_consumer, stop_kafka_consumer
from services.ws_manager import router as ws_router

from core.db import init_db, close_db
import core.db as db
from core.logging import setup_logging
from core.security import get_password_hash

import config

logger = setup_logging()

vlm_process = None

app = FastAPI()

# Enable CORS
# middleware - code that runs before and after every request
# CORS - Cross Origin Resource Sharing - Is a mechanism that allows to specify which other origins(domains, ports, protocols) are permitted to access their resources.
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"], 
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.mount("/incident_images", StaticFiles(directory=str(config.INCIDENT_IMAGES_DIR)), name="incident_images")

app.include_router(ws_router)
app.include_router(incidents_router)
app.include_router(settings_router)
app.include_router(auth_router)
app.include_router(user_router)
app.include_router(contacts_router)
app.include_router(cameras_router)
app.include_router(edge_router)

@app.get("/")
def root():
    return{"message":"Smoke Detection Backend Running"}

@app.get("/api/health")
def health():
    return {"status": "ok"}
    
@app.on_event("startup")
async def startup():
    global vlm_process
    await init_db()
    
    # 1. Start the DB check (Your existing code)
    async with db.db_pool.acquire() as conn:
        user_count = await conn.fetchval("SELECT COUNT(*) FROM users")
        if user_count == 0:
            default_email = "admin@firewatch.local"
            default_password = "admin"
            hashed_pw = get_password_hash(default_password)
            
            await conn.execute(
                """
                INSERT INTO users (email, hashed_password, role) 
                VALUES ($1, $2, 'admin')
                """,
                default_email, hashed_pw
            )
            logger.info(f"[*] Default admin created -> {default_email} / {default_password}")

    # 2. Start the VLM Server Sidecar
    logger.info(f"[*] Booting VLM Server on port {config.VLM_SERVER_PORT}...")
    cmd = [
        str(config.LLAMA_SERVER_PATH),
        "-m", str(config.VLM_MODEL_PATH),
        "--mmproj", str(config.VLM_MMPROJ_PATH),
        "--port", str(config.VLM_SERVER_PORT),
        "--device", "none", # Remove or change if you start utilizing a GPU
        "--n-gpu-layers", "0",
        "--log-disable",
        "--reasoning", "off",
    ]
    
    # Popen runs it asynchronously in the background
    import requests # Make sure this is imported at the top of app.py!

    # Popen runs it asynchronously in the background
    vlm_process = subprocess.Popen(cmd)
    
    logger.info("[*] Waiting for VLM to load model into CPU memory (this may take 15-45 seconds)...")
    
    # Smart poll the health endpoint until it returns 200 OK
    while True:
        try:
            # llama-server exposes a /health endpoint specifically for this purpose
            resp = requests.get(f"http://127.0.0.1:{config.VLM_SERVER_PORT}/health", timeout=2)
            if resp.status_code == 200:
                break
        except requests.exceptions.RequestException:
            pass # Server hasn't bound to the port yet
        time.sleep(2)
        
    logger.info("[*] VLM Server is warm and ready.")

    # 3. Start the Kafka consumer ONLY AFTER the model is fully loaded
    loop = asyncio.get_running_loop()
    start_kafka_consumer(loop, broadcast_fn=broadcast_detections)
    logger.info("[*] Kafka consumer thread started.")

@app.on_event("shutdown")
async def shutdown():
    global vlm_process
    stop_kafka_consumer()
    await close_db()
    
    if vlm_process:
        logger.info("[*] Terminating VLM Server...")
        vlm_process.terminate()
        vlm_process.wait()


@app.get("/api/version")
def get_version():
    # In the future, you could read this from a VERSION file or config.py
    return {
        "version": "v0.9.1",
        "engine": "FireWatch AI",
        "status": "stable"
    }