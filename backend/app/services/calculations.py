from __future__ import annotations

import math
from collections import Counter
from datetime import date, datetime, timedelta, timezone
from typing import Any

from fastapi import HTTPException
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app import models


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


def owned(db: Session, model: type, obj_id: int, user_id: int, label: str = "Record") -> Any:
    obj = db.get(model, obj_id)
    if obj is None or getattr(obj, "user_id", None) != user_id:
        raise HTTPException(status_code=404, detail=f"{label} not found")
    return obj


# ---------- Goals ----------
def goal_completion(goal: models.Goal, children: list[models.Goal] | None = None, tasks: list[models.DailyTask] | None = None) -> float:
    if goal.target_value is not None and goal.target_value > 0:
        return round(min(100.0, max(0.0, (goal.actual_value / goal.target_value) * 100.0)), 1)
    if children:
        return round(sum(goal_completion(child) for child in children) / len(children), 1)
    if tasks:
        return round(sum(task.completion_credit for task in tasks) / len(tasks) * 100.0, 1)
    return 100.0 if goal.status == "completed" else 0.0


def goal_effective_status(goal: models.Goal, completion: float, today: date | None = None) -> str:
    today = today or date.today()
    if goal.status == "archived":
        return "archived"
    if goal.target_value is not None and goal.target_value > 0:
        if goal.actual_value >= goal.target_value:
            return "completed"
    elif goal.status == "completed":
        return "completed"
    if goal.rescheduled_to and goal.rescheduled_to >= today:
        return "rescheduled"
    if goal.deadline < today:
        return "missed"
    if completion > 0:
        return "partially_achieved"
    return "active"


def serialize_goal(goal: models.Goal, children: list[models.Goal] | None = None, tasks: list[models.DailyTask] | None = None) -> dict[str, Any]:
    completion = goal_completion(goal, children, tasks)
    effective = goal_effective_status(goal, completion)
    days_remaining = (goal.deadline - date.today()).days
    return {
        "id": goal.id,
        "title": goal.title,
        "description": goal.description,
        "category": goal.category,
        "track_id": goal.track_id,
        "track_name": goal.track.name if goal.track else None,
        "level": goal.level,
        "start_date": goal.start_date,
        "deadline": goal.deadline,
        "priority": goal.priority,
        "target_value": goal.target_value,
        "target_unit": goal.target_unit,
        "actual_value": goal.actual_value,
        "status": goal.status,
        "effective_status": effective,
        "completion_percentage": completion,
        "parent_id": goal.parent_id,
        "parent_title": goal.parent.title if goal.parent else None,
        "notes": goal.notes,
        "evidence": goal.evidence,
        "rescheduled_to": goal.rescheduled_to,
        "reschedule_reason": goal.reschedule_reason,
        "completed_at": goal.completed_at,
        "days_remaining": days_remaining,
        "children_count": len(children) if children is not None else 0,
        "created_at": goal.created_at,
        "updated_at": goal.updated_at,
    }


def apply_goal_rules(goal: models.Goal) -> None:
    """Never allow an incomplete measurable goal to be stored as completed."""
    if goal.target_value is not None and goal.target_value > 0:
        if goal.actual_value >= goal.target_value:
            goal.status = "completed"
            goal.completed_at = goal.completed_at or utcnow()
        else:
            if goal.status == "completed":
                goal.status = "active"
            goal.completed_at = None
    elif goal.status == "completed":
        goal.completed_at = goal.completed_at or utcnow()
    else:
        goal.completed_at = None


# ---------- Tasks ----------
def task_credit(task: models.DailyTask) -> float:
    if task.status == "completed":
        return 1.0
    if task.status == "partial":
        if task.planned_minutes <= 0:
            return 0.0
        return round(min(1.0, max(0.0, task.actual_minutes / task.planned_minutes)), 4)
    return 0.0


def apply_task_rules(task: models.DailyTask) -> None:
    if task.status == "completed" and task.actual_minutes <= 0:
        task.actual_minutes = task.planned_minutes
    if task.status == "partial" and task.actual_minutes <= 0:
        raise HTTPException(status_code=422, detail="Partial completion needs actual_minutes greater than 0")
    task.completion_credit = task_credit(task)


