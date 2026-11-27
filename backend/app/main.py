from fastapi import Depends, FastAPI, HTTPException, status
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy import func, or_, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session, joinedload

from app.config import settings
from app.database import Base, engine, get_db
from app.dependencies import get_current_user, require_role
from app.matching import criteria_json, investor_startup_score, startup_freelancer_score
from app.models import (
    Application, FreelancerProfile, InvestmentRequest, InvestorProfile, Message,
    Notification, Project, Skill, StartupProfile, User, UserReport,
)
from app.schemas import (
    ActionInput, LoginInput, MessageInput, ProfileInput, ProjectInput, RegisterInput,
    ReportInput, ReportStatusInput, StatusInput, VerificationInput,
)
from app.security import create_access_token, hash_password, verify_password


Base.metadata.create_all(bind=engine)
app = FastAPI(title="OneOrbit API", version="1.0.0")
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.allowed_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


def user_card(user: User) -> dict:
    data = {"id": user.id, "name": user.name, "role": user.role, "is_verified": user.is_verified}
    if user.investor_profile:
        profile = user.investor_profile
        data["profile"] = {"min_investment": profile.min_investment, "max_investment": profile.max_investment,
                           "industries": profile.industries, "stages": profile.stages, "location": profile.location}
    elif user.startup_profile:
        profile = user.startup_profile
        data["profile"] = {"description": profile.description, "industry": profile.industry,
                           "stage": profile.stage, "funding_goal": profile.funding_goal, "location": profile.location}
    elif user.freelancer_profile:
        profile = user.freelancer_profile
        data["profile"] = {"headline": profile.headline, "skills": profile.skills,
                           "experience_years": profile.experience_years, "hourly_rate": profile.hourly_rate,
                           "availability": profile.availability, "portfolio_url": profile.portfolio_url}
        data["profile"]["skills"] = ", ".join(skill.name for skill in profile.skills)
    else:
        data["profile"] = {}
    return data


def resolve_skills(db: Session, value: str) -> list[Skill]:
    names = list(dict.fromkeys(part.strip() for part in value.replace(";", ",").split(",") if part.strip()))
    skills = []
    for name in names:
        if len(name) > 80:
            raise HTTPException(status_code=422, detail="Each skill must be 80 characters or fewer")
        skill = db.scalar(select(Skill).where(func.lower(Skill.name) == name.casefold()))
        if skill is None:
            skill = Skill(name=name)
            db.add(skill)
            db.flush()
        skills.append(skill)
    return skills


def skill_text(skills: list[Skill]) -> str:
    return ", ".join(skill.name for skill in skills)


@app.get("/api/health")
def health():
    return {"status": "ok"}


@app.post("/api/auth/register", status_code=status.HTTP_201_CREATED)
def register(payload: RegisterInput, db: Session = Depends(get_db)):
    if db.scalar(select(User).where(User.email == payload.email.lower())):
        raise HTTPException(status_code=409, detail="An account with this email already exists")
    user = User(name=payload.name.strip(), email=payload.email.lower(), password_hash=hash_password(payload.password), role=payload.role)
    if payload.role == "investor":
        user.investor_profile = InvestorProfile()
    elif payload.role == "startup":
        user.startup_profile = StartupProfile()
    else:
        user.freelancer_profile = FreelancerProfile()
    db.add(user)
    db.commit()
    db.refresh(user)
    return {"access_token": create_access_token(user.id, user.role), "token_type": "bearer", "user": user_card(user)}


@app.post("/api/auth/login")
def login(payload: LoginInput, db: Session = Depends(get_db)):
    user = db.scalar(select(User).where(User.email == payload.email.lower()))
    if user is None or not verify_password(payload.password, user.password_hash):
        raise HTTPException(status_code=401, detail="Incorrect email or password")
    return {"access_token": create_access_token(user.id, user.role), "token_type": "bearer", "user": user_card(user)}


@app.get("/api/auth/me")
def me(user: User = Depends(get_current_user)):
    return user_card(user)


