from datetime import date

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import or_, select
from sqlalchemy.orm import Session

from app import models, schemas
from app.api.deps import get_current_user
from app.db.session import get_db
from app.services.calculations import (
    assessment_percentage,
    check_auto_achievements,
    owned,
    serialize_assessment,
    serialize_skill,
    track_progress,
    utcnow,
)

router = APIRouter(prefix="/api", tags=["Learning, skills and assessments"])


# ---------- Tracks ----------
def _track_payload(db: Session, track: models.LearningTrack) -> dict:
    return {
        "id": track.id,
        "name": track.name,
        "description": track.description,
        "color": track.color,
        "icon": track.icon,
        "priority": track.priority,
        "archived": track.archived,
        "created_at": track.created_at,
        "updated_at": track.updated_at,
        "progress": track_progress(db, track.user_id, track.id),
    }


@router.get("/tracks")
def list_tracks(include_archived: bool = False, current_user: models.User = Depends(get_current_user), db: Session = Depends(get_db)):
    query = select(models.LearningTrack).where(models.LearningTrack.user_id == current_user.id)
    if not include_archived:
        query = query.where(models.LearningTrack.archived.is_(False))
    tracks = db.scalars(query.order_by(models.LearningTrack.priority.asc(), models.LearningTrack.id.asc())).all()
    return [_track_payload(db, track) for track in tracks]


@router.post("/tracks", status_code=201)
def create_track(payload: schemas.TrackCreate, current_user: models.User = Depends(get_current_user), db: Session = Depends(get_db)):
    exists = db.scalar(
        select(models.LearningTrack).where(
            models.LearningTrack.user_id == current_user.id, models.LearningTrack.name == payload.name.strip()
        )
    )
    if exists:
        raise HTTPException(status_code=409, detail="A track with this name already exists")
    data = payload.model_dump()
    data["name"] = data["name"].strip()
    track = models.LearningTrack(user_id=current_user.id, **data)
    db.add(track)
    db.commit()
    db.refresh(track)
    return _track_payload(db, track)


@router.put("/tracks/{track_id}")
def update_track(track_id: int, payload: schemas.TrackUpdate, current_user: models.User = Depends(get_current_user), db: Session = Depends(get_db)):
    track = owned(db, models.LearningTrack, track_id, current_user.id, "Track")
    data = payload.model_dump(exclude_unset=True)
    if "name" in data:
        data["name"] = data["name"].strip()
        duplicate = db.scalar(
            select(models.LearningTrack).where(
                models.LearningTrack.user_id == current_user.id,
                models.LearningTrack.name == data["name"],
                models.LearningTrack.id != track.id,
            )
        )
        if duplicate:
            raise HTTPException(status_code=409, detail="A track with this name already exists")
    for key, value in data.items():
        setattr(track, key, value)
    db.commit()
    db.refresh(track)
    return _track_payload(db, track)


@router.delete("/tracks/{track_id}", response_model=schemas.MessageOut)
def delete_track(track_id: int, current_user: models.User = Depends(get_current_user), db: Session = Depends(get_db)):
    track = owned(db, models.LearningTrack, track_id, current_user.id, "Track")
    skill_count = len(db.scalars(select(models.Skill).where(models.Skill.track_id == track.id)).all())
    if skill_count:
        raise HTTPException(status_code=409, detail="Archive the track instead. It still has skills.")
    db.delete(track)
    db.commit()
    return {"message": "Track deleted"}


