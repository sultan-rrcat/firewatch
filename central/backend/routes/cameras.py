# backend/routes/cameras.py
from fastapi import APIRouter, Depends
from pydantic import BaseModel
import core.db as db
from core.security import get_current_user

router = APIRouter(prefix="/cameras", tags=["cameras"])

class CameraCreate(BaseModel):
    name: str
    location: str

class CameraUpdate(BaseModel):
    name: str
    location: str

@router.get("/")
async def get_cameras(user: dict = Depends(get_current_user)):
    async with db.db_pool.acquire() as conn:
        rows = await conn.fetch("SELECT * FROM cameras ORDER BY name ASC")
    return [{**dict(r), "id": str(r["id"])} for r in rows]

@router.post("/")
async def create_camera(payload: CameraCreate, user: dict = Depends(get_current_user)):
    async with db.db_pool.acquire() as conn:
        new_id = await conn.fetchval(
            "INSERT INTO cameras (name, location) VALUES ($1, $2) RETURNING id",
            payload.name, payload.location
        )
    return {"status": "success", "message": "Camera added", "id": str(new_id)}

@router.put("/{camera_id}")
async def update_camera(camera_id: str, payload: CameraUpdate, user: dict = Depends(get_current_user)):
    async with db.db_pool.acquire() as conn:
        await conn.execute(
            "UPDATE cameras SET name = $1, location = $2 WHERE id = $3::uuid",
            payload.name, payload.location, camera_id
        )
    return {"status": "success"}

@router.delete("/{camera_id}")
async def delete_camera(camera_id: str, user: dict = Depends(get_current_user)):
    async with db.db_pool.acquire() as conn:
        await conn.execute("DELETE FROM cameras WHERE id = $1::uuid", camera_id)
    return {"status": "success"}