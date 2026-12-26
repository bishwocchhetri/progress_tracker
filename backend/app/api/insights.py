from __future__ import annotations

import csv
import io
import json
from collections import defaultdict
from datetime import date, datetime, timedelta

from fastapi import APIRouter, Depends, HTTPException, Query
from fastapi.responses import StreamingResponse
from sqlalchemy import delete, func, select
from sqlalchemy.orm import Session

from app import models, schemas
from app.api.deps import get_current_user
from app.db.session import get_db
from app.services.calculations import (
    apply_goal_rules,
    apply_task_rules,
    assessment_percentage,
    check_auto_achievements,
    goal_completion,
    goal_effective_status,
    project_completion,
    project_effective_status,
    serialize_assessment,
    serialize_goal,
    serialize_project,
    serialize_skill,
    serialize_task,
    study_streak,
    sync_missed_targets,
    sync_overdue_tasks,
    sync_task_session,
    track_progress,
    xp_summary,
)
from app.services.defaults import DEFAULT_TRACKS, seed_user_defaults

router = APIRouter(prefix="/api", tags=["Dashboard, analytics, export and demo data"])


# ---------- Helpers ----------
def _week_bounds(day: date) -> tuple[date, date]:
    start = day - timedelta(days=day.weekday())
    return start, start + timedelta(days=6)


def _month_bounds(day: date) -> tuple[date, date]:
    start = day.replace(day=1)
    if start.month == 12:
        end = date(start.year + 1, 1, 1) - timedelta(days=1)
    else:
        end = date(start.year, start.month + 1, 1) - timedelta(days=1)
    return start, end


def _month_key(day: date) -> str:
    return day.strftime("%Y-%m")


def _overlaps(start: date, end: date, period_start: date, period_end: date) -> bool:
    return start <= period_end and end >= period_start


def _goal_list(db: Session, user_id: int, level: str | None = None) -> list[dict]:
    query = select(models.Goal).where(models.Goal.user_id == user_id, models.Goal.status != "archived")
    if level:
        query = query.where(models.Goal.level == level)
    goals = db.scalars(query.order_by(models.Goal.deadline.asc())).all()
    result = []
    for goal in goals:
        children = db.scalars(select(models.Goal).where(models.Goal.parent_id == goal.id)).all()
        tasks = db.scalars(select(models.DailyTask).where(models.DailyTask.goal_id == goal.id)).all()
        result.append(serialize_goal(goal, list(children), list(tasks)))
    return result


def _goal_rate(goals: list[dict]) -> float | None:
    if not goals:
        return None
    achieved = sum(1 for g in goals if g["effective_status"] == "completed")
    return round(achieved / len(goals) * 100.0, 1)


def _task_stats(tasks: list[models.DailyTask]) -> dict:
    total = len(tasks)
    credits = sum(t.completion_credit for t in tasks)
    return {
        "total": total,
        "completed": sum(1 for t in tasks if t.status == "completed"),
        "partial": sum(1 for t in tasks if t.status == "partial"),
        "missed": sum(1 for t in tasks if t.status == "missed"),
        "pending": sum(1 for t in tasks if t.status == "pending"),
        "planned_minutes": sum(t.planned_minutes for t in tasks),
        "actual_minutes": sum(t.actual_minutes for t in tasks),
        "completion_rate": round(credits / total * 100.0, 1) if total else None,
    }


def _track_minutes(sessions: list[models.StudySession], tracks: list[models.LearningTrack]) -> list[dict]:
    by_track: dict[int | None, int] = defaultdict(int)
    for session in sessions:
        by_track[session.track_id] += session.actual_minutes
    result = []
    for track in tracks:
        result.append({"track_id": track.id, "name": track.name, "color": track.color, "minutes": by_track.get(track.id, 0)})
    unassigned = by_track.get(None, 0)
    if unassigned:
        result.append({"track_id": None, "name": "Unassigned", "color": "#64748b", "minutes": unassigned})
    return result


def _finance_period(db: Session, user_id: int, start: date, end: date) -> dict:
    rows = db.scalars(
        select(models.FinanceTransaction).where(
            models.FinanceTransaction.user_id == user_id,
            models.FinanceTransaction.transaction_date >= start,
            models.FinanceTransaction.transaction_date <= end,
        )
    ).all()
    income = round(sum(float(t.amount) for t in rows if t.type == "income"), 2)
    expenses = round(sum(float(t.amount) for t in rows if t.type == "expense"), 2)
    savings = round(income - expenses, 2)
    return {
        "income": income,
        "expenses": expenses,
        "savings": savings,
        "savings_rate": round(savings / income * 100.0, 1) if income > 0 else None,
        "transaction_count": len(rows),
    }


def _study_consistency(db: Session, user: models.User, end: date, days: int = 30) -> float | None:
    start = end - timedelta(days=days - 1)
    planned_days = [start + timedelta(days=i) for i in range(days) if (start + timedelta(days=i)).weekday() in (user.planned_study_days or [])]
    if not planned_days:
        return None
    sessions = db.scalars(
        select(models.StudySession).where(
            models.StudySession.user_id == user.id,
            models.StudySession.session_date >= start,
            models.StudySession.session_date <= end,
        )
    ).all()
    minutes_by_day: dict[date, int] = defaultdict(int)
    for session in sessions:
        minutes_by_day[session.session_date] += session.actual_minutes
    target = user.daily_study_hours * 60
    met = sum(1 for day in planned_days if minutes_by_day.get(day, 0) >= target)
    return round(met / len(planned_days) * 100.0, 1)


# ---------- Settings ----------
@router.get("/settings", response_model=schemas.UserOut)
def get_settings(current_user: models.User = Depends(get_current_user)):
    return current_user


@router.put("/settings", response_model=schemas.UserOut)
def update_settings(payload: schemas.UserUpdate, current_user: models.User = Depends(get_current_user), db: Session = Depends(get_db)):
    for key, value in payload.model_dump(exclude_unset=True).items():
        setattr(current_user, key, value)
    db.commit()
    db.refresh(current_user)
    return current_user


