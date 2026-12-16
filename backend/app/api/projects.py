from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import or_, select
from sqlalchemy.orm import Session

from app import models, schemas
from app.api.deps import get_current_user
from app.db.session import get_db
from app.services.calculations import (
    check_auto_achievements,
    owned,
    project_completion,
    serialize_project,
    utcnow,
)

router = APIRouter(prefix="/api", tags=["Projects"])


def _get_project(db: Session, project_id: int, user_id: int) -> models.Project:
    return owned(db, models.Project, project_id, user_id, "Project")


def _set_skills(db: Session, project: models.Project, skill_ids: list[int]) -> None:
    skills = []
    for skill_id in dict.fromkeys(skill_ids):
        skills.append(owned(db, models.Skill, skill_id, project.user_id, "Skill"))
    project.skills = skills


def _enforce_measurable_status(project: models.Project) -> None:
    completion = project_completion(project)
    if project.status == "completed" and completion < 100:
        project.status = "in_progress"


@router.get("/projects", response_model=list[schemas.ProjectOut])
def list_projects(
    status_filter: str | None = Query(default=None, alias="status"),
    category: str | None = None,
    search: str | None = None,
    current_user: models.User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    query = select(models.Project).where(models.Project.user_id == current_user.id)
    if category:
        query = query.where(models.Project.category == category)
    if search:
        like = f"%{search.strip()}%"
        query = query.where(or_(models.Project.name.ilike(like), models.Project.description.ilike(like)))
    projects = db.scalars(query.order_by(models.Project.id.desc())).all()
    result = [serialize_project(p) for p in projects]
    if status_filter:
        result = [item for item in result if item["effective_status"] == status_filter or item["status"] == status_filter]
    return result


@router.post("/projects", response_model=schemas.ProjectOut, status_code=201)
def create_project(payload: schemas.ProjectCreate, current_user: models.User = Depends(get_current_user), db: Session = Depends(get_db)):
    data = payload.model_dump(exclude={"skill_ids"})
    project = models.Project(user_id=current_user.id, **data)
    db.add(project)
    db.flush()
    _set_skills(db, project, payload.skill_ids)
    _enforce_measurable_status(project)
    db.flush()
    check_auto_achievements(db, current_user.id)
    db.commit()
    db.refresh(project)
    return serialize_project(project)


@router.get("/projects/{project_id}", response_model=schemas.ProjectOut)
def get_project(project_id: int, current_user: models.User = Depends(get_current_user), db: Session = Depends(get_db)):
    return serialize_project(_get_project(db, project_id, current_user.id))


@router.put("/projects/{project_id}", response_model=schemas.ProjectOut)
def update_project(project_id: int, payload: schemas.ProjectUpdate, current_user: models.User = Depends(get_current_user), db: Session = Depends(get_db)):
    project = _get_project(db, project_id, current_user.id)
    data = payload.model_dump(exclude_unset=True)
    skill_ids = data.pop("skill_ids", None)
    for key, value in data.items():
        setattr(project, key, value)
    if skill_ids is not None:
        _set_skills(db, project, skill_ids)
    _enforce_measurable_status(project)
    db.flush()
    check_auto_achievements(db, current_user.id)
    db.commit()
    db.refresh(project)
    return serialize_project(project)


@router.delete("/projects/{project_id}", response_model=schemas.MessageOut)
def delete_project(project_id: int, current_user: models.User = Depends(get_current_user), db: Session = Depends(get_db)):
    project = _get_project(db, project_id, current_user.id)
    db.delete(project)
    db.commit()
    return {"message": "Project deleted"}


# ---------- Milestones ----------
@router.post("/projects/{project_id}/milestones", response_model=schemas.MilestoneOut, status_code=201)
def create_milestone(project_id: int, payload: schemas.MilestoneCreate, current_user: models.User = Depends(get_current_user), db: Session = Depends(get_db)):
    project = _get_project(db, project_id, current_user.id)
    milestone = models.ProjectMilestone(user_id=current_user.id, project_id=project.id, **payload.model_dump())
    if milestone.completed:
        milestone.completed_at = utcnow()
    db.add(milestone)
    db.flush()
    _enforce_measurable_status(project)
    db.flush()
    check_auto_achievements(db, current_user.id)
    db.commit()
    db.refresh(milestone)
    return milestone


@router.put("/milestones/{milestone_id}", response_model=schemas.MilestoneOut)
def update_milestone(milestone_id: int, payload: schemas.MilestoneUpdate, current_user: models.User = Depends(get_current_user), db: Session = Depends(get_db)):
    milestone = owned(db, models.ProjectMilestone, milestone_id, current_user.id, "Milestone")
    data = payload.model_dump(exclude_unset=True)
    if "completed" in data:
        if data["completed"] and not milestone.completed:
            milestone.completed_at = utcnow()
        elif not data["completed"]:
            milestone.completed_at = None
    for key, value in data.items():
        setattr(milestone, key, value)
    db.flush()
    _enforce_measurable_status(milestone.project)
    db.flush()
    check_auto_achievements(db, current_user.id)
    db.commit()
    db.refresh(milestone)
    return milestone


@router.delete("/milestones/{milestone_id}", response_model=schemas.MessageOut)
def delete_milestone(milestone_id: int, current_user: models.User = Depends(get_current_user), db: Session = Depends(get_db)):
    milestone = owned(db, models.ProjectMilestone, milestone_id, current_user.id, "Milestone")
    db.delete(milestone)
    db.commit()
    return {"message": "Milestone deleted"}


# ---------- Project tasks ----------
@router.post("/projects/{project_id}/tasks", response_model=schemas.ProjectTaskOut, status_code=201)
def create_project_task(project_id: int, payload: schemas.ProjectTaskCreate, current_user: models.User = Depends(get_current_user), db: Session = Depends(get_db)):
    project = _get_project(db, project_id, current_user.id)
    task = models.ProjectTask(user_id=current_user.id, project_id=project.id, **payload.model_dump())
    db.add(task)
    db.flush()
    _enforce_measurable_status(project)
    db.flush()
    check_auto_achievements(db, current_user.id)
    db.commit()
    db.refresh(task)
    return task


@router.put("/project-tasks/{task_id}", response_model=schemas.ProjectTaskOut)
def update_project_task(task_id: int, payload: schemas.ProjectTaskUpdate, current_user: models.User = Depends(get_current_user), db: Session = Depends(get_db)):
    task = owned(db, models.ProjectTask, task_id, current_user.id, "Project task")
    for key, value in payload.model_dump(exclude_unset=True).items():
        setattr(task, key, value)
    db.flush()
    _enforce_measurable_status(task.project)
    db.flush()
    check_auto_achievements(db, current_user.id)
    db.commit()
    db.refresh(task)
    return task


@router.delete("/project-tasks/{task_id}", response_model=schemas.MessageOut)
def delete_project_task(task_id: int, current_user: models.User = Depends(get_current_user), db: Session = Depends(get_db)):
    task = owned(db, models.ProjectTask, task_id, current_user.id, "Project task")
    db.delete(task)
    db.commit()
    return {"message": "Project task deleted"}
