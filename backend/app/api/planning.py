from datetime import date

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session

from app import models, schemas
from app.api.deps import get_current_user
from app.db.session import get_db
from app.services.calculations import (
    apply_goal_rules,
    apply_task_rules,
    check_auto_achievements,
    goal_completion,
    goal_effective_status,
    missed_analysis,
    owned,
    serialize_goal,
    serialize_task,
    sync_missed_targets,
    sync_overdue_tasks,
    sync_task_session,
)

router = APIRouter(prefix="/api", tags=["Goals, tasks and missed targets"])


def _goal_payload(db: Session, goal: models.Goal) -> dict:
    children = db.scalars(select(models.Goal).where(models.Goal.parent_id == goal.id)).all()
    tasks = db.scalars(select(models.DailyTask).where(models.DailyTask.goal_id == goal.id)).all()
    return serialize_goal(goal, list(children), list(tasks))


def _validate_goal_links(db: Session, user_id: int, payload: dict, current: models.Goal | None = None) -> None:
    track_id = payload.get("track_id", current.track_id if current else None)
    if track_id is not None:
        owned(db, models.LearningTrack, track_id, user_id, "Track")
    parent_id = payload.get("parent_id", current.parent_id if current else None)
    level = payload.get("level", current.level if current else None)
    if parent_id is not None:
        parent = owned(db, models.Goal, parent_id, user_id, "Parent goal")
        if parent.id == (current.id if current else None):
            raise HTTPException(status_code=422, detail="A goal cannot be its own parent")
        if level == "yearly":
            raise HTTPException(status_code=422, detail="Yearly goals cannot have a parent goal")
        if level == "monthly" and parent.level != "yearly":
            raise HTTPException(status_code=422, detail="Monthly goals must belong to a yearly goal")
        if level == "weekly" and parent.level != "monthly":
            raise HTTPException(status_code=422, detail="Weekly goals must belong to a monthly goal")
    start_date = payload.get("start_date", current.start_date if current else None)
    deadline = payload.get("deadline", current.deadline if current else None)
    if start_date and deadline and deadline < start_date:
        raise HTTPException(status_code=422, detail="Deadline must be on or after the start date")


