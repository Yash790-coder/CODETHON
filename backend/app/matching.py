import json


def overlap_score(left: str, right: str) -> float:
    if not isinstance(left, str):
        left = ", ".join(getattr(skill, "name", str(skill)) for skill in left)
    if not isinstance(right, str):
        right = ", ".join(getattr(skill, "name", str(skill)) for skill in right)
    a = {part.strip().casefold() for part in left.replace(";", ",").split(",") if part.strip()}
    b = {part.strip().casefold() for part in right.replace(";", ",").split(",") if part.strip()}
    return round(100 * len(a & b) / len(a | b), 2) if a and b else 0.0


def investor_startup_score(investor, startup) -> tuple[float, dict[str, float]]:
    industry = 100.0 if startup.industry.casefold() in {
        part.strip().casefold() for part in investor.industries.split(",") if part.strip()
    } else 0.0
    low, high, goal = investor.min_investment, investor.max_investment, startup.funding_goal
    if goal and high and low <= goal <= high:
        funding = 100.0
    elif goal and low and goal < low:
        funding = round(100 * goal / low, 2)
    elif goal and high and goal > high:
        funding = round(100 * high / goal, 2)
    else:
        funding = 0.0
    location = 100.0 if not investor.location or investor.location.casefold() == startup.location.casefold() else 0.0
    preferred_stages = {part.strip().casefold() for part in investor.stages.split(",") if part.strip()}
    stage = 100.0 if not preferred_stages or startup.stage.casefold() in preferred_stages else 0.0
    criteria = {"industry": industry, "funding": funding, "location": location, "stage": stage}
    return round(sum(criteria.values()) / len(criteria), 2), criteria


def startup_freelancer_score(project, freelancer) -> tuple[float, dict[str, float]]:
    skills = overlap_score(project.required_skills, freelancer.skills)
    budget = 100.0 if not freelancer.hourly_rate or not project.budget else (
        100.0 if freelancer.hourly_rate <= project.budget else round(100 * project.budget / freelancer.hourly_rate, 2)
    )
    experience = min(100.0, freelancer.experience_years * 10.0)
    criteria = {"skills": skills, "budget": budget, "experience": experience}
    return round(sum(criteria.values()) / len(criteria), 2), criteria


def criteria_json(scores: dict[str, float]) -> str:
    return json.dumps(scores, separators=(",", ":"), sort_keys=True)