# ---------- Skills ----------
@router.get("/skills")
def list_skills(
    track_id: int | None = None,
    include_archived: bool = False,
    search: str | None = None,
    current_user: models.User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    query = select(models.Skill).where(models.Skill.user_id == current_user.id)
    if track_id:
        query = query.where(models.Skill.track_id == track_id)
    if not include_archived:
        query = query.where(models.Skill.archived.is_(False))
    if search:
        like = f"%{search.strip()}%"
        query = query.where(or_(models.Skill.name.ilike(like), models.Skill.description.ilike(like)))
    skills = db.scalars(query.order_by(models.Skill.track_id.asc(), models.Skill.name.asc())).all()
    return [serialize_skill(skill) for skill in skills]


def _skill_detail(db: Session, skill: models.Skill) -> dict:
    data = serialize_skill(skill)
    data["topics"] = [schemas.TopicOut.model_validate(t).model_dump() for t in skill.topics]
    data["resources"] = [schemas.ResourceOut.model_validate(r).model_dump() for r in skill.resources]
    data["revisions"] = [schemas.RevisionOut.model_validate(r).model_dump() for r in sorted(skill.revisions, key=lambda r: r.revised_on, reverse=True)]
    assessments = db.scalars(
        select(models.Assessment).where(models.Assessment.skill_id == skill.id).order_by(models.Assessment.assessment_date.desc())
    ).all()
    data["assessments"] = [serialize_assessment(a) for a in assessments]
    projects = db.scalars(
        select(models.Project).join(models.Project.skills).where(models.Project.user_id == skill.user_id, models.Skill.id == skill.id)
    ).all()
    data["projects"] = [{"id": p.id, "name": p.name, "status": p.status} for p in projects]
    if assessments:
        data["assessment_average"] = round(sum(assessment_percentage(a.score, a.max_marks) for a in assessments) / len(assessments), 1)
    else:
        data["assessment_average"] = None
    return data


@router.post("/skills", status_code=201)
def create_skill(payload: schemas.SkillCreate, current_user: models.User = Depends(get_current_user), db: Session = Depends(get_db)):
    owned(db, models.LearningTrack, payload.track_id, current_user.id, "Track")
    duplicate = db.scalar(
        select(models.Skill).where(
            models.Skill.user_id == current_user.id,
            models.Skill.track_id == payload.track_id,
            models.Skill.name == payload.name.strip(),
        )
    )
    if duplicate:
        raise HTTPException(status_code=409, detail="This skill already exists in the track")
    data = payload.model_dump()
    data["name"] = data["name"].strip()
    skill = models.Skill(user_id=current_user.id, **data)
    db.add(skill)
    db.commit()
    db.refresh(skill)
    return serialize_skill(skill)


@router.get("/skills/{skill_id}")
def get_skill(skill_id: int, current_user: models.User = Depends(get_current_user), db: Session = Depends(get_db)):
    skill = owned(db, models.Skill, skill_id, current_user.id, "Skill")
    return _skill_detail(db, skill)


@router.put("/skills/{skill_id}")
def update_skill(skill_id: int, payload: schemas.SkillUpdate, current_user: models.User = Depends(get_current_user), db: Session = Depends(get_db)):
    skill = owned(db, models.Skill, skill_id, current_user.id, "Skill")
    data = payload.model_dump(exclude_unset=True)
    if "track_id" in data and data["track_id"] is not None:
        owned(db, models.LearningTrack, data["track_id"], current_user.id, "Track")
    if "name" in data:
        data["name"] = data["name"].strip()
    for key, value in data.items():
        setattr(skill, key, value)
    db.commit()
    db.refresh(skill)
    return serialize_skill(skill)


@router.delete("/skills/{skill_id}", response_model=schemas.MessageOut)
def delete_skill(skill_id: int, current_user: models.User = Depends(get_current_user), db: Session = Depends(get_db)):
    skill = owned(db, models.Skill, skill_id, current_user.id, "Skill")
    db.delete(skill)
    db.commit()
    return {"message": "Skill deleted"}


# ---------- Topics ----------
@router.post("/skills/{skill_id}/topics", response_model=schemas.TopicOut, status_code=201)
def create_topic(skill_id: int, payload: schemas.TopicCreate, current_user: models.User = Depends(get_current_user), db: Session = Depends(get_db)):
    skill = owned(db, models.Skill, skill_id, current_user.id, "Skill")
    topic = models.Topic(user_id=current_user.id, skill_id=skill.id, **payload.model_dump())
    if topic.completed:
        topic.completed_at = utcnow()
    db.add(topic)
    db.commit()
    db.refresh(topic)
    return topic


@router.put("/topics/{topic_id}", response_model=schemas.TopicOut)
def update_topic(topic_id: int, payload: schemas.TopicUpdate, current_user: models.User = Depends(get_current_user), db: Session = Depends(get_db)):
    topic = owned(db, models.Topic, topic_id, current_user.id, "Topic")
    data = payload.model_dump(exclude_unset=True)
    if "completed" in data:
        if data["completed"] and not topic.completed:
            topic.completed_at = utcnow()
        elif not data["completed"]:
            topic.completed_at = None
    for key, value in data.items():
        setattr(topic, key, value)
    db.commit()
    db.refresh(topic)
    return topic


@router.delete("/topics/{topic_id}", response_model=schemas.MessageOut)
def delete_topic(topic_id: int, current_user: models.User = Depends(get_current_user), db: Session = Depends(get_db)):
    topic = owned(db, models.Topic, topic_id, current_user.id, "Topic")
    db.delete(topic)
    db.commit()
    return {"message": "Topic deleted"}


# ---------- Resources ----------
@router.post("/skills/{skill_id}/resources", response_model=schemas.ResourceOut, status_code=201)
def create_resource(skill_id: int, payload: schemas.ResourceCreate, current_user: models.User = Depends(get_current_user), db: Session = Depends(get_db)):
    skill = owned(db, models.Skill, skill_id, current_user.id, "Skill")
    resource = models.LearningResource(user_id=current_user.id, skill_id=skill.id, **payload.model_dump())
    db.add(resource)
    db.commit()
    db.refresh(resource)
    return resource


@router.put("/resources/{resource_id}", response_model=schemas.ResourceOut)
def update_resource(resource_id: int, payload: schemas.ResourceUpdate, current_user: models.User = Depends(get_current_user), db: Session = Depends(get_db)):
    resource = owned(db, models.LearningResource, resource_id, current_user.id, "Resource")
    for key, value in payload.model_dump(exclude_unset=True).items():
        setattr(resource, key, value)
    db.commit()
    db.refresh(resource)
    return resource


@router.delete("/resources/{resource_id}", response_model=schemas.MessageOut)
def delete_resource(resource_id: int, current_user: models.User = Depends(get_current_user), db: Session = Depends(get_db)):
    resource = owned(db, models.LearningResource, resource_id, current_user.id, "Resource")
    db.delete(resource)
    db.commit()
    return {"message": "Resource deleted"}


# ---------- Revisions ----------
@router.post("/skills/{skill_id}/revisions", response_model=schemas.RevisionOut, status_code=201)
def create_revision(skill_id: int, payload: schemas.RevisionCreate, current_user: models.User = Depends(get_current_user), db: Session = Depends(get_db)):
    skill = owned(db, models.Skill, skill_id, current_user.id, "Skill")
    revision = models.RevisionRecord(user_id=current_user.id, skill_id=skill.id, **payload.model_dump())
    db.add(revision)
    skill.confidence = payload.confidence_after
    db.commit()
    db.refresh(revision)
    return revision


@router.put("/revisions/{revision_id}", response_model=schemas.RevisionOut)
def update_revision(revision_id: int, payload: schemas.RevisionUpdate, current_user: models.User = Depends(get_current_user), db: Session = Depends(get_db)):
    revision = owned(db, models.RevisionRecord, revision_id, current_user.id, "Revision")
    for key, value in payload.model_dump(exclude_unset=True).items():
        setattr(revision, key, value)
    db.commit()
    db.refresh(revision)
    return revision


@router.delete("/revisions/{revision_id}", response_model=schemas.MessageOut)
def delete_revision(revision_id: int, current_user: models.User = Depends(get_current_user), db: Session = Depends(get_db)):
    revision = owned(db, models.RevisionRecord, revision_id, current_user.id, "Revision")
    db.delete(revision)
    db.commit()
    return {"message": "Revision deleted"}


# ---------- Assessment types ----------
@router.get("/assessment-types", response_model=list[schemas.AssessmentTypeOut])
def list_assessment_types(include_archived: bool = False, current_user: models.User = Depends(get_current_user), db: Session = Depends(get_db)):
    query = select(models.AssessmentType).where(models.AssessmentType.user_id == current_user.id)
    if not include_archived:
        query = query.where(models.AssessmentType.archived.is_(False))
    return db.scalars(query.order_by(models.AssessmentType.id.asc())).all()


@router.post("/assessment-types", response_model=schemas.AssessmentTypeOut, status_code=201)
def create_assessment_type(payload: schemas.AssessmentTypeCreate, current_user: models.User = Depends(get_current_user), db: Session = Depends(get_db)):
    duplicate = db.scalar(
        select(models.AssessmentType).where(
            models.AssessmentType.user_id == current_user.id, models.AssessmentType.name == payload.name.strip()
        )
    )
    if duplicate:
        raise HTTPException(status_code=409, detail="This assessment type already exists")
    item = models.AssessmentType(user_id=current_user.id, name=payload.name.strip(), archived=payload.archived)
    db.add(item)
    db.commit()
    db.refresh(item)
    return item


@router.put("/assessment-types/{type_id}", response_model=schemas.AssessmentTypeOut)
def update_assessment_type(type_id: int, payload: schemas.AssessmentTypeUpdate, current_user: models.User = Depends(get_current_user), db: Session = Depends(get_db)):
    item = owned(db, models.AssessmentType, type_id, current_user.id, "Assessment type")
    for key, value in payload.model_dump(exclude_unset=True).items():
        setattr(item, key, value)
    db.commit()
    db.refresh(item)
    return item


@router.delete("/assessment-types/{type_id}", response_model=schemas.MessageOut)
def delete_assessment_type(type_id: int, current_user: models.User = Depends(get_current_user), db: Session = Depends(get_db)):
    item = owned(db, models.AssessmentType, type_id, current_user.id, "Assessment type")
    db.delete(item)
    db.commit()
    return {"message": "Assessment type deleted"}


# ---------- Assessments ----------
def _validate_assessment_links(db: Session, user_id: int, data: dict) -> None:
    if data.get("skill_id") is not None:
        owned(db, models.Skill, data["skill_id"], user_id, "Skill")
    if data.get("project_id") is not None:
        owned(db, models.Project, data["project_id"], user_id, "Project")


@router.get("/assessments", response_model=list[schemas.AssessmentOut])
def list_assessments(
    assessment_type: str | None = None,
    skill_id: int | None = None,
    project_id: int | None = None,
    date_from: date | None = None,
    date_to: date | None = None,
    passed: bool | None = None,
    current_user: models.User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    query = select(models.Assessment).where(models.Assessment.user_id == current_user.id)
    if assessment_type:
        query = query.where(models.Assessment.assessment_type == assessment_type)
    if skill_id:
        query = query.where(models.Assessment.skill_id == skill_id)
    if project_id:
        query = query.where(models.Assessment.project_id == project_id)
    if date_from:
        query = query.where(models.Assessment.assessment_date >= date_from)
    if date_to:
        query = query.where(models.Assessment.assessment_date <= date_to)
    rows = db.scalars(query.order_by(models.Assessment.assessment_date.desc(), models.Assessment.id.desc())).all()
    result = [serialize_assessment(a) for a in rows]
    if passed is not None:
        result = [item for item in result if item["passed"] is passed]
    return result


@router.post("/assessments", response_model=schemas.AssessmentOut, status_code=201)
def create_assessment(payload: schemas.AssessmentCreate, current_user: models.User = Depends(get_current_user), db: Session = Depends(get_db)):
    data = payload.model_dump()
    _validate_assessment_links(db, current_user.id, data)
    assessment = models.Assessment(user_id=current_user.id, **data)
    db.add(assessment)
    db.flush()
    check_auto_achievements(db, current_user.id)
    db.commit()
    db.refresh(assessment)
    return serialize_assessment(assessment)


@router.put("/assessments/{assessment_id}", response_model=schemas.AssessmentOut)
def update_assessment(assessment_id: int, payload: schemas.AssessmentUpdate, current_user: models.User = Depends(get_current_user), db: Session = Depends(get_db)):
    assessment = owned(db, models.Assessment, assessment_id, current_user.id, "Assessment")
    data = payload.model_dump(exclude_unset=True)
    _validate_assessment_links(db, current_user.id, data)
    for key, value in data.items():
        setattr(assessment, key, value)
    if assessment.score > assessment.max_marks:
        raise HTTPException(status_code=422, detail="score cannot be greater than max_marks")
    if assessment.pass_mark > assessment.max_marks:
        raise HTTPException(status_code=422, detail="pass_mark cannot be greater than max_marks")
    db.flush()
    check_auto_achievements(db, current_user.id)
    db.commit()
    db.refresh(assessment)
    return serialize_assessment(assessment)


@router.delete("/assessments/{assessment_id}", response_model=schemas.MessageOut)
def delete_assessment(assessment_id: int, current_user: models.User = Depends(get_current_user), db: Session = Depends(get_db)):
    assessment = owned(db, models.Assessment, assessment_id, current_user.id, "Assessment")
    db.delete(assessment)
    db.commit()
    return {"message": "Assessment deleted"}
