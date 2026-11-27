import pytest

from app.matching import investor_startup_score, overlap_score, startup_freelancer_score


class Investor:
    min_investment = 100_000
    max_investment = 500_000
    industries = "Climate, SaaS"
    stages = ""
    location = "Toronto"


class Startup:
    industry = "Climate"
    funding_goal = 250_000
    location = "Toronto"


class Project:
    required_skills = "React, TypeScript"
    budget = 100


class Freelancer:
    skills = "React, TypeScript, CSS"
    hourly_rate = 80
    experience_years = 5


def test_investor_startup_match_returns_stable_criteria_scores():
    score, criteria = investor_startup_score(Investor(), Startup())

    assert score == 100
    assert criteria == {"industry": 100.0, "funding": 100.0, "location": 100.0, "stage": 100.0}


def test_freelancer_match_uses_skill_overlap_budget_and_experience():
    score, criteria = startup_freelancer_score(Project(), Freelancer())

    assert criteria == {"skills": 66.67, "budget": 100.0, "experience": 50.0}
    assert score == 72.22


@pytest.mark.parametrize(("left", "right", "expected"), [
    ("React, Python", "react; TypeScript", 33.33),
    ("", "Python", 0.0),
    ("", "", 0.0),
])
def test_skill_overlap_is_case_insensitive(left, right, expected):
    assert overlap_score(left, right) == expected
