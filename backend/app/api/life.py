from datetime import date

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import or_, select
from sqlalchemy.orm import Session

from app import models, schemas
from app.api.deps import get_current_user
from app.db.session import get_db
from app.services.calculations import habit_streak, owned

router = APIRouter(prefix="/api", tags=["Personal development and reviews"])


# ---------- Habits ----------
def _habit_payload(habit: models.Habit) -> dict:
    data = schemas.HabitOut.model_validate(habit).model_dump()
    data["current_streak"] = habit_streak(list(habit.logs))
    return data


@router.get("/habits")
def list_habits(include_archived: bool = False, current_user: models.User = Depends(get_current_user), db: Session = Depends(get_db)):
    query = select(models.Habit).where(models.Habit.user_id == current_user.id)
    if not include_archived:
        query = query.where(models.Habit.archived.is_(False))
    habits = db.scalars(query.order_by(models.Habit.id.asc())).all()
    return [_habit_payload(h) for h in habits]


@router.post("/habits", status_code=201)
def create_habit(payload: schemas.HabitCreate, current_user: models.User = Depends(get_current_user), db: Session = Depends(get_db)):
    habit = models.Habit(user_id=current_user.id, **payload.model_dump())
    db.add(habit)
    db.commit()
    db.refresh(habit)
    return _habit_payload(habit)


@router.put("/habits/{habit_id}")
def update_habit(habit_id: int, payload: schemas.HabitUpdate, current_user: models.User = Depends(get_current_user), db: Session = Depends(get_db)):
    habit = owned(db, models.Habit, habit_id, current_user.id, "Habit")
    for key, value in payload.model_dump(exclude_unset=True).items():
        setattr(habit, key, value)
    db.commit()
    db.refresh(habit)
    return _habit_payload(habit)


@router.delete("/habits/{habit_id}", response_model=schemas.MessageOut)
def delete_habit(habit_id: int, current_user: models.User = Depends(get_current_user), db: Session = Depends(get_db)):
    habit = owned(db, models.Habit, habit_id, current_user.id, "Habit")
    db.delete(habit)
    db.commit()
    return {"message": "Habit deleted"}


@router.post("/habits/{habit_id}/logs", response_model=schemas.HabitLogOut, status_code=201)
def upsert_habit_log(habit_id: int, payload: schemas.HabitLogCreate, current_user: models.User = Depends(get_current_user), db: Session = Depends(get_db)):
    habit = owned(db, models.Habit, habit_id, current_user.id, "Habit")
    log = db.scalar(
        select(models.HabitLog).where(models.HabitLog.habit_id == habit.id, models.HabitLog.log_date == payload.log_date)
    )
    if log is None:
        log = models.HabitLog(user_id=current_user.id, habit_id=habit.id, **payload.model_dump())
        db.add(log)
    else:
        for key, value in payload.model_dump().items():
            setattr(log, key, value)
    db.commit()
    db.refresh(log)
    return log


@router.put("/habit-logs/{log_id}", response_model=schemas.HabitLogOut)
def update_habit_log(log_id: int, payload: schemas.HabitLogCreate, current_user: models.User = Depends(get_current_user), db: Session = Depends(get_db)):
    log = owned(db, models.HabitLog, log_id, current_user.id, "Habit log")
    for key, value in payload.model_dump().items():
        setattr(log, key, value)
    db.commit()
    db.refresh(log)
    return log


@router.delete("/habit-logs/{log_id}", response_model=schemas.MessageOut)
def delete_habit_log(log_id: int, current_user: models.User = Depends(get_current_user), db: Session = Depends(get_db)):
    log = owned(db, models.HabitLog, log_id, current_user.id, "Habit log")
    db.delete(log)
    db.commit()
    return {"message": "Habit log deleted"}


# ---------- Books ----------
@router.get("/books", response_model=list[schemas.BookOut])
def list_books(status_filter: str | None = Query(default=None, alias="status"), search: str | None = None, current_user: models.User = Depends(get_current_user), db: Session = Depends(get_db)):
    query = select(models.Book).where(models.Book.user_id == current_user.id)
    if status_filter:
        query = query.where(models.Book.status == status_filter)
    if search:
        like = f"%{search.strip()}%"
        query = query.where(or_(models.Book.title.ilike(like), models.Book.author.ilike(like)))
    return db.scalars(query.order_by(models.Book.id.desc())).all()


@router.post("/books", response_model=schemas.BookOut, status_code=201)
def create_book(payload: schemas.BookCreate, current_user: models.User = Depends(get_current_user), db: Session = Depends(get_db)):
    book = models.Book(user_id=current_user.id, **payload.model_dump())
    db.add(book)
    db.commit()
    db.refresh(book)
    return book


