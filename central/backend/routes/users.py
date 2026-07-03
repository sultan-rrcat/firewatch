# backend/routes/users.py
from uuid import UUID

from fastapi import APIRouter, HTTPException, Depends
from pydantic import BaseModel
from typing import List
import core.db as db
from core.security import get_password_hash, get_current_user

router = APIRouter(prefix="/users", tags=["users"])

class UserResponse(BaseModel):
    id: UUID
    email: str
    role: str

class UserCreate(BaseModel):
    email: str
    password: str
    role: str = "viewer"

class UserUpdate(BaseModel):
    password: str

# Helper to verify admin status
def require_admin(current_user: dict = Depends(get_current_user)):
    if current_user.get("role") != "admin":
        raise HTTPException(status_code=403, detail="Admin privileges required")
    return current_user

@router.get("/", response_model=List[UserResponse])
async def list_users(admin: dict = Depends(require_admin)):
    async with db.db_pool.acquire() as conn:
        rows = await conn.fetch("SELECT id, email, role FROM users ORDER BY created_at DESC")
    return [dict(r) for r in rows]

@router.post("/")
async def create_user(user: UserCreate, admin: dict = Depends(require_admin)):
    async with db.db_pool.acquire() as conn:
        existing = await conn.fetchrow("SELECT id FROM users WHERE email = $1", user.email)
        if existing:
            raise HTTPException(status_code=400, detail="Email already exists")
            
        hashed_pw = get_password_hash(user.password)
        await conn.execute(
            "INSERT INTO users (email, hashed_password, role) VALUES ($1, $2, $3)",
            user.email, hashed_pw, user.role
        )
    return {"status": "success", "message": "User created"}

@router.put("/{user_id}")
async def update_user(user_id: str, payload: UserUpdate, admin: dict = Depends(require_admin)):
    hashed_pw = get_password_hash(payload.password)
    async with db.db_pool.acquire() as conn:
        await conn.execute("UPDATE users SET hashed_password = $1 WHERE id = $2", hashed_pw, user_id)
    return {"status": "success", "message": "Password updated"}

@router.delete("/{user_id}")
async def delete_user(user_id: str, admin: dict = Depends(require_admin)):
    if user_id == admin["sub"]:
        raise HTTPException(status_code=400, detail="Cannot delete your own account")
        
    async with db.db_pool.acquire() as conn:
        await conn.execute("DELETE FROM users WHERE id = $1", user_id)
    return {"status": "success"}