from sqlalchemy.orm import Session

from app import models

DEFAULT_TRACKS = [
    {
        "name": "Backend Engineering",
        "description": "Build reliable APIs, data models and deployments.",
        "color": "#6366f1",
        "icon": "server",
        "priority": 1,
        "skills": [
            "Python",
            "FastAPI",
            "PostgreSQL",
            "SQL",
            "Git and GitHub",
            "Linux",
            "Docker",
            "REST APIs",
            "Authentication",
            "JWT",
            "Testing",
            "Deployment",
        ],
    },
    {
        "name": "Ethical Hacking",
        "description": "Understand systems and test them for security weaknesses.",
        "color": "#14b8a6",
        "icon": "shield",
        "priority": 1,
        "skills": [
            "Networking",
            "Linux",
            "TCP/IP",
            "DNS",
            "HTTP and HTTPS",
            "OWASP Top 10",
            "Web application security",
            "Authentication and authorization",
            "Vulnerability assessment",
            "Penetration testing",
            "Security reporting",
            "Practical labs",
        ],
    },
]

DEFAULT_ASSESSMENT_TYPES = [
    "Theory test",
    "Coding challenge",
    "SQL exercise",
    "API development test",
    "Networking exercise",
    "Linux exercise",
    "Cybersecurity lab",
    "Project assessment",
]

DEFAULT_FINANCE_CATEGORIES = {
    "income": ["Salary", "Internship", "Freelancing", "Other income"],
    "expense": [
        "Education",
        "Courses",
        "Certifications",
        "Internet",
        "Equipment",
        "Personal expenses",
        "Other expenses",
    ],
}


def seed_user_defaults(db: Session, user: models.User) -> None:
    """Create editable starter tracks, skills, assessment types and finance categories."""
    for track_data in DEFAULT_TRACKS:
        track = models.LearningTrack(
            user_id=user.id,
            name=track_data["name"],
            description=track_data["description"],
            color=track_data["color"],
            icon=track_data["icon"],
            priority=track_data["priority"],
        )
        db.add(track)
        db.flush()
        for skill_name in track_data["skills"]:
            db.add(
                models.Skill(
                    user_id=user.id,
                    track_id=track.id,
                    name=skill_name,
                    description="",
                    current_level=1,
                    target_level=4,
                )
            )

    for name in DEFAULT_ASSESSMENT_TYPES:
        db.add(models.AssessmentType(user_id=user.id, name=name))

    for category_type, names in DEFAULT_FINANCE_CATEGORIES.items():
        for name in names:
            db.add(models.FinanceCategory(user_id=user.id, name=name, type=category_type))
