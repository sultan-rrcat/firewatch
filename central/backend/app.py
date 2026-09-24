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
from services.cleanup_service import retention_cleanup_loop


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
    asyncio.create_task(retention_cleanup_loop())

    await init_db()
    
    # 1. Create Default Admin
    async with db.db_pool.acquire() as conn:
        user_count = await conn.fetchval("SELECT COUNT(*) FROM users")
        if user_count == 0:
            default_email = "admin@firewatch.local"
            hashed_pw = get_password_hash("admin")
            await conn.execute(
                "INSERT INTO users (email, hashed_password, role) VALUES ($1, $2, 'admin')",
                default_email, hashed_pw
            )
            logger.info(f"[*] Default admin created -> {default_email}")

    # 2. Start Kafka Consumer (No VLM to wait for anymore!)
    loop = asyncio.get_running_loop()
    start_kafka_consumer(loop, broadcast_fn=broadcast_detections)
    logger.info("[*] Kafka consumer thread started.")
    
    # 3. Start the background escalation loop
    from services.incident_service import IncidentManager
    loop.create_task(IncidentManager.escalation_loop(broadcast_detections))

@app.on_event("shutdown")
async def shutdown():
    stop_kafka_consumer()
    await close_db()

@app.get("/api/version")
def get_version():
    # In the future, you could read this from a VERSION file or config.py
    return {
        "version": "v0.9.1",
        "engine": "FireWatch AI",
        "status": "stable"
    }