@router.put("/books/{book_id}", response_model=schemas.BookOut)
def update_book(book_id: int, payload: schemas.BookUpdate, current_user: models.User = Depends(get_current_user), db: Session = Depends(get_db)):
    book = owned(db, models.Book, book_id, current_user.id, "Book")
    for key, value in payload.model_dump(exclude_unset=True).items():
        setattr(book, key, value)
    db.commit()
    db.refresh(book)
    return book


@router.delete("/books/{book_id}", response_model=schemas.MessageOut)
def delete_book(book_id: int, current_user: models.User = Depends(get_current_user), db: Session = Depends(get_db)):
    book = owned(db, models.Book, book_id, current_user.id, "Book")
    db.delete(book)
    db.commit()
    return {"message": "Book deleted"}


# ---------- Personal milestones ----------
@router.get("/personal-milestones", response_model=list[schemas.PersonalMilestoneOut])
def list_personal_milestones(current_user: models.User = Depends(get_current_user), db: Session = Depends(get_db)):
    return db.scalars(
        select(models.PersonalMilestone).where(models.PersonalMilestone.user_id == current_user.id).order_by(models.PersonalMilestone.id.desc())
    ).all()


@router.post("/personal-milestones", response_model=schemas.PersonalMilestoneOut, status_code=201)
def create_personal_milestone(payload: schemas.PersonalMilestoneCreate, current_user: models.User = Depends(get_current_user), db: Session = Depends(get_db)):
    item = models.PersonalMilestone(user_id=current_user.id, **payload.model_dump())
    db.add(item)
    db.commit()
    db.refresh(item)
    return item


@router.put("/personal-milestones/{milestone_id}", response_model=schemas.PersonalMilestoneOut)
def update_personal_milestone(milestone_id: int, payload: schemas.PersonalMilestoneUpdate, current_user: models.User = Depends(get_current_user), db: Session = Depends(get_db)):
    item = owned(db, models.PersonalMilestone, milestone_id, current_user.id, "Personal milestone")
    for key, value in payload.model_dump(exclude_unset=True).items():
        setattr(item, key, value)
    db.commit()
    db.refresh(item)
    return item


@router.delete("/personal-milestones/{milestone_id}", response_model=schemas.MessageOut)
def delete_personal_milestone(milestone_id: int, current_user: models.User = Depends(get_current_user), db: Session = Depends(get_db)):
    item = owned(db, models.PersonalMilestone, milestone_id, current_user.id, "Personal milestone")
    db.delete(item)
    db.commit()
    return {"message": "Personal milestone deleted"}


# ---------- Reviews ----------
@router.get("/reviews", response_model=list[schemas.ReviewOut])
def list_reviews(
    review_type: str | None = None,
    date_from: date | None = None,
    date_to: date | None = None,
    current_user: models.User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    query = select(models.Review).where(models.Review.user_id == current_user.id)
    if review_type:
        query = query.where(models.Review.review_type == review_type)
    if date_from:
        query = query.where(models.Review.period_start >= date_from)
    if date_to:
        query = query.where(models.Review.period_end <= date_to)
    return db.scalars(query.order_by(models.Review.period_start.desc(), models.Review.id.desc())).all()


@router.post("/reviews", response_model=schemas.ReviewOut, status_code=201)
def upsert_review(payload: schemas.ReviewCreate, current_user: models.User = Depends(get_current_user), db: Session = Depends(get_db)):
    if payload.period_end < payload.period_start:
        raise HTTPException(status_code=422, detail="period_end must be on or after period_start")
    existing = db.scalar(
        select(models.Review).where(
            models.Review.user_id == current_user.id,
            models.Review.review_type == payload.review_type,
            models.Review.period_start == payload.period_start,
        )
    )
    data = payload.model_dump()
    if existing is None:
        review = models.Review(user_id=current_user.id, **data)
        db.add(review)
    else:
        review = existing
        for key, value in data.items():
            setattr(review, key, value)
    db.commit()
    db.refresh(review)
    return review


@router.put("/reviews/{review_id}", response_model=schemas.ReviewOut)
def update_review(review_id: int, payload: schemas.ReviewUpdate, current_user: models.User = Depends(get_current_user), db: Session = Depends(get_db)):
    review = owned(db, models.Review, review_id, current_user.id, "Review")
    for key, value in payload.model_dump(exclude_unset=True).items():
        setattr(review, key, value)
    if review.period_end < review.period_start:
        raise HTTPException(status_code=422, detail="period_end must be on or after period_start")
    db.commit()
    db.refresh(review)
    return review


@router.delete("/reviews/{review_id}", response_model=schemas.MessageOut)
def delete_review(review_id: int, current_user: models.User = Depends(get_current_user), db: Session = Depends(get_db)):
    review = owned(db, models.Review, review_id, current_user.id, "Review")
    db.delete(review)
    db.commit()
    return {"message": "Review deleted"}