def sync_task_session(db: Session, task: models.DailyTask) -> None:
    session = db.scalar(select(models.StudySession).where(models.StudySession.task_id == task.id))
    if task.status in ("completed", "partial") and task.actual_minutes > 0:
        if session is None:
            session = models.StudySession(user_id=task.user_id, task_id=task.id, source="task")
            db.add(session)
        session.skill_id = task.skill_id
        session.track_id = task.track_id
        session.session_date = task.task_date
        session.planned_minutes = task.planned_minutes
        session.actual_minutes = task.actual_minutes
        session.notes = task.title
    elif session is not None:
        db.delete(session)


def serialize_task(task: models.DailyTask) -> dict[str, Any]:
    return {
        "id": task.id,
        "title": task.title,
        "description": task.description,
        "task_date": task.task_date,
        "goal_id": task.goal_id,
        "goal_title": task.goal.title if task.goal else None,
        "skill_id": task.skill_id,
        "skill_name": task.skill.name if task.skill else None,
        "track_id": task.track_id,
        "track_name": task.track.name if task.track else None,
        "planned_minutes": task.planned_minutes,
        "actual_minutes": task.actual_minutes,
        "priority": task.priority,
        "status": task.status,
        "completion_credit": task.completion_credit,
        "rescheduled_from": task.rescheduled_from,
        "rescheduled_to": task.rescheduled_to,
        "reschedule_reason": task.reschedule_reason,
        "missed_reason": task.missed_reason,
        "notes": task.notes,
        "evidence": task.evidence,
        "was_rescheduled": task.rescheduled_from is not None,
        "created_at": task.created_at,
        "updated_at": task.updated_at,
    }


# ---------- Assessments ----------
def assessment_percentage(score: float, max_marks: float) -> float:
    return round((score / max_marks) * 100.0, 1) if max_marks > 0 else 0.0


def serialize_assessment(a: models.Assessment) -> dict[str, Any]:
    pct = assessment_percentage(a.score, a.max_marks)
    return {
        "id": a.id,
        "title": a.title,
        "assessment_type": a.assessment_type,
        "skill_id": a.skill_id,
        "skill_name": a.skill.name if a.skill else None,
        "project_id": a.project_id,
        "project_name": a.project.name if a.project else None,
        "assessment_date": a.assessment_date,
        "max_marks": a.max_marks,
        "score": a.score,
        "pass_mark": a.pass_mark,
        "percentage": pct,
        "passed": a.score >= a.pass_mark,
        "time_taken_minutes": a.time_taken_minutes,
        "mistakes": a.mistakes,
        "improvement_plan": a.improvement_plan,
        "evidence": a.evidence,
        "created_at": a.created_at,
        "updated_at": a.updated_at,
    }


# ---------- Projects ----------
def project_completion(project: models.Project) -> float:
    if project.milestones:
        done = sum(1 for m in project.milestones if m.completed)
        return round(done / len(project.milestones) * 100.0, 1)
    if project.tasks:
        done = sum(1 for t in project.tasks if t.status == "completed")
        return round(done / len(project.tasks) * 100.0, 1)
    return round(project.manual_completion, 1)


def project_effective_status(project: models.Project, completion: float) -> str:
    if project.status == "archived":
        return "archived"
    if completion >= 100:
        return "completed"
    if project.deadline and project.deadline < date.today() and completion < 100:
        return "overdue"
    if project.status == "completed":
        return "in_progress"
    return project.status


def serialize_project(project: models.Project) -> dict[str, Any]:
    completion = project_completion(project)
    return {
        "id": project.id,
        "name": project.name,
        "description": project.description,
        "category": project.category,
        "technologies": project.technologies or [],
        "start_date": project.start_date,
        "deadline": project.deadline,
        "status": project.status,
        "effective_status": project_effective_status(project, completion),
        "github_url": project.github_url,
        "documentation": project.documentation,
        "manual_completion": project.manual_completion,
        "completion_percentage": completion,
        "skills": project.skills,
        "milestones": project.milestones,
        "tasks": project.tasks,
        "created_at": project.created_at,
        "updated_at": project.updated_at,
    }


# ---------- Skills & tracks ----------
def skill_overall(skill: models.Skill) -> float:
    return round((skill.theory_mastery + skill.practical_mastery) / 2.0, 1)