# ---------- Dashboard ----------
@router.get("/dashboard")
def dashboard(on_date: date | None = None, current_user: models.User = Depends(get_current_user), db: Session = Depends(get_db)):
    today = on_date or date.today()
    sync_overdue_tasks(db, current_user.id)
    db.flush()
    sync_missed_targets(db, current_user)
    db.commit()

    week_start, week_end = _week_bounds(today)
    month_start, month_end = _month_bounds(today)
    year_start, year_end = date(today.year, 1, 1), date(today.year, 12, 31)

    tracks = db.scalars(
        select(models.LearningTrack).where(models.LearningTrack.user_id == current_user.id, models.LearningTrack.archived.is_(False)).order_by(models.LearningTrack.priority, models.LearningTrack.id)
    ).all()
    today_tasks = db.scalars(select(models.DailyTask).where(models.DailyTask.user_id == current_user.id, models.DailyTask.task_date == today)).all()
    today_sessions = db.scalars(select(models.StudySession).where(models.StudySession.user_id == current_user.id, models.StudySession.session_date == today)).all()
    week_tasks = db.scalars(
        select(models.DailyTask).where(models.DailyTask.user_id == current_user.id, models.DailyTask.task_date >= week_start, models.DailyTask.task_date <= week_end)
    ).all()
    week_sessions = db.scalars(
        select(models.StudySession).where(models.StudySession.user_id == current_user.id, models.StudySession.session_date >= week_start, models.StudySession.session_date <= week_end)
    ).all()
    month_sessions = db.scalars(
        select(models.StudySession).where(models.StudySession.user_id == current_user.id, models.StudySession.session_date >= month_start, models.StudySession.session_date <= month_end)
    ).all()

    all_goals = _goal_list(db, current_user.id)
    weekly_goals = [g for g in all_goals if g["level"] == "weekly" and _overlaps(g["start_date"], g["deadline"], week_start, week_end)]
    monthly_goals = [g for g in all_goals if g["level"] == "monthly" and _overlaps(g["start_date"], g["deadline"], month_start, month_end)]
    yearly_goals = [g for g in all_goals if g["level"] == "yearly" and _overlaps(g["start_date"], g["deadline"], year_start, year_end)]

    upcoming = sorted(
        [g for g in all_goals if g["effective_status"] not in ("completed", "missed", "archived") and today <= g["deadline"] <= today + timedelta(days=14)],
        key=lambda g: g["deadline"],
    )[:8]
    overdue = [g for g in all_goals if g["effective_status"] == "missed"]

    achievements = db.scalars(select(models.Achievement).where(models.Achievement.user_id == current_user.id).order_by(models.Achievement.achieved_on.desc())).all()
    xp = xp_summary(list(achievements))
    finance = _finance_period(db, current_user.id, month_start, month_end)
    missed_count = db.scalar(select(func.count()).select_from(models.MissedTarget).where(models.MissedTarget.user_id == current_user.id)) or 0

    today_stats = _task_stats(list(today_tasks))
    today_stats["actual_minutes"] = sum(s.actual_minutes for s in today_sessions)
    today_track_minutes = _track_minutes(list(today_sessions), list(tracks))
    week_track_minutes = _track_minutes(list(week_sessions), list(tracks))

    def track_time(rows: list[dict], keyword: str) -> int:
        return sum(row["minutes"] for row in rows if keyword in row["name"].lower())

    return {
        "date": today,
        "week_start": week_start,
        "week_end": week_end,
        "month_start": month_start,
        "month_end": month_end,
        "daily_target_hours": current_user.daily_study_hours,
        "today": {
            **today_stats,
            "planned_hours": round(today_stats["planned_minutes"] / 60.0, 2),
            "actual_hours": round(today_stats["actual_minutes"] / 60.0, 2),
            "remaining": today_stats["pending"] + today_stats["partial"],
            "achievement_percentage": today_stats["completion_rate"],
            "backend_minutes": track_time(today_track_minutes, "backend"),
            "cybersecurity_minutes": track_time(today_track_minutes, "hack") + track_time(today_track_minutes, "cyber") + track_time(today_track_minutes, "security"),
            "track_minutes": today_track_minutes,
        },
        "week": {
            **_task_stats(list(week_tasks)),
            "study_minutes": sum(s.actual_minutes for s in week_sessions),
            "study_hours": round(sum(s.actual_minutes for s in week_sessions) / 60.0, 2),
            "achievement_rate": _goal_rate(weekly_goals),
            "goal_count": len(weekly_goals),
            "achieved_goals": sum(1 for g in weekly_goals if g["effective_status"] == "completed"),
            "track_minutes": week_track_minutes,
        },
        "month": {
            "study_minutes": sum(s.actual_minutes for s in month_sessions),
            "study_hours": round(sum(s.actual_minutes for s in month_sessions) / 60.0, 2),
            "achievement_rate": _goal_rate(monthly_goals),
            "goal_count": len(monthly_goals),
            "achieved_goals": sum(1 for g in monthly_goals if g["effective_status"] == "completed"),
            "finance": finance,
        },
        "year": {
            "achievement_rate": _goal_rate(yearly_goals),
            "goal_count": len(yearly_goals),
            "achieved_goals": sum(1 for g in yearly_goals if g["effective_status"] == "completed"),
        },
        "tracks": [
            {
                "id": t.id,
                "name": t.name,
                "color": t.color,
                "icon": t.icon,
                "priority": t.priority,
                **track_progress(db, current_user.id, t.id),
            }
            for t in tracks
        ],
        "upcoming_deadlines": upcoming,
        "overdue_goals": overdue,
        "recent_achievements": [schemas.AchievementOut.model_validate(a).model_dump() for a in achievements[:5]],
        "xp": xp,
        "streak_days": study_streak(db, current_user.id, today),
        "study_consistency_30d": _study_consistency(db, current_user, today),
        "missed_target_count": missed_count,
        "has_data": bool(today_tasks or all_goals or achievements or finance["transaction_count"]),
    }


