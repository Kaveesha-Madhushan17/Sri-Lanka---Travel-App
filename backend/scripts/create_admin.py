"""Create an admin account (or promote an existing user to role='admin').

Usage:
  docker compose exec backend python scripts/create_admin.py admin@toursri.lk "Admin" "StrongPass123!"
"""

import asyncio
import sys

from sqlalchemy import select

from app.core.security import hash_password
from app.db.session import SessionLocal, engine
from app.models import User


async def create_or_promote(email: str, display_name: str, password: str) -> None:
    normalized = email.lower().strip()
    async with SessionLocal() as db:
        user = await db.scalar(select(User).where(User.email == normalized))
        if user is None:
            user = User(
                email=normalized,
                password_hash=hash_password(password),
                display_name=display_name.strip(),
                role="admin",
            )
            db.add(user)
            action = "Created"
        else:
            user.role = "admin"
            if password:
                user.password_hash = hash_password(password)
            action = "Promoted"
        await db.commit()
    await engine.dispose()
    print(f"{action} admin user: {normalized}")


if __name__ == "__main__":
    if len(sys.argv) < 4:
        print("Usage: python scripts/create_admin.py <email> <display_name> <password>")
        sys.exit(1)
    asyncio.run(create_or_promote(sys.argv[1], sys.argv[2], sys.argv[3]))