def serialize_skill(skill: models.Skill) -> dict[str, Any]:
    topics = skill.topics or []
    completed_topics = sum(1 for t in topics if t.completed)
    topic_pct = round(completed_topics / len(topics) * 100.0, 1) if topics else 0.0
    return {
        "id": skill.id,
        "track_id": skill.track_id,
        "track_name": skill.track.name if skill.track else None,
        "track_color": skill.track.color if skill.track else "#6366f1",
        "name": skill.name,
        "description": skill.description,
        "current_level": skill.current_level,
        "target_level": skill.target_level,
        "theory_mastery": skill.theory_mastery,
        "practical_mastery": skill.practical_mastery,
        "overall_mastery": skill_overall(skill),
        "confidence": skill.confidence,
        "archived": skill.archived,
        "topics_total": len(topics),
        "topics_completed": completed_topics,
        "topics_remaining": len(topics) - completed_topics,
        "topic_completion": topic_pct,
        "created_at": skill.created_at,
        "updated_at": skill.updated_at,
    }


def track_progress(db: Session, user_id: int, track_id: int) -> dict[str, Any]:
    skills = db.scalars(
        select(models.Skill).where(models.Skill.user_id == user_id, models.Skill.track_id == track_id, models.Skill.archived.is_(False))
    ).all()
    theory = round(sum(s.theory_mastery for s in skills) / len(skills), 1) if skills else 0.0
    practical = round(sum(s.practical_mastery for s in skills) / len(skills), 1) if skills else 0.0
    overall = round((theory + practical) / 2.0, 1) if skills else 0.0
    minutes = db.scalar(
        select(func.coalesce(func.sum(models.StudySession.actual_minutes), 0)).where(
            models.StudySession.user_id == user_id, models.StudySession.track_id == track_id
        )
    )
    return {
        "skill_count": len(skills),
        "theory_mastery": theory,
        "practical_mastery": practical,
        "overall_progress": overall,
        "study_minutes": int(minutes or 0),
    }


# ---------- Streaks & XP ----------
def study_streak(db: Session, user_id: int, today: date | None = None) -> int:
    today = today or date.today()
    rows = db.scalars(
        select(models.StudySession.session_date)
        .where(models.StudySession.user_id == user_id, models.StudySession.actual_minutes > 0)
        .distinct()
    ).all()
    days = set(rows)
    if not days:
        return 0
    cursor = today if today in days else today - timedelta(days=1)
    streak = 0
    while cursor in days:
        streak += 1
        cursor -= timedelta(days=1)
    return streak


def habit_streak(logs: list[models.HabitLog], today: date | None = None) -> int:
    today = today or date.today()
    done = {log.log_date for log in logs if log.completed}
    if not done:
        return 0
    cursor = today if today in done else today - timedelta(days=1)
    streak = 0
    while cursor in done:
        streak += 1
        cursor -= timedelta(days=1)
    return streak