@router.get("/goals", response_model=list[schemas.GoalOut])
def list_goals(
    level: str | None = None,
    status_filter: str | None = Query(default=None, alias="status"),
    track_id: int | None = None,
    parent_id: int | None = None,
    search: str | None = None,
    include_archived: bool = False,
    current_user: models.User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    query = select(models.Goal).where(models.Goal.user_id == current_user.id)
    if level:
        query = query.where(models.Goal.level == level)
    if track_id:
        query = query.where(models.Goal.track_id == track_id)
    if parent_id:
        query = query.where(models.Goal.parent_id == parent_id)
    if search:
        like = f"%{search.strip()}%"
        query = query.where(or_(models.Goal.title.ilike(like), models.Goal.description.ilike(like), models.Goal.category.ilike(like)))
    if not include_archived:
        query = query.where(models.Goal.status != "archived")
    goals = db.scalars(query.order_by(models.Goal.deadline.asc(), models.Goal.id.desc())).all()
    result = [_goal_payload(db, goal) for goal in goals]
    if status_filter:
        result = [item for item in result if item["effective_status"] == status_filter]
    return result


@router.post("/goals", response_model=schemas.GoalOut, status_code=201)
def create_goal(payload: schemas.GoalCreate, current_user: models.User = Depends(get_current_user), db: Session = Depends(get_db)):
    data = payload.model_dump()
    _validate_goal_links(db, current_user.id, data)
    goal = models.Goal(user_id=current_user.id, **data)
    apply_goal_rules(goal)
    db.add(goal)
    db.flush()
    db.commit()
    db.refresh(goal)
    check_auto_achievements(db, current_user.id)
    db.commit()
    return _goal_payload(db, goal)


@router.get("/goals/{goal_id}", response_model=schemas.GoalOut)
def get_goal(goal_id: int, current_user: models.User = Depends(get_current_user), db: Session = Depends(get_db)):
    goal = owned(db, models.Goal, goal_id, current_user.id, "Goal")
    return _goal_payload(db, goal)


@router.put("/goals/{goal_id}", response_model=schemas.GoalOut)
def update_goal(goal_id: int, payload: schemas.GoalUpdate, current_user: models.User = Depends(get_current_user), db: Session = Depends(get_db)):
    goal = owned(db, models.Goal, goal_id, current_user.id, "Goal")
    data = payload.model_dump(exclude_unset=True)
    _validate_goal_links(db, current_user.id, data, goal)
    for key, value in data.items():
        setattr(goal, key, value)
    apply_goal_rules(goal)
    db.flush()
    check_auto_achievements(db, current_user.id)
    sync_missed_targets(db, current_user)
    db.commit()
    db.refresh(goal)
    return _goal_payload(db, goal)


@router.delete("/goals/{goal_id}", response_model=schemas.MessageOut)
def delete_goal(goal_id: int, current_user: models.User = Depends(get_current_user), db: Session = Depends(get_db)):
    goal = owned(db, models.Goal, goal_id, current_user.id, "Goal")
    db.delete(goal)
    db.commit()
    return {"message": "Goal deleted"}


# ---------- Tasks ----------
def _validate_task_links(db: Session, user_id: int, data: dict, task: models.DailyTask | None = None) -> None:
    goal_id = data.get("goal_id", task.goal_id if task else None)
    if goal_id is not None:
        owned(db, models.Goal, goal_id, user_id, "Goal")
    skill_id = data.get("skill_id", task.skill_id if task else None)
    track_id = data.get("track_id", task.track_id if task else None)
    skill = owned(db, models.Skill, skill_id, user_id, "Skill") if skill_id is not None else None
    if track_id is not None:
        owned(db, models.LearningTrack, track_id, user_id, "Track")
    if skill is not None and track_id is None:
        data["track_id"] = skill.track_id


@router.get("/tasks", response_model=list[schemas.TaskOut])
def list_tasks(
    date_from: date | None = None,
    date_to: date | None = None,
    status_filter: str | None = Query(default=None, alias="status"),
    track_id: int | None = None,
    skill_id: int | None = None,
    goal_id: int | None = None,
    search: str | None = None,
    current_user: models.User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    sync_overdue_tasks(db, current_user.id)
    db.commit()
    query = select(models.DailyTask).where(models.DailyTask.user_id == current_user.id)
    if date_from:
        query = query.where(models.DailyTask.task_date >= date_from)
    if date_to:
        query = query.where(models.DailyTask.task_date <= date_to)
    if track_id:
        query = query.where(models.DailyTask.track_id == track_id)
    if skill_id:
        query = query.where(models.DailyTask.skill_id == skill_id)
    if goal_id:
        query = query.where(models.DailyTask.goal_id == goal_id)
    if search:
        like = f"%{search.strip()}%"
        query = query.where(or_(models.DailyTask.title.ilike(like), models.DailyTask.description.ilike(like)))
    tasks = db.scalars(query.order_by(models.DailyTask.task_date.asc(), models.DailyTask.id.asc())).all()
    result = [serialize_task(task) for task in tasks]
    if status_filter == "rescheduled":
        result = [item for item in result if item["was_rescheduled"]]
    elif status_filter:
        result = [item for item in result if item["status"] == status_filter]
    return result


@router.post("/tasks", response_model=schemas.TaskOut, status_code=201)
def create_task(payload: schemas.TaskCreate, current_user: models.User = Depends(get_current_user), db: Session = Depends(get_db)):
    data = payload.model_dump()
    _validate_task_links(db, current_user.id, data)
    task = models.DailyTask(user_id=current_user.id, **data)
    apply_task_rules(task)
    db.add(task)
    db.flush()
    sync_task_session(db, task)
    db.commit()
    db.refresh(task)
    check_auto_achievements(db, current_user.id)
    db.commit()
    return serialize_task(task)


@router.put("/tasks/{task_id}", response_model=schemas.TaskOut)
def update_task(task_id: int, payload: schemas.TaskUpdate, current_user: models.User = Depends(get_current_user), db: Session = Depends(get_db)):
    task = owned(db, models.DailyTask, task_id, current_user.id, "Task")
    data = payload.model_dump(exclude_unset=True)
    _validate_task_links(db, current_user.id, data, task)

    reschedule_to = data.get("rescheduled_to")
    new_status = data.get("status")
    if reschedule_to is not None and reschedule_to != task.task_date and new_status in (None, "pending"):
        data["rescheduled_from"] = task.task_date
        data["task_date"] = reschedule_to
        data["status"] = "pending"
        data["actual_minutes"] = 0
        data["missed_reason"] = ""

    for key, value in data.items():
        setattr(task, key, value)
    apply_task_rules(task)
    db.flush()
    sync_task_session(db, task)
    if task.status == "missed":
        sync_missed_targets(db, current_user)
    db.commit()
    db.refresh(task)
    check_auto_achievements(db, current_user.id)
    db.commit()
    return serialize_task(task)


@router.delete("/tasks/{task_id}", response_model=schemas.MessageOut)
def delete_task(task_id: int, current_user: models.User = Depends(get_current_user), db: Session = Depends(get_db)):
    task = owned(db, models.DailyTask, task_id, current_user.id, "Task")
    db.delete(task)
    db.commit()
    return {"message": "Task deleted"}


# ---------- Study sessions ----------
def _serialize_session(session: models.StudySession) -> dict:
    return {
        "id": session.id,
        "task_id": session.task_id,
        "skill_id": session.skill_id,
        "skill_name": session.skill.name if session.skill else None,
        "track_id": session.track_id,
        "track_name": session.track.name if session.track else None,
        "session_date": session.session_date,
        "planned_minutes": session.planned_minutes,
        "actual_minutes": session.actual_minutes,
        "source": session.source,
        "notes": session.notes,
        "created_at": session.created_at,
    }


def _validate_session_links(db: Session, user_id: int, data: dict, session: models.StudySession | None = None) -> None:
    skill_id = data.get("skill_id", session.skill_id if session else None)
    track_id = data.get("track_id", session.track_id if session else None)
    skill = owned(db, models.Skill, skill_id, user_id, "Skill") if skill_id is not None else None
    if track_id is not None:
        owned(db, models.LearningTrack, track_id, user_id, "Track")
    if skill is not None and track_id is None:
        data["track_id"] = skill.track_id


@router.get("/sessions", response_model=list[schemas.SessionOut])
def list_sessions(
    date_from: date | None = None,
    date_to: date | None = None,
    track_id: int | None = None,
    skill_id: int | None = None,
    current_user: models.User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    query = select(models.StudySession).where(models.StudySession.user_id == current_user.id)
    if date_from:
        query = query.where(models.StudySession.session_date >= date_from)
    if date_to:
        query = query.where(models.StudySession.session_date <= date_to)
    if track_id:
        query = query.where(models.StudySession.track_id == track_id)
    if skill_id:
        query = query.where(models.StudySession.skill_id == skill_id)
    rows = db.scalars(query.order_by(models.StudySession.session_date.desc(), models.StudySession.id.desc())).all()
    return [_serialize_session(row) for row in rows]


@router.post("/sessions", response_model=schemas.SessionOut, status_code=201)
def create_session(payload: schemas.SessionCreate, current_user: models.User = Depends(get_current_user), db: Session = Depends(get_db)):
    data = payload.model_dump()
    _validate_session_links(db, current_user.id, data)
    session = models.StudySession(user_id=current_user.id, source="manual", **data)
    db.add(session)
    db.commit()
    db.refresh(session)
    check_auto_achievements(db, current_user.id)
    db.commit()
    return _serialize_session(session)


@router.put("/sessions/{session_id}", response_model=schemas.SessionOut)
def update_session(session_id: int, payload: schemas.SessionUpdate, current_user: models.User = Depends(get_current_user), db: Session = Depends(get_db)):
    session = owned(db, models.StudySession, session_id, current_user.id, "Study session")
    data = payload.model_dump(exclude_unset=True)
    _validate_session_links(db, current_user.id, data, session)
    for key, value in data.items():
        setattr(session, key, value)
    db.commit()
    db.refresh(session)
    return _serialize_session(session)


@router.delete("/sessions/{session_id}", response_model=schemas.MessageOut)
def delete_session(session_id: int, current_user: models.User = Depends(get_current_user), db: Session = Depends(get_db)):
    session = owned(db, models.StudySession, session_id, current_user.id, "Study session")
    db.delete(session)
    db.commit()
    return {"message": "Study session deleted"}


# ---------- Missed targets ----------
@router.get("/missed-targets")
def list_missed_targets(current_user: models.User = Depends(get_current_user), db: Session = Depends(get_db)):
    sync_overdue_tasks(db, current_user.id)
    db.flush()
    sync_missed_targets(db, current_user)
    db.commit()
    items = db.scalars(
        select(models.MissedTarget)
        .where(models.MissedTarget.user_id == current_user.id)
        .order_by(models.MissedTarget.planned_completion_date.desc(), models.MissedTarget.id.desc())
    ).all()
    analysis = missed_analysis(list(items))
    return {
        "items": [schemas.MissedTargetOut.model_validate(item).model_dump() for item in items],
        **analysis,
    }


@router.post("/missed-targets", response_model=schemas.MissedTargetOut, status_code=201)
def create_missed_target(payload: schemas.MissedTargetCreate, current_user: models.User = Depends(get_current_user), db: Session = Depends(get_db)):
    max_id = db.scalar(
        select(func.coalesce(func.max(models.MissedTarget.source_id), 0)).where(
            models.MissedTarget.user_id == current_user.id, models.MissedTarget.source_type == "manual"
        )
    ) or 0
    item = models.MissedTarget(user_id=current_user.id, source_type="manual", source_id=max_id + 1, **payload.model_dump())
    db.add(item)
    db.commit()
    db.refresh(item)
    return item


@router.put("/missed-targets/{item_id}", response_model=schemas.MissedTargetOut)
def update_missed_target(item_id: int, payload: schemas.MissedTargetUpdate, current_user: models.User = Depends(get_current_user), db: Session = Depends(get_db)):
    item = owned(db, models.MissedTarget, item_id, current_user.id, "Missed target")
    for key, value in payload.model_dump(exclude_unset=True).items():
        setattr(item, key, value)
    db.commit()
    db.refresh(item)
    return item


@router.delete("/missed-targets/{item_id}", response_model=schemas.MessageOut)
def delete_missed_target(item_id: int, current_user: models.User = Depends(get_current_user), db: Session = Depends(get_db)):
    item = owned(db, models.MissedTarget, item_id, current_user.id, "Missed target")
    if item.source_type != "manual":
        raise HTTPException(status_code=422, detail="Only manually added missed targets can be deleted")
    db.delete(item)
    db.commit()
    return {"message": "Missed target deleted"}
