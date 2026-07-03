# backend/routes/auth.py
from fastapi import APIRouter, HTTPException, Depends
from pydantic import BaseModel
import core.db as db
from core.security import verify_password, get_password_hash, create_access_token

router = APIRouter(prefix="/auth", tags=["auth"])

class UserCreate(BaseModel):
    email: str
    password: str

class UserLogin(BaseModel):
    email: str
    password: str

@router.post("/register")
async def register_user(user: UserCreate):
    async with db.db_pool.acquire() as conn:
        # 1. Check if user exists
        existing = await conn.fetchrow("SELECT id FROM users WHERE email = $1", user.email)
        if existing:
            raise HTTPException(status_code=400, detail="Email already registered")
        
        # 2. Hash password and insert
        hashed_pw = get_password_hash(user.password)
        new_user = await conn.fetchrow(
            """
            INSERT INTO users (email, hashed_password) 
            VALUES ($1, $2) RETURNING id, email, role
            """,
            user.email, hashed_pw
        )
    return {"message": "User created successfully", "user_id": str(new_user["id"])}

@router.post("/login")
async def login(user: UserLogin):
    async with db.db_pool.acquire() as conn:
        # 1. Find user
        db_user = await conn.fetchrow("SELECT * FROM users WHERE email = $1", user.email)
        
        # 2. Verify existence and password
        if not db_user or not verify_password(user.password, db_user["hashed_password"]):
            raise HTTPException(status_code=401, detail="Invalid email or password")
        
        # 3. Generate Token
        access_token = create_access_token(
            data={"sub": str(db_user["id"]), "email": db_user["email"], "role": db_user["role"]}
        )
        
    return {"access_token": access_token, "token_type": "bearer"}