def xp_summary(achievements: list[models.Achievement]) -> dict[str, Any]:
    total = sum(a.xp for a in achievements if a.verified)
    level = 1 + int(math.isqrt(total // 100))
    current_floor = 100 * (level - 1) ** 2
    next_floor = 100 * level**2
    span = max(1, next_floor - current_floor)
    progress = round(min(100.0, (total - current_floor) / span * 100.0), 1)
    return {
        "xp_total": total,
        "level": level,
        "level_progress": progress,
        "xp_to_next_level": max(0, next_floor - total),
        "next_level_xp": next_floor,
    }


# ---------- Missed targets ----------
def sync_missed_targets(db: Session, user: models.User) -> None:
    today = date.today()
    existing = {
        (row.source_type, row.source_id)
        for row in db.scalars(select(models.MissedTarget).where(models.MissedTarget.user_id == user.id)).all()
    }

    goals = db.scalars(select(models.Goal).where(models.Goal.user_id == user.id)).all()
    for goal in goals:
        children = db.scalars(select(models.Goal).where(models.Goal.parent_id == goal.id)).all()
        tasks = db.scalars(select(models.DailyTask).where(models.DailyTask.goal_id == goal.id)).all()
        completion = goal_completion(goal, children, tasks)
        if goal_effective_status(goal, completion, today) == "missed" and ("goal", goal.id) not in existing:
            target_text = (
                f"{goal.target_value:g} {goal.target_unit}" if goal.target_value is not None else goal.title
            )
            actual_text = (
                f"{goal.actual_value:g} {goal.target_unit} ({completion:.0f}%)"
                if goal.target_value is not None
                else f"{completion:.0f}% complete"
            )
            db.add(
                models.MissedTarget(
                    user_id=user.id,
                    source_type="goal",
                    source_id=goal.id,
                    goal_id=goal.id,
                    title=goal.title,
                    original_target=target_text,
                    planned_completion_date=goal.deadline,
                    actual_result=actual_text,
                    reason=goal.reschedule_reason or "",
                )
            )
            existing.add(("goal", goal.id))

    tasks = db.scalars(
        select(models.DailyTask).where(models.DailyTask.user_id == user.id, models.DailyTask.status == "missed")
    ).all()
    for task in tasks:
        if ("task", task.id) in existing:
            continue
        db.add(
            models.MissedTarget(
                user_id=user.id,
                source_type="task",
                source_id=task.id,
                goal_id=task.goal_id,
                task_id=task.id,
                title=task.title,
                original_target=f"{task.planned_minutes} minutes planned",
                planned_completion_date=task.rescheduled_from or task.task_date,
                actual_result=f"{task.actual_minutes} minutes completed ({task.completion_credit * 100:.0f}%)",
                reason=task.missed_reason or "",
            )
        )
        existing.add(("task", task.id))


def missed_analysis(items: list[models.MissedTarget]) -> dict[str, Any]:
    reasons = [item.reason.strip().lower() for item in items if item.reason and item.reason.strip()]
    reason_counts = Counter(reasons)
    patterns: list[dict[str, Any]] = []
    for reason, count in reason_counts.most_common(5):
        if count >= 2:
            patterns.append({"label": reason, "count": count, "type": "recurring_reason"})
    time_count = sum(1 for item in items if item.time_management_issue)
    if time_count >= 2:
        patterns.append({"label": "Time-management issue", "count": time_count, "type": "time_management"})
    blocker_count = sum(1 for item in items if item.external_blocker.strip())
    if blocker_count >= 2:
        patterns.append({"label": "External blockers", "count": blocker_count, "type": "external_blocker"})
    unresolved = sum(1 for item in items if item.final_outcome == "pending")
    if unresolved >= 3:
        patterns.append({"label": "Unresolved missed targets", "count": unresolved, "type": "unresolved"})

    suggestions: list[str] = []
    if time_count >= 2:
        suggestions.append(
            "Time-management issues repeat. Lower the planned daily load or protect a fixed study block before adding new targets."
        )
    if reason_counts:
        top_reason, top_count = reason_counts.most_common(1)[0]
        if top_count >= 2:
            suggestions.append(
                f"The reason \"{top_reason}\" appears {top_count} times. Add a preventive step for it in the next weekly plan."
            )
    if blocker_count >= 2:
        suggestions.append("External blockers repeat. Add a buffer day and a backup plan to goals that depend on other people or tools.")
    if unresolved >= 3:
        suggestions.append("Several missed targets have no final outcome. Set a new deadline or mark each one as improved, not improved or abandoned.")
    if items and not any(item.corrective_action.strip() for item in items):
        suggestions.append("No corrective action is recorded yet. Write one small, testable action for each missed target.")
    if not suggestions:
        suggestions.append("No strong failure pattern is visible yet. Keep recording reasons and corrective actions after each miss.")
    return {"patterns": patterns, "suggestions": suggestions}


# ---------- Auto achievements ----------
AUTO_ACHIEVEMENTS = [
    ("first_task", "First step", "Completed the first daily task.", "Learning milestones", "footprints", 20),
    ("tasks_10", "Ten tasks done", "Completed 10 daily tasks.", "Learning milestones", "check-check", 50),
    ("tasks_50", "Fifty tasks done", "Completed 50 daily tasks.", "Learning milestones", "trophy", 150),
    ("first_goal", "Goal setter", "Completed a measurable goal.", "Learning milestones", "target", 40),
    ("goals_5", "Goal achiever", "Completed five measurable goals.", "Learning milestones", "medal", 120),
    ("first_pass", "Assessment passed", "Passed the first practical assessment.", "Academic performance", "clipboard-check", 40),
    ("assessments_5", "Five assessments passed", "Passed five practical assessments.", "Academic performance", "award", 120),
    ("first_project", "Project shipped", "Completed a project with all milestones or tasks done.", "Projects", "rocket", 80),
    ("projects_3", "Three projects shipped", "Completed three projects.", "Projects", "boxes", 200),
    ("streak_7", "Seven-day streak", "Studied for seven days in a row.", "Personal development", "flame", 70),
    ("streak_30", "Thirty-day streak", "Studied for thirty days in a row.", "Personal development", "flame", 300),
    ("first_income", "First income logged", "Recorded the first real income transaction.", "Financial milestones", "wallet", 30),
]


def _award(db: Session, user_id: int, code: str, title: str, description: str, category: str, badge: str, xp: int, evidence: str) -> bool:
    exists = db.scalar(
        select(models.Achievement).where(models.Achievement.user_id == user_id, models.Achievement.code == code)
    )
    if exists:
        return False
    db.add(
        models.Achievement(
            user_id=user_id,
            code=code,
            title=title,
            description=description,
            category=category,
            achieved_on=date.today(),
            evidence=evidence,
            badge=badge,
            xp=xp,
            verified=True,
            auto_awarded=True,
        )
    )
    return True


def check_auto_achievements(db: Session, user_id: int) -> None:
    db.flush()
    completed_tasks = db.scalar(
        select(func.count()).select_from(models.DailyTask).where(
            models.DailyTask.user_id == user_id, models.DailyTask.status == "completed"
        )
    ) or 0
    completed_goals = db.scalar(
        select(func.count()).select_from(models.Goal).where(
            models.Goal.user_id == user_id, models.Goal.status == "completed"
        )
    ) or 0
    passed_assessments = db.scalar(
        select(func.count()).select_from(models.Assessment).where(
            models.Assessment.user_id == user_id, models.Assessment.score >= models.Assessment.pass_mark
        )
    ) or 0
    projects = db.scalars(select(models.Project).where(models.Project.user_id == user_id)).all()
    completed_projects = sum(1 for p in projects if project_completion(p) >= 100 and (p.milestones or p.tasks) and p.status != "archived")
    income_count = db.scalar(
        select(func.count()).select_from(models.FinanceTransaction).where(
            models.FinanceTransaction.user_id == user_id, models.FinanceTransaction.type == "income"
        )
    ) or 0
    streak = study_streak(db, user_id)

    conditions = {
        "first_task": (completed_tasks >= 1, f"{completed_tasks} completed tasks"),
        "tasks_10": (completed_tasks >= 10, f"{completed_tasks} completed tasks"),
        "tasks_50": (completed_tasks >= 50, f"{completed_tasks} completed tasks"),
        "first_goal": (completed_goals >= 1, f"{completed_goals} completed goals"),
        "goals_5": (completed_goals >= 5, f"{completed_goals} completed goals"),
        "first_pass": (passed_assessments >= 1, f"{passed_assessments} passed assessments"),
        "assessments_5": (passed_assessments >= 5, f"{passed_assessments} passed assessments"),
        "first_project": (completed_projects >= 1, f"{completed_projects} completed projects"),
        "projects_3": (completed_projects >= 3, f"{completed_projects} completed projects"),
        "streak_7": (streak >= 7, f"{streak}-day study streak"),
        "streak_30": (streak >= 30, f"{streak}-day study streak"),
        "first_income": (income_count >= 1, f"{income_count} income transactions"),
    }
    for code, title, description, category, badge, xp in AUTO_ACHIEVEMENTS:
        earned, evidence = conditions[code]
        if earned:
            _award(db, user_id, code, title, description, category, badge, xp, evidence)


def sync_overdue_tasks(db: Session, user_id: int) -> None:
    today = date.today()
    tasks = db.scalars(
        select(models.DailyTask).where(
            models.DailyTask.user_id == user_id,
            models.DailyTask.status == "pending",
            models.DailyTask.task_date < today,
        )
    ).all()
    for task in tasks:
        task.status = "missed"
        if not task.missed_reason:
            task.missed_reason = "Not completed by the planned date."
        task.completion_credit = 0
        sync_task_session(db, task)
