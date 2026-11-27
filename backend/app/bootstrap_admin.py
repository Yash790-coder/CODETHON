import os
import sys

from sqlalchemy import select

from app.database import Base, SessionLocal, engine
from app.models import User
from app.security import hash_password


def main():
    email = os.getenv("ADMIN_EMAIL", "").strip().lower()
    password = os.getenv("ADMIN_PASSWORD", "")
    name = os.getenv("ADMIN_NAME", "OneOrbit Admin").strip()
    if not email or len(password) < 16:
        raise SystemExit("Set ADMIN_EMAIL and an ADMIN_PASSWORD of at least 16 characters.")
    Base.metadata.create_all(bind=engine)
    db = SessionLocal()
    try:
        existing = db.scalar(select(User).where(User.email == email))
        if existing:
            if existing.role != "admin":
                raise SystemExit("That email already belongs to a non-admin account.")
            raise SystemExit("An administrator already exists for that email.")
        admin = User(email=email, name=name, role="admin", password_hash=hash_password(password))
        db.add(admin)
        db.commit()
        print(f"Administrator account created for {email}.")
    finally:
        db.close()


if __name__ == "__main__":
    main()