@app.put("/api/profile")
def update_profile(payload: ProfileInput, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    values = payload.model_dump()
    if user.role == "investor":
        profile = user.investor_profile
        profile.min_investment, profile.max_investment = values["min_investment"], values["max_investment"]
        profile.industries, profile.stages, profile.location = values["industries"], values["stages"], values["location"]
    elif user.role == "startup":
        profile = user.startup_profile
        profile.description, profile.industry = values["description"], values["industry"]
        profile.stage, profile.funding_goal, profile.location = values["stage"], values["funding_goal"], values["location"]
    else:
        profile = user.freelancer_profile
        profile.headline = values["headline"]
        profile.skills = resolve_skills(db, values["skills"])
        profile.experience_years, profile.hourly_rate = values["experience_years"], values["hourly_rate"]
        profile.availability = values["availability"]
        profile.portfolio_url = str(values["portfolio_url"] or "")
    db.commit()
    return user_card(user)


@app.get("/api/discover")
def discover(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    if user.role == "investor":
        prospects = db.scalars(select(User).options(joinedload(User.startup_profile)).where(User.role == "startup")).unique().all()
        results = []
        for target in prospects:
            score, criteria = investor_startup_score(user.investor_profile, target.startup_profile)
            result = user_card(target)
            result.update({"match_score": score, "criteria_scores": criteria})
            results.append(result)
    elif user.role == "startup":
        projects = db.scalars(select(Project).where(Project.startup_id == user.id)).all()
        prospects = db.scalars(select(User).options(joinedload(User.freelancer_profile)).where(User.role == "freelancer")).unique().all()
        results = []
        for target in prospects:
            scores = [startup_freelancer_score(project, target.freelancer_profile) for project in projects]
            score, criteria = max(scores, key=lambda item: item[0]) if scores else (0.0, {"skills": 0.0, "budget": 0.0, "experience": 0.0})
            result = user_card(target)
            result.update({"match_score": score, "criteria_scores": criteria})
            results.append(result)
    else:
        projects = db.scalars(select(Project).where(Project.status == "open")).all()
        results = []
        for project in projects:
            startup = db.get(User, project.startup_id)
            score, criteria = startup_freelancer_score(project, user.freelancer_profile)
            item = {"id": project.id, "title": project.title, "description": project.description,
                    "required_skills": skill_text(project.required_skills), "budget": project.budget,
                    "startup": user_card(startup), "match_score": score, "criteria_scores": criteria}
            results.append(item)
    results.sort(key=lambda item: item["match_score"], reverse=True)
    for rank, result in enumerate(results, start=1):
        result["rank"] = rank
    return results


@app.get("/api/projects")
def list_projects(db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    projects = db.scalars(select(Project).where(Project.status == "open").order_by(Project.created_at.desc())).all()
    return [{"id": project.id, "startup_id": project.startup_id, "title": project.title, "description": project.description,
             "required_skills": skill_text(project.required_skills), "budget": project.budget, "status": project.status} for project in projects]


@app.post("/api/projects", status_code=status.HTTP_201_CREATED)
def create_project(payload: ProjectInput, user: User = Depends(require_role("startup")), db: Session = Depends(get_db)):
    values = payload.model_dump()
    required_skills = resolve_skills(db, values.pop("required_skills"))
    project = Project(startup_id=user.id, **values, required_skills=required_skills)
    db.add(project)
    db.commit()
    db.refresh(project)
    return {"id": project.id, "title": project.title, "description": project.description,
            "required_skills": skill_text(project.required_skills), "budget": project.budget}


@app.post("/api/projects/{project_id}/apply", status_code=status.HTTP_201_CREATED)
def apply_project(project_id: int, payload: ActionInput, user: User = Depends(require_role("freelancer")), db: Session = Depends(get_db)):
    project = db.get(Project, project_id)
    if project is None or project.status != "open":
        raise HTTPException(status_code=404, detail="Open project not found")
    application = Application(project_id=project_id, freelancer_id=user.id, message=payload.message)
    db.add(application)
    db.add(Notification(user_id=project.startup_id, body=f"{user.name} applied to {project.title}"))
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(status_code=409, detail="You have already applied to this project")
    return {"id": application.id, "status": application.status}


@app.get("/api/applications")
def applications(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    if user.role == "freelancer":
        rows = db.scalars(select(Application).where(Application.freelancer_id == user.id).order_by(Application.created_at.desc())).all()
    elif user.role == "startup":
        rows = db.scalars(select(Application).join(Project).where(Project.startup_id == user.id).order_by(Application.created_at.desc())).all()
    else:
        return []
    return [{"id": row.id, "project_id": row.project_id, "freelancer_id": row.freelancer_id,
             "message": row.message, "status": row.status} for row in rows]


@app.patch("/api/applications/{application_id}")
def update_application(application_id: int, payload: StatusInput, user: User = Depends(require_role("startup")), db: Session = Depends(get_db)):
    row = db.get(Application, application_id)
    if row is None or db.get(Project, row.project_id).startup_id != user.id:
        raise HTTPException(status_code=404, detail="Application not found")
    row.status = payload.status
    db.add(Notification(user_id=row.freelancer_id, body=f"Your application was {payload.status}"))
    db.commit()
    return {"id": row.id, "status": row.status}


@app.post("/api/investment-requests/{startup_id}", status_code=status.HTTP_201_CREATED)
def send_interest(startup_id: int, payload: ActionInput, user: User = Depends(require_role("investor")), db: Session = Depends(get_db)):
    startup = db.get(User, startup_id)
    if startup is None or startup.role != "startup":
        raise HTTPException(status_code=404, detail="Startup not found")
    request = InvestmentRequest(startup_id=startup_id, investor_id=user.id, message=payload.message)
    db.add(request)
    db.add(Notification(user_id=startup_id, body=f"{user.name} expressed investment interest"))
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(status_code=409, detail="You have already sent an interest request")
    return {"id": request.id, "status": request.status}


@app.get("/api/investment-requests")
def investment_requests(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    if user.role == "startup":
        rows = db.scalars(select(InvestmentRequest).where(InvestmentRequest.startup_id == user.id)).all()
    elif user.role == "investor":
        rows = db.scalars(select(InvestmentRequest).where(InvestmentRequest.investor_id == user.id)).all()
    else:
        return []
    return [{"id": row.id, "startup_id": row.startup_id, "investor_id": row.investor_id,
             "message": row.message, "status": row.status} for row in rows]


@app.patch("/api/investment-requests/{request_id}")
def update_interest(request_id: int, payload: StatusInput, user: User = Depends(require_role("startup")), db: Session = Depends(get_db)):
    row = db.get(InvestmentRequest, request_id)
    if row is None or row.startup_id != user.id:
        raise HTTPException(status_code=404, detail="Investment request not found")
    row.status = payload.status
    db.add(Notification(user_id=row.investor_id, body=f"Your investment request was {payload.status}"))
    db.commit()
    return {"id": row.id, "status": row.status}


@app.get("/api/messages")
def list_messages(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    rows = db.scalars(select(Message).where(or_(Message.sender_id == user.id, Message.recipient_id == user.id)).order_by(Message.created_at.asc())).all()
    return [{"id": row.id, "sender_id": row.sender_id, "recipient_id": row.recipient_id,
             "body": row.body, "created_at": row.created_at.isoformat()} for row in rows]


@app.post("/api/messages", status_code=status.HTTP_201_CREATED)
def send_message(payload: MessageInput, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    recipient = db.get(User, payload.recipient_id)
    if recipient is None or recipient.id == user.id:
        raise HTTPException(status_code=404, detail="Recipient not found")
    row = Message(sender_id=user.id, recipient_id=recipient.id, body=payload.body)
    db.add(row)
    db.add(Notification(user_id=recipient.id, body=f"New message from {user.name}"))
    db.commit()
    db.refresh(row)
    return {"id": row.id, "sender_id": row.sender_id, "recipient_id": row.recipient_id, "body": row.body}


@app.get("/api/notifications")
def notifications(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    rows = db.scalars(select(Notification).where(Notification.user_id == user.id).order_by(Notification.created_at.desc()).limit(50)).all()
    return [{"id": row.id, "body": row.body, "is_read": row.is_read, "created_at": row.created_at.isoformat()} for row in rows]


@app.post("/api/notifications/{notification_id}/read")
def read_notification(notification_id: int, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    row = db.get(Notification, notification_id)
    if row is None or row.user_id != user.id:
        raise HTTPException(status_code=404, detail="Notification not found")
    row.is_read = True
    db.commit()
    return {"id": row.id, "is_read": row.is_read}


@app.post("/api/reports/{reported_user_id}", status_code=status.HTTP_201_CREATED)
def report_user(
    reported_user_id: int,
    payload: ReportInput,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    target = db.get(User, reported_user_id)
    if target is None or target.id == user.id:
        raise HTTPException(status_code=404, detail="Report target not found")
    report = UserReport(reporter_id=user.id, reported_user_id=target.id, reason=payload.reason)
    db.add(report)
    db.commit()
    db.refresh(report)
    return {"id": report.id, "status": report.status}


@app.get("/api/admin/reports")
def admin_reports(user: User = Depends(require_role("admin")), db: Session = Depends(get_db)):
    reports = db.scalars(select(UserReport).order_by(UserReport.created_at.desc())).all()
    return [
        {
            "id": report.id,
            "reporter_id": report.reporter_id,
            "reported_user_id": report.reported_user_id,
            "reported_name": db.get(User, report.reported_user_id).name,
            "reason": report.reason,
            "status": report.status,
            "created_at": report.created_at.isoformat(),
        }
        for report in reports
    ]


@app.patch("/api/admin/reports/{report_id}")
def moderate_report(
    report_id: int,
    payload: ReportStatusInput,
    user: User = Depends(require_role("admin")),
    db: Session = Depends(get_db),
):
    report = db.get(UserReport, report_id)
    if report is None:
        raise HTTPException(status_code=404, detail="Report not found")
    report.status = payload.status
    db.commit()
    return {"id": report.id, "status": report.status}


@app.get("/api/admin/users")
def admin_users(user: User = Depends(require_role("admin")), db: Session = Depends(get_db)):
    users = db.scalars(select(User).where(User.role != "admin").order_by(User.created_at.desc())).all()
    return [user_card(member) | {"email": member.email} for member in users]


@app.patch("/api/admin/users/{user_id}/verification")
def set_verification(
    user_id: int,
    payload: VerificationInput,
    user: User = Depends(require_role("admin")),
    db: Session = Depends(get_db),
):
    member = db.get(User, user_id)
    if member is None or member.role == "admin":
        raise HTTPException(status_code=404, detail="Member not found")
    member.is_verified = payload.is_verified
    db.commit()
    return {"id": member.id, "is_verified": member.is_verified}
