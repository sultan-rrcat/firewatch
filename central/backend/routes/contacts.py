# backend/routes/contacts.py
from fastapi import APIRouter, HTTPException, Depends
from pydantic import BaseModel
from typing import List
import core.db as db
from core.security import get_current_user

router = APIRouter(prefix="/contacts", tags=["contacts"])

class ContactBase(BaseModel):
    name: str
    phone_number: str
    is_primary: bool = False

class ContactResponse(ContactBase):
    id: int

@router.get("/", response_model=List[ContactResponse])
async def get_contacts(user: dict = Depends(get_current_user)):
    async with db.db_pool.acquire() as conn:
        # Order so the primary contact always shows up first
        rows = await conn.fetch("SELECT id, name, phone_number, is_primary FROM emergency_contacts ORDER BY is_primary DESC, id ASC")
    return [dict(r) for r in rows]

@router.post("/")
async def create_contact(contact: ContactBase, user: dict = Depends(get_current_user)):
    async with db.db_pool.acquire() as conn:
        async with conn.transaction():
            # If this is set to primary, remove primary status from everyone else
            if contact.is_primary:
                await conn.execute("UPDATE emergency_contacts SET is_primary = FALSE")
                
            await conn.execute(
                "INSERT INTO emergency_contacts (name, phone_number, is_primary) VALUES ($1, $2, $3)",
                contact.name, contact.phone_number, contact.is_primary
            )
    return {"status": "success", "message": "Contact added"}

@router.put("/{contact_id}")
async def update_contact(contact_id: int, contact: ContactBase, user: dict = Depends(get_current_user)):
    async with db.db_pool.acquire() as conn:
        async with conn.transaction():
            if contact.is_primary:
                await conn.execute("UPDATE emergency_contacts SET is_primary = FALSE")
                
            await conn.execute(
                "UPDATE emergency_contacts SET name = $1, phone_number = $2, is_primary = $3 WHERE id = $4",
                contact.name, contact.phone_number, contact.is_primary, contact_id
            )
    return {"status": "success", "message": "Contact updated"}

@router.delete("/{contact_id}")
async def delete_contact(contact_id: int, user: dict = Depends(get_current_user)):
    async with db.db_pool.acquire() as conn:
        await conn.execute("DELETE FROM emergency_contacts WHERE id = $1", contact_id)
    return {"status": "success", "message": "Contact deleted"}