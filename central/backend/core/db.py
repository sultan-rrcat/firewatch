#central/backend/core/db.py

import asyncpg
from dotenv import load_dotenv
import os
from pathlib import Path

db_pool: asyncpg.Pool | None = None

load_dotenv()

async def init_db():
    global db_pool

    db_pool = await asyncpg.create_pool(
        host=os.getenv("DB_HOST"),
        port=int(os.getenv("DB_PORT", "5432")),
        database=os.getenv("DB_NAME"),
        user=os.getenv("DB_USER"),
        password=os.getenv("DB_PASSWORD"),
    )

async def close_db():
    global db_pool

    if db_pool:
        await db_pool.close()
