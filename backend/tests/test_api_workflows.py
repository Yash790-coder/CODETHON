import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app.database import Base, get_db
from app.main import app
from app.models import User
from app.security import create_access_token, hash_password


@pytest.fixture
def client():
    engine = create_engine(
        "sqlite://",
        connect_args={"check_same_thread": False},
        poolclass=StaticPool,
    )
    testing_session = sessionmaker(bind=engine, autoflush=False, autocommit=False)
    Base.metadata.create_all(bind=engine)

    def override_get_db():
        db = testing_session()
        try:
            yield db
        finally:
            db.close()

    app.dependency_overrides[get_db] = override_get_db
    with TestClient(app) as test_client:
        test_client.app.state.testing_session = testing_session
        yield test_client
    app.dependency_overrides.clear()
    Base.metadata.drop_all(bind=engine)
    engine.dispose()


def register(client, name, role):
    response = client.post("/api/auth/register", json={
        "name": name,
        "email": f"{role}@example.com",
        "password": "secure-password-123",
        "role": role,
    })
    assert response.status_code == 201
    return response.json()["access_token"]


def auth(token):
    return {"Authorization": f"Bearer {token}"}


def test_roles_can_complete_project_and_investment_workflows(client):
    startup_token = register(client, "Orbit Labs", "startup")
    profile = client.put("/api/profile", headers=auth(startup_token), json={
        "description": "Tools for a cleaner energy future",
        "industry": "Climate",
        "stage": "Seed",
        "funding_goal": 250000,
        "location": "Toronto",
    })
    assert profile.status_code == 200

    project = client.post("/api/projects", headers=auth(startup_token), json={
        "title": "Build an analytics dashboard",
        "description": "Create a dashboard for our climate data platform.",
        "required_skills": "React, TypeScript",
        "budget": 120,
    })
    assert project.status_code == 201
    project_id = project.json()["id"]

    freelancer_token = register(client, "Avery", "freelancer")
    freelancer_profile = client.put("/api/profile", headers=auth(freelancer_token), json={
        "headline": "Product-minded frontend engineer",
        "skills": "React, TypeScript",
        "experience_years": 5,
        "hourly_rate": 90,
        "portfolio_url": "",
    })
    assert freelancer_profile.status_code == 200
    discoveries = client.get("/api/discover", headers=auth(freelancer_token))
    assert discoveries.status_code == 200
    assert discoveries.json()[0]["id"] == project_id
    assert discoveries.json()[0]["match_score"] > 0

    application = client.post(
        f"/api/projects/{project_id}/apply",
        headers=auth(freelancer_token),
        json={"message": "I have relevant React experience."},
    )
    assert application.status_code == 201
    application_id = application.json()["id"]
    assert client.post(
        f"/api/projects/{project_id}/apply",
        headers=auth(freelancer_token),
        json={},
    ).status_code == 409
    assert client.patch(
        f"/api/applications/{application_id}",
        headers=auth(startup_token),
        json={"status": "accepted"},
    ).json()["status"] == "accepted"

    investor_token = register(client, "Jordan Capital", "investor")
    client.put("/api/profile", headers=auth(investor_token), json={
        "min_investment": 100000,
        "max_investment": 500000,
        "industries": "Climate",
        "location": "Toronto",
    })
    startup = client.get("/api/discover", headers=auth(investor_token)).json()[0]
    assert startup["match_score"] == 100
    assert startup["rank"] == 1
    interest = client.post(
        f"/api/investment-requests/{startup['id']}",
        headers=auth(investor_token),
        json={"message": "I would like to learn more."},
    )
    assert interest.status_code == 201
    assert client.get("/api/notifications", headers=auth(startup_token)).json()
    report = client.post(
        f"/api/reports/{client.get('/api/auth/me', headers=auth(freelancer_token)).json()['id']}",
        headers=auth(startup_token),
        json={"reason": "This member sent a suspicious message."},
    )
    assert report.status_code == 201
    assert client.post("/api/projects", headers=auth(freelancer_token), json={}).status_code == 403
    assert client.get("/api/auth/me", headers=auth("invalid")).status_code == 401
    assert client.get("/api/admin/reports", headers=auth(startup_token)).status_code == 403

    db = client.app.state.testing_session()
    admin = User(
        name="Admin",
        email="admin@example.com",
        role="admin",
        password_hash=hash_password("very-secure-admin-password"),
    )
    db.add(admin)
    db.commit()
    db.refresh(admin)
    admin_token = create_access_token(admin.id, admin.role)
    db.close()
    reports = client.get("/api/admin/reports", headers=auth(admin_token))
    assert reports.status_code == 200
    report_id = reports.json()[0]["id"]
    assert client.patch(
        f"/api/admin/reports/{report_id}",
        headers=auth(admin_token),
        json={"status": "resolved"},
    ).json()["status"] == "resolved"
    member_id = client.get("/api/auth/me", headers=auth(freelancer_token)).json()["id"]
    assert client.patch(
        f"/api/admin/users/{member_id}/verification",
        headers=auth(admin_token),
        json={"is_verified": True},
    ).json()["is_verified"] is True
