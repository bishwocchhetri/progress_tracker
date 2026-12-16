from fastapi import APIRouter, Depends, Query
from sqlalchemy import select
from sqlalchemy.orm import Session

from app import models, schemas
from app.api.deps import get_current_user
from app.db.session import get_db
from app.services.calculations import check_auto_achievements, owned, study_streak, xp_summary

router = APIRouter(prefix="/api", tags=["Achievements"])


@router.get("/achievements", response_model=list[schemas.AchievementOut])
def list_achievements(
    category: str | None = None,
    verified: bool | None = None,
    current_user: models.User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    check_auto_achievements(db, current_user.id)
    db.commit()
    query = select(models.Achievement).where(models.Achievement.user_id == current_user.id)
    if category:
        query = query.where(models.Achievement.category == category)
    if verified is not None:
        query = query.where(models.Achievement.verified.is_(verified))
    return db.scalars(query.order_by(models.Achievement.achieved_on.desc(), models.Achievement.id.desc())).all()


@router.get("/achievements/summary")
def achievements_summary(current_user: models.User = Depends(get_current_user), db: Session = Depends(get_db)):
    check_auto_achievements(db, current_user.id)
    db.commit()
    achievements = db.scalars(
        select(models.Achievement).where(models.Achievement.user_id == current_user.id).order_by(models.Achievement.achieved_on.desc())
    ).all()
    summary = xp_summary(list(achievements))
    categories: dict[str, int] = {}
    for item in achievements:
        categories[item.category] = categories.get(item.category, 0) + 1
    return {
        **summary,
        "achievement_count": len(achievements),
        "verified_count": sum(1 for a in achievements if a.verified),
        "pending_verification": sum(1 for a in achievements if not a.verified),
        "streak_days": study_streak(db, current_user.id),
        "categories": categories,
        "gamification_enabled": current_user.gamification_enabled,
        "recent": [schemas.AchievementOut.model_validate(a).model_dump() for a in achievements[:5]],
    }


@router.post("/achievements", response_model=schemas.AchievementOut, status_code=201)
def create_achievement(payload: schemas.AchievementCreate, current_user: models.User = Depends(get_current_user), db: Session = Depends(get_db)):
    item = models.Achievement(user_id=current_user.id, auto_awarded=False, **payload.model_dump())
    db.add(item)
    db.commit()
    db.refresh(item)
    return item


@router.put("/achievements/{achievement_id}", response_model=schemas.AchievementOut)
def update_achievement(achievement_id: int, payload: schemas.AchievementUpdate, current_user: models.User = Depends(get_current_user), db: Session = Depends(get_db)):
    item = owned(db, models.Achievement, achievement_id, current_user.id, "Achievement")
    for key, value in payload.model_dump(exclude_unset=True).items():
        setattr(item, key, value)
    db.commit()
    db.refresh(item)
    return item


@router.delete("/achievements/{achievement_id}", response_model=schemas.MessageOut)
def delete_achievement(achievement_id: int, current_user: models.User = Depends(get_current_user), db: Session = Depends(get_db)):
    item = owned(db, models.Achievement, achievement_id, current_user.id, "Achievement")
    db.delete(item)
    db.commit()
    return {"message": "Achievement deleted"}