# ---------- Analytics ----------
@router.get("/analytics")
def analytics(
    date_from: date | None = None,
    date_to: date | None = None,
    current_user: models.User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    today = date.today()
    end = date_to or today
    start = date_from or (end - timedelta(days=29))
    if start > end:
        raise HTTPException(status_code=422, detail="date_from must be on or before date_to")
    if (end - start).days > 366 * 3:
        raise HTTPException(status_code=422, detail="Date range is too large. Use three years or less.")

    tracks = db.scalars(
        select(models.LearningTrack).where(models.LearningTrack.user_id == current_user.id, models.LearningTrack.archived.is_(False)).order_by(models.LearningTrack.priority, models.LearningTrack.id)
    ).all()
    sessions = db.scalars(
        select(models.StudySession).where(
            models.StudySession.user_id == current_user.id,
            models.StudySession.session_date >= start,
            models.StudySession.session_date <= end,
        )
    ).all()
    tasks = db.scalars(
        select(models.DailyTask).where(
            models.DailyTask.user_id == current_user.id,
            models.DailyTask.task_date >= start,
            models.DailyTask.task_date <= end,
        )
    ).all()
    assessments = db.scalars(
        select(models.Assessment).where(
            models.Assessment.user_id == current_user.id,
            models.Assessment.assessment_date >= start,
            models.Assessment.assessment_date <= end,
        )
    ).all()
    goals = _goal_list(db, current_user.id)
    skills = db.scalars(select(models.Skill).where(models.Skill.user_id == current_user.id, models.Skill.archived.is_(False))).all()
    transactions = db.scalars(
        select(models.FinanceTransaction).where(
            models.FinanceTransaction.user_id == current_user.id,
            models.FinanceTransaction.transaction_date >= start,
            models.FinanceTransaction.transaction_date <= end,
        )
    ).all()

    # Daily series
    day_count = (end - start).days + 1
    days = [start + timedelta(days=i) for i in range(day_count)]
    minutes_by_day: dict[date, int] = defaultdict(int)
    track_minutes_by_day: dict[date, dict[int | None, int]] = defaultdict(lambda: defaultdict(int))
    for s in sessions:
        minutes_by_day[s.session_date] += s.actual_minutes
        track_minutes_by_day[s.session_date][s.track_id] += s.actual_minutes
    tasks_by_day: dict[date, list[models.DailyTask]] = defaultdict(list)
    for t in tasks:
        tasks_by_day[t.task_date].append(t)

    daily_series = []
    cumulative_minutes = 0
    cumulative_tasks = 0
    for day in days:
        day_tasks = tasks_by_day.get(day, [])
        completed = sum(1 for t in day_tasks if t.status == "completed")
        cumulative_minutes += minutes_by_day.get(day, 0)
        cumulative_tasks += completed
        daily_series.append(
            {
                "date": day,
                "study_minutes": minutes_by_day.get(day, 0),
                "study_hours": round(minutes_by_day.get(day, 0) / 60.0, 2),
                "tasks_completed": completed,
                "tasks_planned": len(day_tasks),
                "cumulative_study_hours": round(cumulative_minutes / 60.0, 2),
                "cumulative_tasks": cumulative_tasks,
                "tracks": {
                    (track.name if track else "Unassigned"): round(track_minutes_by_day[day].get(track.id if track else None, 0) / 60.0, 2)
                    for track in tracks
                },
            }
        )

    # Weekly and monthly study hours
    weekly: dict[str, dict] = {}
    monthly: dict[str, dict] = {}
    for day in days:
        week_start, _ = _week_bounds(day)
        week_key = week_start.isoformat()
        month_key = _month_key(day)
        weekly.setdefault(week_key, {"week_start": week_start, "study_minutes": 0, "tasks_completed": 0, "achieved": 0, "missed": 0})
        monthly.setdefault(month_key, {"month": month_key, "study_minutes": 0, "tasks_completed": 0, "achieved": 0, "missed": 0})
        weekly[week_key]["study_minutes"] += minutes_by_day.get(day, 0)
        monthly[month_key]["study_minutes"] += minutes_by_day.get(day, 0)
        for t in tasks_by_day.get(day, []):
            if t.status == "completed":
                weekly[week_key]["tasks_completed"] += 1
                monthly[month_key]["tasks_completed"] += 1
                weekly[week_key]["achieved"] += 1
                monthly[month_key]["achieved"] += 1
            elif t.status == "missed":
                weekly[week_key]["missed"] += 1
                monthly[month_key]["missed"] += 1
    for row in weekly.values():
        row["study_hours"] = round(row["study_minutes"] / 60.0, 2)
    for row in monthly.values():
        row["study_hours"] = round(row["study_minutes"] / 60.0, 2)

    # Goals achieved/missed within range
    for g in goals:
        if start <= g["deadline"] <= end:
            week_start, _ = _week_bounds(g["deadline"])
            week_key = week_start.isoformat()
            month_key = _month_key(g["deadline"])
            if week_key in weekly:
                if g["effective_status"] == "completed":
                    weekly[week_key]["achieved"] += 1
                elif g["effective_status"] == "missed":
                    weekly[week_key]["missed"] += 1
            if month_key in monthly:
                if g["effective_status"] == "completed":
                    monthly[month_key]["achieved"] += 1
                elif g["effective_status"] == "missed":
                    monthly[month_key]["missed"] += 1

    # Finance monthly series
    finance_monthly: dict[str, dict] = {}
    for day in days:
        key = _month_key(day)
        finance_monthly.setdefault(key, {"month": key, "income": 0.0, "expenses": 0.0, "savings": 0.0})
    for t in transactions:
        key = _month_key(t.transaction_date)
        if key in finance_monthly:
            if t.type == "income":
                finance_monthly[key]["income"] += float(t.amount)
            else:
                finance_monthly[key]["expenses"] += float(t.amount)
    for row in finance_monthly.values():
        row["income"] = round(row["income"], 2)
        row["expenses"] = round(row["expenses"], 2)
        row["savings"] = round(row["income"] - row["expenses"], 2)
        row["savings_rate"] = round(row["savings"] / row["income"] * 100.0, 1) if row["income"] > 0 else None

    goal_stats = {
        "total": len(goals),
        "completed": sum(1 for g in goals if g["effective_status"] == "completed"),
        "missed": sum(1 for g in goals if g["effective_status"] == "missed"),
        "partially_achieved": sum(1 for g in goals if g["effective_status"] == "partially_achieved"),
        "rescheduled": sum(1 for g in goals if g["effective_status"] == "rescheduled"),
        "active": sum(1 for g in goals if g["effective_status"] == "active"),
    }
    goal_stats["completion_rate"] = round(goal_stats["completed"] / goal_stats["total"] * 100.0, 1) if goal_stats["total"] else None

    study_minutes = sum(s.actual_minutes for s in sessions)
    passed = [a for a in assessments if a.score >= a.pass_mark]
    avg_score = round(sum(assessment_percentage(a.score, a.max_marks) for a in assessments) / len(assessments), 1) if assessments else None
    total_income = sum(float(t.amount) for t in transactions if t.type == "income")
    total_expenses = sum(float(t.amount) for t in transactions if t.type == "expense")
    savings = total_income - total_expenses

    return {
        "date_from": start,
        "date_to": end,
        "has_data": bool(sessions or tasks or assessments or goals or transactions),
        "summary": {
            "study_hours": round(study_minutes / 60.0, 2),
            "tasks_completed": sum(1 for t in tasks if t.status == "completed"),
            "tasks_total": len(tasks),
            "assessments_completed": len(assessments),
            "assessments_passed": len(passed),
            "average_assessment_score": avg_score,
            "goal_completion_rate": goal_stats["completion_rate"],
            "income": round(total_income, 2),
            "expenses": round(total_expenses, 2),
            "savings": round(savings, 2),
            "savings_rate": round(savings / total_income * 100.0, 1) if total_income > 0 else None,
            "streak_days": study_streak(db, current_user.id),
        },
        "daily_series": daily_series,
        "weekly_series": sorted(weekly.values(), key=lambda r: r["week_start"]),
        "monthly_series": sorted(monthly.values(), key=lambda r: r["month"]),
        "tracks": [
            {
                "id": t.id,
                "name": t.name,
                "color": t.color,
                **track_progress(db, current_user.id, t.id),
            }
            for t in tracks
        ],
        "skills_mastery": [
            {
                "id": s.id,
                "name": s.name,
                "track": s.track.name if s.track else "",
                "theory_mastery": s.theory_mastery,
                "practical_mastery": s.practical_mastery,
            }
            for s in skills
        ],
        "goal_stats": goal_stats,
        "finance_monthly": sorted(finance_monthly.values(), key=lambda r: r["month"]),
    }


# ---------- Weekly ----------
@router.get("/weekly")
def weekly_dashboard(week_start: date | None = None, current_user: models.User = Depends(get_current_user), db: Session = Depends(get_db)):
    today = date.today()
    start = week_start or _week_bounds(today)[0]
    start = start - timedelta(days=start.weekday())
    end = start + timedelta(days=6)
    sync_overdue_tasks(db, current_user.id)
    db.flush()
    sync_missed_targets(db, current_user)
    db.commit()

    tracks = db.scalars(select(models.LearningTrack).where(models.LearningTrack.user_id == current_user.id, models.LearningTrack.archived.is_(False))).all()
    goals = [g for g in _goal_list(db, current_user.id, "weekly") if _overlaps(g["start_date"], g["deadline"], start, end)]
    tasks = db.scalars(
        select(models.DailyTask).where(models.DailyTask.user_id == current_user.id, models.DailyTask.task_date >= start, models.DailyTask.task_date <= end)
    ).all()
    sessions = db.scalars(
        select(models.StudySession).where(models.StudySession.user_id == current_user.id, models.StudySession.session_date >= start, models.StudySession.session_date <= end)
    ).all()
    assessments = db.scalars(
        select(models.Assessment).where(models.Assessment.user_id == current_user.id, models.Assessment.assessment_date >= start, models.Assessment.assessment_date <= end)
    ).all()
    achievements = db.scalars(
        select(models.Achievement).where(models.Achievement.user_id == current_user.id, models.Achievement.achieved_on >= start, models.Achievement.achieved_on <= end)
    ).all()
    missed = db.scalars(
        select(models.MissedTarget).where(
            models.MissedTarget.user_id == current_user.id,
            models.MissedTarget.planned_completion_date >= start,
            models.MissedTarget.planned_completion_date <= end,
        )
    ).all()
    review = db.scalar(
        select(models.Review).where(
            models.Review.user_id == current_user.id, models.Review.review_type == "weekly", models.Review.period_start == start
        )
    )
    next_week_start = end + timedelta(days=1)
    next_week_end = next_week_start + timedelta(days=6)
    next_goals = [g for g in _goal_list(db, current_user.id, "weekly") if _overlaps(g["start_date"], g["deadline"], next_week_start, next_week_end)]

    hours_by_skill: dict[str, int] = defaultdict(int)
    for s in sessions:
        hours_by_skill[s.skill.name if s.skill else "Unassigned"] += s.actual_minutes

    track_comparison = []
    for track in tracks:
        t_tasks = [t for t in tasks if t.track_id == track.id]
        t_sessions = [s for s in sessions if s.track_id == track.id]
        track_comparison.append(
            {
                "track_id": track.id,
                "name": track.name,
                "color": track.color,
                "planned_minutes": sum(t.planned_minutes for t in t_tasks),
                "actual_minutes": sum(s.actual_minutes for s in t_sessions),
                "tasks_completed": sum(1 for t in t_tasks if t.status == "completed"),
                "tasks_total": len(t_tasks),
            }
        )

    return {
        "week_start": start,
        "week_end": end,
        "has_data": bool(goals or tasks or sessions or assessments),
        "goals": goals,
        "goal_stats": {
            "total": len(goals),
            "achieved": sum(1 for g in goals if g["effective_status"] == "completed"),
            "missed": sum(1 for g in goals if g["effective_status"] == "missed"),
            "achievement_rate": _goal_rate(goals),
        },
        "task_stats": _task_stats(list(tasks)),
        "study_minutes": sum(s.actual_minutes for s in sessions),
        "study_hours": round(sum(s.actual_minutes for s in sessions) / 60.0, 2),
        "hours_by_skill": [{"name": k, "minutes": v, "hours": round(v / 60.0, 2)} for k, v in sorted(hours_by_skill.items(), key=lambda x: -x[1])],
        "track_comparison": track_comparison,
        "practical_exercises": [serialize_assessment(a) for a in assessments],
        "achievements": [schemas.AchievementOut.model_validate(a).model_dump() for a in achievements],
        "missed_targets": [schemas.MissedTargetOut.model_validate(m).model_dump() for m in missed],
        "review": schemas.ReviewOut.model_validate(review).model_dump() if review else None,
        "next_week_priorities": review.next_priorities if review else "",
        "next_week_goals": next_goals,
    }


# ---------- Monthly ----------
@router.get("/monthly")
def monthly_dashboard(month: str | None = None, current_user: models.User = Depends(get_current_user), db: Session = Depends(get_db)):
    today = date.today()
    if month:
        try:
            year, mon = [int(part) for part in month.split("-")]
            start = date(year, mon, 1)
        except (ValueError, TypeError):
            raise HTTPException(status_code=422, detail="month must use YYYY-MM format")
    else:
        start = today.replace(day=1)
    _, end = _month_bounds(start)
    sync_overdue_tasks(db, current_user.id)
    db.flush()
    sync_missed_targets(db, current_user)
    db.commit()

    goals = [g for g in _goal_list(db, current_user.id, "monthly") if _overlaps(g["start_date"], g["deadline"], start, end)]
    tasks = db.scalars(
        select(models.DailyTask).where(models.DailyTask.user_id == current_user.id, models.DailyTask.task_date >= start, models.DailyTask.task_date <= end)
    ).all()
    sessions = db.scalars(
        select(models.StudySession).where(models.StudySession.user_id == current_user.id, models.StudySession.session_date >= start, models.StudySession.session_date <= end)
    ).all()
    assessments = db.scalars(
        select(models.Assessment).where(models.Assessment.user_id == current_user.id, models.Assessment.assessment_date >= start, models.Assessment.assessment_date <= end)
    ).all()
    revisions = db.scalars(
        select(models.RevisionRecord).where(models.RevisionRecord.user_id == current_user.id, models.RevisionRecord.revised_on >= start, models.RevisionRecord.revised_on <= end)
    ).all()
    projects = db.scalars(select(models.Project).where(models.Project.user_id == current_user.id)).all()
    achievements = db.scalars(
        select(models.Achievement).where(models.Achievement.user_id == current_user.id, models.Achievement.achieved_on >= start, models.Achievement.achieved_on <= end)
    ).all()
    habits = db.scalars(select(models.Habit).where(models.Habit.user_id == current_user.id, models.Habit.archived.is_(False))).all()
    books = db.scalars(select(models.Book).where(models.Book.user_id == current_user.id)).all()
    personal = db.scalars(select(models.PersonalMilestone).where(models.PersonalMilestone.user_id == current_user.id)).all()
    review = db.scalar(
        select(models.Review).where(models.Review.user_id == current_user.id, models.Review.review_type == "monthly", models.Review.period_start == start)
    )

    improved_skill_ids = {r.skill_id for r in revisions} | {a.skill_id for a in assessments if a.skill_id}
    improved_skills = []
    for skill_id in improved_skill_ids:
        skill = db.get(models.Skill, skill_id)
        if skill and skill.user_id == current_user.id:
            skill_assessments = [a for a in assessments if a.skill_id == skill_id]
            improved_skills.append(
                {
                    "id": skill.id,
                    "name": skill.name,
                    "theory_mastery": skill.theory_mastery,
                    "practical_mastery": skill.practical_mastery,
                    "revisions": sum(1 for r in revisions if r.skill_id == skill_id),
                    "assessment_average": round(sum(assessment_percentage(a.score, a.max_marks) for a in skill_assessments) / len(skill_assessments), 1) if skill_assessments else None,
                }
            )

    delivered_projects = []
    for p in projects:
        completion = project_completion(p)
        effective = project_effective_status(p, completion)
        if effective == "completed" and (
            (p.deadline and start <= p.deadline <= end) or (p.updated_at and start <= p.updated_at.date() <= end)
        ):
            delivered_projects.append({"id": p.id, "name": p.name, "completion_percentage": completion})

    certs = [a for a in achievements if "certification" in a.category.lower()]
    habit_logs = [log for h in habits for log in h.logs if start <= log.log_date <= end]
    habit_done = sum(1 for log in habit_logs if log.completed)

    # Six-month comparison ending in this month.
    comparison = []
    for offset in range(5, -1, -1):
        y = start.year
        m = start.month - offset
        while m <= 0:
            m += 12
            y -= 1
        c_start = date(y, m, 1)
        _, c_end = _month_bounds(c_start)
        c_sessions = db.scalars(
            select(models.StudySession).where(
                models.StudySession.user_id == current_user.id,
                models.StudySession.session_date >= c_start,
                models.StudySession.session_date <= c_end,
            )
        ).all()
        c_tasks = db.scalars(
            select(models.DailyTask).where(
                models.DailyTask.user_id == current_user.id,
                models.DailyTask.task_date >= c_start,
                models.DailyTask.task_date <= c_end,
            )
        ).all()
        c_goals = [g for g in _goal_list(db, current_user.id, "monthly") if _overlaps(g["start_date"], g["deadline"], c_start, c_end)]
        fin = _finance_period(db, current_user.id, c_start, c_end)
        comparison.append(
            {
                "month": c_start.strftime("%Y-%m"),
                "study_hours": round(sum(s.actual_minutes for s in c_sessions) / 60.0, 2),
                "tasks_completed": sum(1 for t in c_tasks if t.status == "completed"),
                "goals_achieved": sum(1 for g in c_goals if g["effective_status"] == "completed"),
                "income": fin["income"],
                "expenses": fin["expenses"],
                "savings": fin["savings"],
            }
        )

    finance = _finance_period(db, current_user.id, start, end)
    return {
        "month": start.strftime("%Y-%m"),
        "month_start": start,
        "month_end": end,
        "has_data": bool(goals or tasks or sessions or assessments or finance["transaction_count"]),
        "goals": goals,
        "goal_stats": {
            "total": len(goals),
            "achieved": sum(1 for g in goals if g["effective_status"] == "completed"),
            "missed": sum(1 for g in goals if g["effective_status"] == "missed"),
            "achievement_rate": _goal_rate(goals),
        },
        "study_hours": round(sum(s.actual_minutes for s in sessions) / 60.0, 2),
        "task_stats": _task_stats(list(tasks)),
        "skills_improved": improved_skills,
        "assessments": {
            "total": len(assessments),
            "passed": sum(1 for a in assessments if a.score >= a.pass_mark),
            "average_score": round(sum(assessment_percentage(a.score, a.max_marks) for a in assessments) / len(assessments), 1) if assessments else None,
            "items": [serialize_assessment(a) for a in assessments],
        },
        "projects_delivered": delivered_projects,
        "certifications": [schemas.AchievementOut.model_validate(a).model_dump() for a in certs],
        "finance": finance,
        "personal_development": {
            "habits_total": len(habits),
            "habit_logs": len(habit_logs),
            "habit_completion_rate": round(habit_done / len(habit_logs) * 100.0, 1) if habit_logs else None,
            "books_completed": sum(1 for b in books if b.status == "completed" and b.completed_on and start <= b.completed_on <= end),
            "personal_milestones_achieved": sum(1 for m in personal if m.achieved and m.achieved_on and start <= m.achieved_on <= end),
        },
        "comparison": comparison,
        "review": schemas.ReviewOut.model_validate(review).model_dump() if review else None,
    }


# ---------- Annual ----------
@router.get("/annual")
def annual_dashboard(year: int | None = None, current_user: models.User = Depends(get_current_user), db: Session = Depends(get_db)):
    year = year or date.today().year
    start, end = date(year, 1, 1), date(year, 12, 31)
    goals = [g for g in _goal_list(db, current_user.id, "yearly") if _overlaps(g["start_date"], g["deadline"], start, end)]
    sessions = db.scalars(
        select(models.StudySession).where(models.StudySession.user_id == current_user.id, models.StudySession.session_date >= start, models.StudySession.session_date <= end)
    ).all()
    tasks = db.scalars(
        select(models.DailyTask).where(models.DailyTask.user_id == current_user.id, models.DailyTask.task_date >= start, models.DailyTask.task_date <= end)
    ).all()
    assessments = db.scalars(
        select(models.Assessment).where(models.Assessment.user_id == current_user.id, models.Assessment.assessment_date >= start, models.Assessment.assessment_date <= end)
    ).all()
    projects = db.scalars(select(models.Project).where(models.Project.user_id == current_user.id)).all()
    achievements = db.scalars(
        select(models.Achievement).where(models.Achievement.user_id == current_user.id, models.Achievement.achieved_on >= start, models.Achievement.achieved_on <= end)
    ).all()

    monthly = []
    for month in range(1, 13):
        m_start = date(year, month, 1)
        _, m_end = _month_bounds(m_start)
        m_sessions = [s for s in sessions if m_start <= s.session_date <= m_end]
        m_tasks = [t for t in tasks if m_start <= t.task_date <= m_end]
        m_goals = [g for g in _goal_list(db, current_user.id, "monthly") if _overlaps(g["start_date"], g["deadline"], m_start, m_end)]
        fin = _finance_period(db, current_user.id, m_start, m_end)
        monthly.append(
            {
                "month": m_start.strftime("%Y-%m"),
                "study_hours": round(sum(s.actual_minutes for s in m_sessions) / 60.0, 2),
                "tasks_completed": sum(1 for t in m_tasks if t.status == "completed"),
                "goals_achieved": sum(1 for g in m_goals if g["effective_status"] == "completed"),
                "income": fin["income"],
                "expenses": fin["expenses"],
                "savings": fin["savings"],
            }
        )
    finance = _finance_period(db, current_user.id, start, end)
    delivered = sum(1 for p in projects if project_effective_status(p, project_completion(p)) == "completed")
    return {
        "year": year,
        "has_data": bool(goals or sessions or tasks or assessments or finance["transaction_count"]),
        "goals": goals,
        "goal_stats": {
            "total": len(goals),
            "achieved": sum(1 for g in goals if g["effective_status"] == "completed"),
            "missed": sum(1 for g in goals if g["effective_status"] == "missed"),
            "achievement_rate": _goal_rate(goals),
        },
        "study_hours": round(sum(s.actual_minutes for s in sessions) / 60.0, 2),
        "tasks_completed": sum(1 for t in tasks if t.status == "completed"),
        "assessments_passed": sum(1 for a in assessments if a.score >= a.pass_mark),
        "projects_delivered": delivered,
        "achievements_count": len(achievements),
        "finance": finance,
        "monthly": monthly,
    }


# ---------- CSV export ----------
def _csv_value(value):
    if isinstance(value, (date, datetime)):
        return value.isoformat()
    if isinstance(value, (list, dict)):
        return json.dumps(value, ensure_ascii=False)
    return value


def _csv_response(filename: str, rows: list[dict]) -> StreamingResponse:
    buffer = io.StringIO()
    if rows:
        writer = csv.DictWriter(buffer, fieldnames=list(rows[0].keys()))
        writer.writeheader()
        for row in rows:
            writer.writerow({k: _csv_value(v) for k, v in row.items()})
    else:
        buffer.write("message\nNo records\n")
    buffer.seek(0)
    return StreamingResponse(
        iter([buffer.getvalue()]),
        media_type="text/csv; charset=utf-8",
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )


@router.get("/export/{entity}")
def export_csv(entity: str, current_user: models.User = Depends(get_current_user), db: Session = Depends(get_db)):
    uid = current_user.id
    if entity == "goals":
        rows = _goal_list(db, uid)
    elif entity == "tasks":
        rows = [serialize_task(t) for t in db.scalars(select(models.DailyTask).where(models.DailyTask.user_id == uid).order_by(models.DailyTask.task_date)).all()]
    elif entity == "sessions":
        rows = [
            {
                "id": s.id,
                "session_date": s.session_date,
                "skill": s.skill.name if s.skill else "",
                "track": s.track.name if s.track else "",
                "planned_minutes": s.planned_minutes,
                "actual_minutes": s.actual_minutes,
                "source": s.source,
                "notes": s.notes,
            }
            for s in db.scalars(select(models.StudySession).where(models.StudySession.user_id == uid).order_by(models.StudySession.session_date)).all()
        ]
    elif entity == "skills":
        rows = [serialize_skill(s) for s in db.scalars(select(models.Skill).where(models.Skill.user_id == uid).order_by(models.Skill.id)).all()]
    elif entity == "assessments":
        rows = [serialize_assessment(a) for a in db.scalars(select(models.Assessment).where(models.Assessment.user_id == uid).order_by(models.Assessment.assessment_date)).all()]
    elif entity == "projects":
        rows = []
        for p in db.scalars(select(models.Project).where(models.Project.user_id == uid).order_by(models.Project.id)).all():
            data = serialize_project(p)
            rows.append(
                {
                    "id": data["id"],
                    "name": data["name"],
                    "category": data["category"],
                    "status": data["effective_status"],
                    "start_date": data["start_date"],
                    "deadline": data["deadline"],
                    "completion_percentage": data["completion_percentage"],
                    "technologies": data["technologies"],
                    "github_url": data["github_url"],
                    "milestones": len(data["milestones"]),
                    "tasks": len(data["tasks"]),
                }
            )
    elif entity == "transactions":
        rows = [
            {
                "id": t.id,
                "type": t.type,
                "category": t.category,
                "amount": float(t.amount),
                "transaction_date": t.transaction_date,
                "description": t.description,
                "notes": t.notes,
            }
            for t in db.scalars(select(models.FinanceTransaction).where(models.FinanceTransaction.user_id == uid).order_by(models.FinanceTransaction.transaction_date)).all()
        ]
    elif entity == "achievements":
        rows = [schemas.AchievementOut.model_validate(a).model_dump() for a in db.scalars(select(models.Achievement).where(models.Achievement.user_id == uid).order_by(models.Achievement.achieved_on)).all()]
    elif entity == "reviews":
        rows = [schemas.ReviewOut.model_validate(r).model_dump() for r in db.scalars(select(models.Review).where(models.Review.user_id == uid).order_by(models.Review.period_start)).all()]
    elif entity == "missed-targets":
        rows = [schemas.MissedTargetOut.model_validate(m).model_dump() for m in db.scalars(select(models.MissedTarget).where(models.MissedTarget.user_id == uid).order_by(models.MissedTarget.planned_completion_date)).all()]
    elif entity == "books":
        rows = [schemas.BookOut.model_validate(b).model_dump() for b in db.scalars(select(models.Book).where(models.Book.user_id == uid).order_by(models.Book.id)).all()]
    elif entity == "habits":
        rows = []
        for h in db.scalars(select(models.Habit).where(models.Habit.user_id == uid).order_by(models.Habit.id)).all():
            for log in h.logs:
                rows.append({"habit": h.name, "category": h.category, "log_date": log.log_date, "completed": log.completed, "value": log.value, "notes": log.notes})
    else:
        raise HTTPException(status_code=404, detail="Unknown export entity")
    return _csv_response(f"personal-progress-{entity}.csv", rows)


# ---------- Demo data ----------
def _ensure_demo_tracks(db: Session, user: models.User) -> list[models.LearningTrack]:
    tracks = db.scalars(select(models.LearningTrack).where(models.LearningTrack.user_id == user.id).order_by(models.LearningTrack.id)).all()
    if len(tracks) >= 2:
        return list(tracks[:2])
    for template in DEFAULT_TRACKS:
        existing = db.scalar(select(models.LearningTrack).where(models.LearningTrack.user_id == user.id, models.LearningTrack.name == template["name"]))
        if existing:
            continue
        track = models.LearningTrack(user_id=user.id, name=template["name"], description=template["description"], color=template["color"], icon=template["icon"], priority=1)
        db.add(track)
        db.flush()
        for skill_name in template["skills"]:
            db.add(models.Skill(user_id=user.id, track_id=track.id, name=skill_name, target_level=4))
    db.flush()
    return list(db.scalars(select(models.LearningTrack).where(models.LearningTrack.user_id == user.id).order_by(models.LearningTrack.id)).all()[:2])


@router.post("/demo/seed", response_model=schemas.DemoSeedOut)
def seed_demo_data(current_user: models.User = Depends(get_current_user), db: Session = Depends(get_db)):
    if current_user.demo_data_loaded:
        raise HTTPException(status_code=409, detail="Demo data is already loaded. Clear it first in Settings.")
    today = date.today()
    created: dict[str, int] = defaultdict(int)
    tracks = _ensure_demo_tracks(db, current_user)
    backend, cyber = tracks[0], tracks[1]
    backend_skills = db.scalars(select(models.Skill).where(models.Skill.track_id == backend.id).order_by(models.Skill.id)).all()
    cyber_skills = db.scalars(select(models.Skill).where(models.Skill.track_id == cyber.id).order_by(models.Skill.id)).all()

    # Skills, topics, resources, revisions
    mastery = [(68, 55), (60, 48), (52, 40), (64, 58), (70, 62), (45, 38), (40, 32), (58, 50), (50, 42), (48, 40), (35, 28), (30, 22)]
    for i, skill in enumerate(backend_skills[:12]):
        skill.theory_mastery, skill.practical_mastery = mastery[i]
        skill.current_level = 3 if i < 5 else 2
        skill.confidence = 3 if i < 5 else 2
        created["skills_updated"] += 1
    cyber_mastery = [(55, 42), (60, 52), (50, 40), (48, 36), (56, 44), (45, 35), (42, 32), (50, 40), (38, 30), (34, 26), (30, 22), (36, 30)]
    for i, skill in enumerate(cyber_skills[:12]):
        skill.theory_mastery, skill.practical_mastery = cyber_mastery[i]
        skill.current_level = 3 if i < 4 else 2
        skill.confidence = 3 if i < 4 else 2
        created["skills_updated"] += 1

    topic_templates = {
        "Python": ["Data types and control flow", "Functions and modules", "OOP basics", "Decorators and generators", "Async basics"],
        "FastAPI": ["Routing and parameters", "Pydantic schemas", "Dependency injection", "Authentication", "Testing"],
        "PostgreSQL": ["Tables and constraints", "Joins", "Indexes", "Transactions", "Query planning"],
        "SQL": ["SELECT and filtering", "Aggregations", "Subqueries", "Window functions"],
        "Networking": ["OSI model", "Subnetting", "Routing basics", "Packet analysis"],
        "Linux": ["File permissions", "Processes", "Package management", "Shell scripting"],
        "OWASP Top 10": ["Broken access control", "Injection", "Cryptographic failures", "Security misconfiguration"],
    }
    for skill in list(backend_skills[:6]) + list(cyber_skills[:6]):
        titles = topic_templates.get(skill.name, ["Core concepts", "Hands-on practice", "Common pitfalls"])
        for idx, title in enumerate(titles):
            topic = models.Topic(user_id=current_user.id, skill_id=skill.id, title=title, completed=idx < max(1, len(titles) - 2))
            if topic.completed:
                topic.completed_at = datetime.now() - timedelta(days=10 - idx)
            db.add(topic)
            created["topics"] += 1
        db.add(models.LearningResource(user_id=current_user.id, skill_id=skill.id, title=f"{skill.name} official documentation", url="https://example.com/docs", resource_type="documentation", completed=True))
        created["resources"] += 1

    for i, skill in enumerate((backend_skills[:4] + cyber_skills[:4])):
        db.add(models.RevisionRecord(user_id=current_user.id, skill_id=skill.id, revised_on=today - timedelta(days=3 + i * 2), duration_minutes=30 + i * 5, notes="Demo revision session", confidence_after=3))
        created["revisions"] += 1

    # Goals
    year = today.year
    yearly_1 = models.Goal(user_id=current_user.id, title="Become job-ready in backend engineering", description="Demo goal: build and deploy production APIs.", category="Career", track_id=backend.id, level="yearly", start_date=date(year, 1, 1), deadline=date(year, 12, 31), priority="high", target_value=12, target_unit="skills", actual_value=5, status="active", notes="Demo data")
    yearly_2 = models.Goal(user_id=current_user.id, title="Build strong ethical hacking foundations", description="Demo goal: complete labs and security reports.", category="Career", track_id=cyber.id, level="yearly", start_date=date(year, 1, 1), deadline=date(year, 12, 31), priority="high", target_value=12, target_unit="skills", actual_value=4, status="active", notes="Demo data")
    db.add_all([yearly_1, yearly_2])
    db.flush()
    created["goals"] += 2

    month_start, month_end = _month_bounds(today)
    monthly_1 = models.Goal(user_id=current_user.id, parent_id=yearly_1.id, title="Ship a tested FastAPI project", description="Demo monthly goal.", category="Projects", track_id=backend.id, level="monthly", start_date=month_start, deadline=month_end, priority="high", target_value=4, target_unit="milestones", actual_value=2, status="active", notes="Demo data")
    monthly_2 = models.Goal(user_id=current_user.id, parent_id=yearly_2.id, title="Complete OWASP Top 10 labs", description="Demo monthly goal.", category="Security", track_id=cyber.id, level="monthly", start_date=month_start, deadline=month_end, priority="high", target_value=5, target_unit="labs", actual_value=1, status="active", notes="Demo data")
    prev_month_start = (month_start - timedelta(days=1)).replace(day=1)
    _, prev_month_end = _month_bounds(prev_month_start)
    monthly_prev = models.Goal(user_id=current_user.id, parent_id=yearly_1.id, title="Master SQL joins and indexes", description="Demo goal from last month.", category="Learning", track_id=backend.id, level="monthly", start_date=prev_month_start, deadline=prev_month_end, priority="medium", target_value=4, target_unit="topics", actual_value=4, status="completed", notes="Demo data")
    db.add_all([monthly_1, monthly_2, monthly_prev])
    db.flush()
    created["goals"] += 3

    week_start, week_end = _week_bounds(today)
    weekly_1 = models.Goal(user_id=current_user.id, parent_id=monthly_1.id, title="Finish API authentication module", description="Demo weekly goal.", category="Projects", track_id=backend.id, level="weekly", start_date=week_start, deadline=week_end, priority="high", target_value=5, target_unit="tasks", actual_value=2, status="active", notes="Demo data")
    weekly_2 = models.Goal(user_id=current_user.id, parent_id=monthly_2.id, title="Practise injection labs", description="Demo weekly goal.", category="Security", track_id=cyber.id, level="weekly", start_date=week_start, deadline=week_end, priority="high", target_value=4, target_unit="labs", actual_value=1, status="active", notes="Demo data")
    prev_week_start = week_start - timedelta(days=7)
    prev_week_end = prev_week_start + timedelta(days=6)
    weekly_prev = models.Goal(user_id=current_user.id, parent_id=monthly_prev.id, title="Revise SQL every other day", description="Demo weekly goal from last week.", category="Learning", track_id=backend.id, level="weekly", start_date=prev_week_start, deadline=prev_week_end, priority="medium", target_value=3, target_unit="sessions", actual_value=3, status="completed", notes="Demo data")
    weekly_missed = models.Goal(user_id=current_user.id, parent_id=monthly_2.id, title="Write two security reports", description="Demo missed weekly goal.", category="Security", track_id=cyber.id, level="weekly", start_date=prev_week_start, deadline=prev_week_end, priority="medium", target_value=2, target_unit="reports", actual_value=1, status="active", notes="Demo data")
    db.add_all([weekly_1, weekly_2, weekly_prev, weekly_missed])
    db.flush()
    created["goals"] += 4

    # Tasks and sessions for last 21 days + next 3 days
    task_titles_backend = ["FastAPI routing practice", "Write Pydantic schemas", "PostgreSQL joins exercise", "Add JWT authentication", "Write API tests", "Dockerize the API", "Read SQL indexing guide"]
    task_titles_cyber = ["Subnetting practice", "Nmap lab on local VM", "OWASP injection lab", "Analyse HTTP requests", "Write a security report", "Linux permissions drill", "DNS enumeration exercise"]
    for offset in range(-21, 4):
        day = today + timedelta(days=offset)
        for j in range(2):
            is_backend = (offset + j) % 2 == 0
            skill_pool = backend_skills if is_backend else cyber_skills
            track = backend if is_backend else cyber
            skill = skill_pool[(abs(offset) + j) % max(1, len(skill_pool))] if skill_pool else None
            title_pool = task_titles_backend if is_backend else task_titles_cyber
            planned = 60 if j == 0 else 45
            if offset < 0:
                if offset % 7 == 0 and j == 1:
                    status, actual = "missed", 0
                elif offset % 5 == 0 and j == 1:
                    status, actual = "partial", 25
                else:
                    status, actual = "completed", planned
            elif offset == 0:
                status, actual = ("completed", planned) if j == 0 else ("pending", 0)
            else:
                status, actual = "pending", 0
            task = models.DailyTask(
                user_id=current_user.id,
                goal_id=weekly_1.id if is_backend else weekly_2.id,
                title=title_pool[(abs(offset) + j) % len(title_pool)],
                description="Demo task",
                task_date=day,
                skill_id=skill.id if skill else None,
                track_id=track.id,
                planned_minutes=planned,
                actual_minutes=actual,
                priority="high" if j == 0 else "medium",
                status=status,
                missed_reason="Demo: underestimated the task and ran out of time." if status == "missed" else "",
                notes="Demo data",
            )
            db.add(task)
            db.flush()
            apply_task_rules(task)
            sync_task_session(db, task)
            created["tasks"] += 1

    # Extra manual sessions for 30 days to make charts useful
    for offset in range(-30, 0):
        if offset % 6 == 0:
            continue
        day = today + timedelta(days=offset)
        track = backend if offset % 2 == 0 else cyber
        pool = backend_skills if track.id == backend.id else cyber_skills
        skill = pool[abs(offset) % len(pool)] if pool else None
        db.add(models.StudySession(user_id=current_user.id, skill_id=skill.id if skill else None, track_id=track.id, session_date=day, planned_minutes=60, actual_minutes=40 + (abs(offset) % 4) * 10, source="manual", notes="Demo study session"))
        created["sessions"] += 1

    # Assessments
    assessment_specs = [
        ("FastAPI CRUD API test", "API development test", backend_skills[1] if len(backend_skills) > 1 else None, 100, 82, 50, 75, 12),
        ("SQL joins exercise", "SQL exercise", backend_skills[3] if len(backend_skills) > 3 else None, 50, 41, 25, 40, 18),
        ("OWASP injection lab", "Cybersecurity lab", cyber_skills[5] if len(cyber_skills) > 5 else None, 100, 74, 50, 90, 20),
        ("Linux permissions drill", "Linux exercise", cyber_skills[1] if len(cyber_skills) > 1 else None, 40, 36, 20, 30, 25),
        ("Networking subnetting test", "Networking exercise", cyber_skills[0] if cyber_skills else None, 100, 58, 60, 60, 28),
        ("Python coding challenge", "Coding challenge", backend_skills[0] if backend_skills else None, 100, 88, 50, 65, 32),
    ]
    for title, atype, skill, max_marks, score, pass_mark, minutes, days_ago in assessment_specs:
        db.add(
            models.Assessment(
                user_id=current_user.id,
                title=title,
                assessment_type=atype,
                skill_id=skill.id if skill else None,
                assessment_date=today - timedelta(days=days_ago),
                max_marks=max_marks,
                score=score,
                pass_mark=pass_mark,
                time_taken_minutes=minutes,
                mistakes="Demo: missed edge cases and wrote thin explanations." if score < pass_mark else "Demo: minor mistakes only.",
                improvement_plan="Demo: revise weak topics and repeat a timed exercise.",
                evidence="Demo evidence: local test output and notes.",
            )
        )
        created["assessments"] += 1

    # Projects
    p1 = models.Project(user_id=current_user.id, name="Personal Progress OS API", description="Demo project: production-ready FastAPI backend.", category="Backend", technologies=["Python", "FastAPI", "PostgreSQL", "Docker"], start_date=today - timedelta(days=25), deadline=today + timedelta(days=20), status="in_progress", github_url="https://github.com/example/progress-os", documentation="Demo docs: API reference and setup guide.", manual_completion=0)
    p2 = models.Project(user_id=current_user.id, name="Home Lab Security Audit", description="Demo project: audit a small home network.", category="Cybersecurity", technologies=["Linux", "Nmap", "Wireshark"], start_date=today - timedelta(days=50), deadline=today - timedelta(days=5), status="completed", github_url="https://github.com/example/home-lab-audit", documentation="Demo docs: findings and remediation report.", manual_completion=0)
    p3 = models.Project(user_id=current_user.id, name="Port Scanner in Python", description="Demo project: learn sockets and reporting.", category="Cybersecurity", technologies=["Python", "Sockets"], start_date=today + timedelta(days=5), deadline=today + timedelta(days=40), status="planned", github_url="", documentation="", manual_completion=0)
    db.add_all([p1, p2, p3])
    db.flush()
    p1.skills = backend_skills[:4]
    p2.skills = cyber_skills[:3]
    p3.skills = (backend_skills[:1] + cyber_skills[:1])
    for title, completed, due in [("Database schema and migrations", True, today - timedelta(days=15)), ("Authentication and JWT", True, today - timedelta(days=8)), ("Goals and planner APIs", False, today + timedelta(days=4)), ("Analytics endpoints", False, today + timedelta(days=12))]:
        db.add(models.ProjectMilestone(user_id=current_user.id, project_id=p1.id, title=title, completed=completed, due_date=due, completed_at=datetime.now() if completed else None))
    for title, completed, due in [("Map the home network", True, today - timedelta(days=40)), ("Run vulnerability scan", True, today - timedelta(days=25)), ("Write remediation report", True, today - timedelta(days=8))]:
        db.add(models.ProjectMilestone(user_id=current_user.id, project_id=p2.id, title=title, completed=completed, due_date=due, completed_at=datetime.now() if completed else None))
    for title, status in [("Design CLI arguments", "pending"), ("Implement TCP connect scan", "pending"), ("Add JSON report output", "pending")]:
        db.add(models.ProjectTask(user_id=current_user.id, project_id=p3.id, title=title, status=status))
    created["projects"] += 3

    # Finance — demo amounts are scaled so they stay realistic in NPR and USD workspaces.
    money_factor = 0.1 if current_user.currency == "USD" else 1.0

    def money(amount: float) -> float:
        return round(amount * money_factor, 2)

    for month_offset in range(-2, 1):
        m_start = date(today.year, today.month, 1)
        y, m = m_start.year, m_start.month + month_offset
        while m <= 0:
            m += 12
            y -= 1
        base = date(y, m, 1)
        db.add(models.FinanceTransaction(user_id=current_user.id, type="income", category="Internship", amount=money(18000), transaction_date=base + timedelta(days=4), description="Demo monthly internship stipend", notes="Demo data"))
        db.add(models.FinanceTransaction(user_id=current_user.id, type="income", category="Freelancing", amount=money(4500 + month_offset * 500), transaction_date=base + timedelta(days=14), description="Demo freelance landing page", notes="Demo data"))
        db.add(models.FinanceTransaction(user_id=current_user.id, type="expense", category="Internet", amount=money(799), transaction_date=base + timedelta(days=2), description="Demo broadband bill", notes="Demo data"))
        db.add(models.FinanceTransaction(user_id=current_user.id, type="expense", category="Courses", amount=money(1499), transaction_date=base + timedelta(days=8), description="Demo backend course", notes="Demo data"))
        db.add(models.FinanceTransaction(user_id=current_user.id, type="expense", category="Personal expenses", amount=money(3200 + (month_offset + 2) * 250), transaction_date=base + timedelta(days=16), description="Demo food and travel", notes="Demo data"))
        created["transactions"] += 5
    db.add(models.FinanceTransaction(user_id=current_user.id, type="expense", category="Certifications", amount=money(2999), transaction_date=today - timedelta(days=12), description="Demo certification exam voucher", notes="Demo data"))
    created["transactions"] += 1
    db.add_all(
        [
            models.FinancialGoal(user_id=current_user.id, name="Emergency fund", goal_type="emergency_fund", target_amount=money(60000), current_amount=money(22000), deadline=today + timedelta(days=180), notes="Demo data"),
            models.FinancialGoal(user_id=current_user.id, name="Certification fund", goal_type="certification_fund", target_amount=money(15000), current_amount=money(6500), deadline=today + timedelta(days=90), notes="Demo data"),
        ]
    )
    created["financial_goals"] += 2
    for category, limit in [("Courses", 2500), ("Internet", 1000), ("Personal expenses", 4500)]:
        db.add(models.Budget(user_id=current_user.id, month=today.strftime("%Y-%m"), category=category, amount_limit=money(limit)))
        created["budgets"] += 1

    # Habits, books, personal milestones
    habit_specs = [("Read 20 pages", "reading", 7), ("English speaking practice", "english", 5), ("Workout", "fitness", 4), ("Chess puzzles", "chess", 5)]
    for name, category, freq in habit_specs:
        habit = models.Habit(user_id=current_user.id, name=name, category=category, frequency_per_week=freq, description="Demo habit")
        db.add(habit)
        db.flush()
        for offset in range(-13, 1):
            if (offset + len(name)) % 4 == 0:
                continue
            db.add(models.HabitLog(user_id=current_user.id, habit_id=habit.id, log_date=today + timedelta(days=offset), completed=True, value=1, notes="Demo log"))
        created["habits"] += 1
    db.add_all(
        [
            models.Book(user_id=current_user.id, title="Clean Code", author="Robert C. Martin", total_pages=464, pages_read=464, status="completed", started_on=today - timedelta(days=60), completed_on=today - timedelta(days=20), rating=5, notes="Demo data"),
            models.Book(user_id=current_user.id, title="The Web Application Hacker's Handbook", author="Dafydd Stuttard", total_pages=912, pages_read=310, status="reading", started_on=today - timedelta(days=25), notes="Demo data"),
            models.Book(user_id=current_user.id, title="Atomic Habits", author="James Clear", total_pages=320, pages_read=0, status="want_to_read", notes="Demo data"),
        ]
    )
    created["books"] += 3
    db.add_all(
        [
            models.PersonalMilestone(user_id=current_user.id, title="Give a 5-minute English talk", category="english", target_date=today + timedelta(days=30), achieved=False, description="Demo milestone"),
            models.PersonalMilestone(user_id=current_user.id, title="Complete 20 chess puzzles in a week", category="chess", target_date=today - timedelta(days=10), achieved_on=today - timedelta(days=11), achieved=True, description="Demo milestone", evidence="Demo puzzle history"),
        ]
    )
    created["personal_milestones"] += 2

    # Achievements (manual demo, verified with evidence)
    db.add_all(
        [
            models.Achievement(user_id=current_user.id, title="Demo: SQL joins mastered", description="Demo achievement for measurable SQL practice.", category="Learning milestones", achieved_on=today - timedelta(days=18), evidence="Demo: 41/50 on SQL joins exercise", badge="database", xp=60, verified=True, auto_awarded=False),
            models.Achievement(user_id=current_user.id, title="Demo: Home lab audit delivered", description="Demo achievement for a completed security project.", category="Cybersecurity labs", achieved_on=today - timedelta(days=8), evidence="Demo: audit report and scan output", badge="shield-check", xp=120, verified=True, auto_awarded=False),
        ]
    )
    created["achievements"] += 2

    # Reviews
    db.add_all(
        [
            models.Review(user_id=current_user.id, review_type="weekly", period_start=week_start, period_end=week_end, title="Demo weekly review", wins="Finished two backend tasks and one security lab.", challenges="Missed one task because the estimate was too low.", lessons="Plan 20% less work each day.", next_priorities="Finish JWT auth and repeat the injection lab.", corrective_actions="Split large tasks into 45-minute blocks.", missed_target_reasons="Underestimated the task.", rating=4, notes="Demo data"),
            models.Review(user_id=current_user.id, review_type="weekly", period_start=prev_week_start, period_end=prev_week_end, title="Demo previous weekly review", wins="Completed SQL revision sessions.", challenges="Security report took longer than planned.", lessons="Start reports earlier.", next_priorities="Finish API auth module.", corrective_actions="Block Friday morning for writing.", missed_target_reasons="Time management.", rating=3, notes="Demo data"),
            models.Review(user_id=current_user.id, review_type="monthly", period_start=month_start, period_end=month_end, title="Demo monthly review", wins="Consistent study rhythm and first freelance income.", challenges="Theory is ahead of practical work.", lessons="Add one lab for every two theory sessions.", next_priorities="Ship the API project and finish OWASP labs.", corrective_actions="Protect two practical sessions each week.", missed_target_reasons="Busy week and low time estimates.", rating=4, notes="Demo data"),
        ]
    )
    created["reviews"] += 3

    current_user.demo_data_loaded = True
    db.flush()
    sync_missed_targets(db, current_user)
    check_auto_achievements(db, current_user.id)
    db.commit()
    return {"message": "Demo data loaded. It is labelled as demo data and can be cleared in Settings.", "created": dict(created)}


@router.delete("/demo/clear", response_model=schemas.MessageOut)
def clear_all_data(current_user: models.User = Depends(get_current_user), db: Session = Depends(get_db)):
    uid = current_user.id
    for model in [
        models.MissedTarget,
        models.Review,
        models.PersonalMilestone,
        models.Book,
        models.HabitLog,
        models.Habit,
        models.Budget,
        models.FinancialGoal,
        models.FinanceTransaction,
        models.FinanceCategory,
        models.Achievement,
        models.Project,
        models.Assessment,
        models.AssessmentType,
        models.StudySession,
        models.DailyTask,
        models.Goal,
        models.RevisionRecord,
        models.LearningResource,
        models.Topic,
        models.Skill,
        models.LearningTrack,
    ]:
        db.execute(delete(model).where(model.user_id == uid))
    db.flush()
    current_user.demo_data_loaded = False
    seed_user_defaults(db, current_user)
    db.commit()
    return {"message": "All records were cleared. Assessment types and finance categories were restored."}
