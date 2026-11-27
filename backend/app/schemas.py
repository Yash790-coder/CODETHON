from typing import Literal

from pydantic import BaseModel, ConfigDict, EmailStr, Field, HttpUrl, field_validator, model_validator


Role = Literal["investor", "startup", "freelancer"]


class RegisterInput(BaseModel):
    name: str = Field(min_length=2, max_length=160)
    email: EmailStr
    password: str = Field(min_length=10, max_length=128)
    role: Role


class LoginInput(BaseModel):
    email: EmailStr
    password: str


class ProfileInput(BaseModel):
    min_investment: int = Field(default=0, ge=0)
    max_investment: int = Field(default=0, ge=0)
    industries: str = Field(default="", max_length=1000)
    stages: str = Field(default="", max_length=500)
    location: str = Field(default="", max_length=160)
    description: str = Field(default="", max_length=5000)
    industry: str = Field(default="", max_length=100)
    stage: str = Field(default="", max_length=80)
    funding_goal: int = Field(default=0, ge=0)
    headline: str = Field(default="", max_length=180)
    skills: str = Field(default="", max_length=2000)
    experience_years: int = Field(default=0, ge=0, le=80)
    hourly_rate: int = Field(default=0, ge=0)
    availability: str = Field(default="Available", max_length=80)
    portfolio_url: HttpUrl | None = None

    @field_validator("portfolio_url", mode="before")
    @classmethod
    def empty_portfolio_url_is_unset(cls, value):
        return None if value == "" else value

    @model_validator(mode="after")
    def validate_investment_range(self):
        if self.min_investment > self.max_investment:
            raise ValueError("Maximum investment must be greater than or equal to minimum investment")
        return self


class ProjectInput(BaseModel):
    title: str = Field(min_length=3, max_length=180)
    description: str = Field(min_length=10, max_length=5000)
    required_skills: str = Field(default="", max_length=2000)
    budget: int = Field(default=0, ge=0)


class ActionInput(BaseModel):
    message: str = Field(default="", max_length=3000)


class StatusInput(BaseModel):
    status: Literal["accepted", "rejected"]


class MessageInput(BaseModel):
    recipient_id: int
    body: str = Field(min_length=1, max_length=5000)


class ReportInput(BaseModel):
    reason: str = Field(min_length=5, max_length=3000)


class ReportStatusInput(BaseModel):
    status: Literal["resolved", "dismissed"]


class VerificationInput(BaseModel):
    is_verified: bool


class UserOutput(BaseModel):
    id: int
    name: str
    email: EmailStr
    role: Role
    model_config = ConfigDict(from_attributes=True)
