from datetime import date, datetime

from sqlalchemy import (
    JSON,
    Boolean,
    CheckConstraint,
    Column,
    Date,
    DateTime,
    Float,
    ForeignKey,
    Index,
    Integer,
    Numeric,
    String,
    Table,
    Text,
    UniqueConstraint,
    func,
)
from sqlalchemy.orm import relationship

from app.db.base import Base


class TimestampMixin:
    created_at = Column(DateTime(timezone=True), server_default=func.now(), nullable=False)
    updated_at = Column(DateTime(timezone=True), server_default=func.now(), onupdate=func.now(), nullable=False)


project_skills = Table(
    "project_skills",
    Base.metadata,
    Column("project_id", ForeignKey("projects.id", ondelete="CASCADE"), primary_key=True),
    Column("skill_id", ForeignKey("skills.id", ondelete="CASCADE"), primary_key=True),
)


class User(TimestampMixin, Base):
    __tablename__ = "users"

    id = Column(Integer, primary_key=True)
    email = Column(String(255), unique=True, nullable=False, index=True)
    hashed_password = Column(String(255), nullable=False)
    full_name = Column(String(120), nullable=False, default="")
    daily_study_hours = Column(Float, nullable=False, default=4.0)
    planned_study_days = Column(JSON, nullable=False, default=lambda: [0, 1, 2, 3, 4, 5, 6])
    gamification_enabled = Column(Boolean, nullable=False, default=True)
    modules = Column(
        JSON,
        nullable=False,
        default=lambda: {
            "reading": True,
            "english": True,
            "fitness": True,
            "football": True,
            "chess": True,
            "habits": True,
            "milestones": True,
        },
    )
    currency = Column(String(3), nullable=False, default="NPR")
    demo_data_loaded = Column(Boolean, nullable=False, default=False)

    __table_args__ = (CheckConstraint("daily_study_hours > 0 AND daily_study_hours <= 24", name="daily_hours_range"),)


class LearningTrack(TimestampMixin, Base):
    __tablename__ = "learning_tracks"
    __table_args__ = (UniqueConstraint("user_id", "name", name="uq_track_user_name"),)

    id = Column(Integer, primary_key=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    name = Column(String(120), nullable=False)
    description = Column(Text, nullable=False, default="")
    color = Column(String(20), nullable=False, default="#6366f1")
    icon = Column(String(40), nullable=False, default="book-open")
    priority = Column(Integer, nullable=False, default=1)
    archived = Column(Boolean, nullable=False, default=False)

    skills = relationship("Skill", back_populates="track", cascade="all, delete-orphan")


class Skill(TimestampMixin, Base):
    __tablename__ = "skills"
    __table_args__ = (
        UniqueConstraint("user_id", "track_id", "name", name="uq_skill_user_track_name"),
        CheckConstraint("current_level >= 1 AND current_level <= 5", name="current_level_range"),
        CheckConstraint("target_level >= 1 AND target_level <= 5", name="target_level_range"),
        CheckConstraint("theory_mastery >= 0 AND theory_mastery <= 100", name="theory_range"),
        CheckConstraint("practical_mastery >= 0 AND practical_mastery <= 100", name="practical_range"),
        CheckConstraint("confidence >= 1 AND confidence <= 5", name="confidence_range"),
    )

    id = Column(Integer, primary_key=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    track_id = Column(Integer, ForeignKey("learning_tracks.id", ondelete="CASCADE"), nullable=False, index=True)
    name = Column(String(120), nullable=False)
    description = Column(Text, nullable=False, default="")
    current_level = Column(Integer, nullable=False, default=1)
    target_level = Column(Integer, nullable=False, default=4)
    theory_mastery = Column(Integer, nullable=False, default=0)
    practical_mastery = Column(Integer, nullable=False, default=0)
    confidence = Column(Integer, nullable=False, default=1)
    archived = Column(Boolean, nullable=False, default=False)

    track = relationship("LearningTrack", back_populates="skills")
    topics = relationship("Topic", back_populates="skill", cascade="all, delete-orphan", order_by="Topic.id")
    revisions = relationship("RevisionRecord", back_populates="skill", cascade="all, delete-orphan")
    resources = relationship("LearningResource", back_populates="skill", cascade="all, delete-orphan")
    assessments = relationship("Assessment", back_populates="skill")


class Topic(TimestampMixin, Base):
    __tablename__ = "topics"

    id = Column(Integer, primary_key=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    skill_id = Column(Integer, ForeignKey("skills.id", ondelete="CASCADE"), nullable=False, index=True)
    title = Column(String(200), nullable=False)
    completed = Column(Boolean, nullable=False, default=False)
    completed_at = Column(DateTime(timezone=True), nullable=True)
    notes = Column(Text, nullable=False, default="")

    skill = relationship("Skill", back_populates="topics")


class LearningResource(TimestampMixin, Base):
    __tablename__ = "learning_resources"

    id = Column(Integer, primary_key=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    skill_id = Column(Integer, ForeignKey("skills.id", ondelete="CASCADE"), nullable=False, index=True)
    title = Column(String(200), nullable=False)
    url = Column(String(500), nullable=False, default="")
    resource_type = Column(String(50), nullable=False, default="article")
    completed = Column(Boolean, nullable=False, default=False)

    skill = relationship("Skill", back_populates="resources")


class RevisionRecord(TimestampMixin, Base):
    __tablename__ = "revision_records"

    id = Column(Integer, primary_key=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    skill_id = Column(Integer, ForeignKey("skills.id", ondelete="CASCADE"), nullable=False, index=True)
    revised_on = Column(Date, nullable=False, default=date.today)
    duration_minutes = Column(Integer, nullable=False, default=0)
    notes = Column(Text, nullable=False, default="")
    confidence_after = Column(Integer, nullable=False, default=3)

    skill = relationship("Skill", back_populates="revisions")

    __table_args__ = (CheckConstraint("confidence_after >= 1 AND confidence_after <= 5", name="revision_confidence_range"),)


class Goal(TimestampMixin, Base):
    __tablename__ = "goals"
    __table_args__ = (
        CheckConstraint("level IN ('yearly','monthly','weekly')", name="goal_level"),
        CheckConstraint("priority IN ('low','medium','high','critical')", name="goal_priority"),
        CheckConstraint("status IN ('active','completed','archived')", name="goal_status"),
        Index("ix_goals_user_level_deadline", "user_id", "level", "deadline"),
    )

    id = Column(Integer, primary_key=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    title = Column(String(200), nullable=False)
    description = Column(Text, nullable=False, default="")
    category = Column(String(80), nullable=False, default="General")
    track_id = Column(Integer, ForeignKey("learning_tracks.id", ondelete="SET NULL"), nullable=True, index=True)
    level = Column(String(20), nullable=False, index=True)
    start_date = Column(Date, nullable=False, default=date.today)
    deadline = Column(Date, nullable=False)
    priority = Column(String(20), nullable=False, default="medium")
    target_value = Column(Float, nullable=True)
    target_unit = Column(String(40), nullable=False, default="units")
    actual_value = Column(Float, nullable=False, default=0)
    status = Column(String(20), nullable=False, default="active")
    parent_id = Column(Integer, ForeignKey("goals.id", ondelete="SET NULL"), nullable=True, index=True)
    notes = Column(Text, nullable=False, default="")
    evidence = Column(Text, nullable=False, default="")
    rescheduled_to = Column(Date, nullable=True)
    reschedule_reason = Column(Text, nullable=False, default="")
    completed_at = Column(DateTime(timezone=True), nullable=True)

    track = relationship("LearningTrack")
    parent = relationship("Goal", remote_side="Goal.id", back_populates="children")
    children = relationship("Goal", back_populates="parent")
    tasks = relationship("DailyTask", back_populates="goal")


class DailyTask(TimestampMixin, Base):
    __tablename__ = "daily_tasks"
    __table_args__ = (
        CheckConstraint("priority IN ('low','medium','high','critical')", name="task_priority"),
        CheckConstraint("status IN ('pending','completed','partial','missed')", name="task_status"),
        CheckConstraint("planned_minutes > 0", name="planned_minutes_positive"),
        CheckConstraint("actual_minutes >= 0", name="actual_minutes_nonnegative"),
        Index("ix_tasks_user_date", "user_id", "task_date"),
    )

    id = Column(Integer, primary_key=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    goal_id = Column(Integer, ForeignKey("goals.id", ondelete="SET NULL"), nullable=True, index=True)
    title = Column(String(200), nullable=False)
    description = Column(Text, nullable=False, default="")
    task_date = Column(Date, nullable=False, default=date.today, index=True)
    skill_id = Column(Integer, ForeignKey("skills.id", ondelete="SET NULL"), nullable=True, index=True)
    track_id = Column(Integer, ForeignKey("learning_tracks.id", ondelete="SET NULL"), nullable=True, index=True)
    planned_minutes = Column(Integer, nullable=False, default=60)
    actual_minutes = Column(Integer, nullable=False, default=0)
    priority = Column(String(20), nullable=False, default="medium")
    status = Column(String(20), nullable=False, default="pending")
    completion_credit = Column(Float, nullable=False, default=0)
    rescheduled_from = Column(Date, nullable=True)
    rescheduled_to = Column(Date, nullable=True)
    reschedule_reason = Column(Text, nullable=False, default="")
    missed_reason = Column(Text, nullable=False, default="")
    notes = Column(Text, nullable=False, default="")
    evidence = Column(Text, nullable=False, default="")

    goal = relationship("Goal", back_populates="tasks")
    skill = relationship("Skill")
    track = relationship("LearningTrack")


class StudySession(TimestampMixin, Base):
    __tablename__ = "study_sessions"
    __table_args__ = (
        CheckConstraint("actual_minutes >= 0", name="session_minutes_nonnegative"),
        Index("ix_sessions_user_date", "user_id", "session_date"),
    )

    id = Column(Integer, primary_key=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    task_id = Column(Integer, ForeignKey("daily_tasks.id", ondelete="CASCADE"), nullable=True, unique=True, index=True)
    skill_id = Column(Integer, ForeignKey("skills.id", ondelete="SET NULL"), nullable=True, index=True)
    track_id = Column(Integer, ForeignKey("learning_tracks.id", ondelete="SET NULL"), nullable=True, index=True)
    session_date = Column(Date, nullable=False, default=date.today, index=True)
    planned_minutes = Column(Integer, nullable=False, default=0)
    actual_minutes = Column(Integer, nullable=False, default=0)
    source = Column(String(20), nullable=False, default="manual")
    notes = Column(Text, nullable=False, default="")

    skill = relationship("Skill")
    track = relationship("LearningTrack")


class AssessmentType(TimestampMixin, Base):
    __tablename__ = "assessment_types"
    __table_args__ = (UniqueConstraint("user_id", "name", name="uq_assessment_type_user_name"),)

    id = Column(Integer, primary_key=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    name = Column(String(100), nullable=False)
    archived = Column(Boolean, nullable=False, default=False)


class Assessment(TimestampMixin, Base):
    __tablename__ = "assessments"
    __table_args__ = (
        CheckConstraint("max_marks > 0", name="max_marks_positive"),
        CheckConstraint("score >= 0 AND score <= max_marks", name="score_range"),
        CheckConstraint("pass_mark >= 0 AND pass_mark <= max_marks", name="pass_mark_range"),
        CheckConstraint("time_taken_minutes >= 0", name="time_nonnegative"),
    )

    id = Column(Integer, primary_key=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    title = Column(String(200), nullable=False)
    assessment_type = Column(String(100), nullable=False)
    skill_id = Column(Integer, ForeignKey("skills.id", ondelete="SET NULL"), nullable=True, index=True)
    project_id = Column(Integer, ForeignKey("projects.id", ondelete="SET NULL"), nullable=True, index=True)
    assessment_date = Column(Date, nullable=False, default=date.today, index=True)
    max_marks = Column(Float, nullable=False, default=100)
    score = Column(Float, nullable=False, default=0)
    pass_mark = Column(Float, nullable=False, default=50)
    time_taken_minutes = Column(Integer, nullable=False, default=0)
    mistakes = Column(Text, nullable=False, default="")
    improvement_plan = Column(Text, nullable=False, default="")
    evidence = Column(Text, nullable=False, default="")

    skill = relationship("Skill", back_populates="assessments")
    project = relationship("Project")


class Project(TimestampMixin, Base):
    __tablename__ = "projects"
    __table_args__ = (
        CheckConstraint("status IN ('planned','in_progress','on_hold','completed','archived')", name="project_status"),
        CheckConstraint("manual_completion >= 0 AND manual_completion <= 100", name="project_manual_completion"),
    )

    id = Column(Integer, primary_key=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    name = Column(String(200), nullable=False)
    description = Column(Text, nullable=False, default="")
    category = Column(String(80), nullable=False, default="General")
    technologies = Column(JSON, nullable=False, default=list)
    start_date = Column(Date, nullable=False, default=date.today)
    deadline = Column(Date, nullable=True)
    status = Column(String(20), nullable=False, default="planned")
    github_url = Column(String(500), nullable=False, default="")
    documentation = Column(Text, nullable=False, default="")
    manual_completion = Column(Float, nullable=False, default=0)

    skills = relationship("Skill", secondary=project_skills, lazy="selectin")
    milestones = relationship("ProjectMilestone", back_populates="project", cascade="all, delete-orphan", order_by="ProjectMilestone.id")
    tasks = relationship("ProjectTask", back_populates="project", cascade="all, delete-orphan", order_by="ProjectTask.id")


class ProjectMilestone(TimestampMixin, Base):
    __tablename__ = "project_milestones"

    id = Column(Integer, primary_key=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    project_id = Column(Integer, ForeignKey("projects.id", ondelete="CASCADE"), nullable=False, index=True)
    title = Column(String(200), nullable=False)
    description = Column(Text, nullable=False, default="")
    due_date = Column(Date, nullable=True)
    completed = Column(Boolean, nullable=False, default=False)
    completed_at = Column(DateTime(timezone=True), nullable=True)

    project = relationship("Project", back_populates="milestones")


class ProjectTask(TimestampMixin, Base):
    __tablename__ = "project_tasks"
    __table_args__ = (CheckConstraint("status IN ('pending','in_progress','completed')", name="project_task_status"),)

    id = Column(Integer, primary_key=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    project_id = Column(Integer, ForeignKey("projects.id", ondelete="CASCADE"), nullable=False, index=True)
    title = Column(String(200), nullable=False)
    status = Column(String(20), nullable=False, default="pending")
    due_date = Column(Date, nullable=True)

    project = relationship("Project", back_populates="tasks")


class Achievement(TimestampMixin, Base):
    __tablename__ = "achievements"
    __table_args__ = (
        UniqueConstraint("user_id", "code", name="uq_achievement_user_code"),
        CheckConstraint("xp >= 0", name="achievement_xp_nonnegative"),
    )

    id = Column(Integer, primary_key=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    code = Column(String(80), nullable=True)
    title = Column(String(200), nullable=False)
    description = Column(Text, nullable=False, default="")
    category = Column(String(80), nullable=False, default="Personal development")
    achieved_on = Column(Date, nullable=False, default=date.today)
    evidence = Column(Text, nullable=False, default="")
    badge = Column(String(80), nullable=False, default="star")
    xp = Column(Integer, nullable=False, default=0)
    verified = Column(Boolean, nullable=False, default=False)
    auto_awarded = Column(Boolean, nullable=False, default=False)


class FinanceCategory(TimestampMixin, Base):
    __tablename__ = "finance_categories"
    __table_args__ = (
        UniqueConstraint("user_id", "name", "type", name="uq_finance_category_user_name_type"),
        CheckConstraint("type IN ('income','expense')", name="finance_category_type"),
    )

    id = Column(Integer, primary_key=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    name = Column(String(80), nullable=False)
    type = Column(String(10), nullable=False)
    archived = Column(Boolean, nullable=False, default=False)


class FinanceTransaction(TimestampMixin, Base):
    __tablename__ = "finance_transactions"
    __table_args__ = (
        CheckConstraint("type IN ('income','expense')", name="finance_tx_type"),
        CheckConstraint("amount > 0", name="finance_amount_positive"),
        Index("ix_finance_user_date", "user_id", "transaction_date"),
    )

    id = Column(Integer, primary_key=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    type = Column(String(10), nullable=False)
    category = Column(String(80), nullable=False)
    amount = Column(Numeric(14, 2), nullable=False)
    transaction_date = Column(Date, nullable=False, default=date.today, index=True)
    description = Column(String(300), nullable=False, default="")
    notes = Column(Text, nullable=False, default="")


class FinancialGoal(TimestampMixin, Base):
    __tablename__ = "financial_goals"
    __table_args__ = (CheckConstraint("target_amount > 0", name="financial_target_positive"),)

    id = Column(Integer, primary_key=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    name = Column(String(150), nullable=False)
    goal_type = Column(String(60), nullable=False, default="general_savings")
    target_amount = Column(Numeric(14, 2), nullable=False)
    current_amount = Column(Numeric(14, 2), nullable=False, default=0)
    deadline = Column(Date, nullable=True)
    notes = Column(Text, nullable=False, default="")


class Budget(TimestampMixin, Base):
    __tablename__ = "budgets"
    __table_args__ = (
        UniqueConstraint("user_id", "month", "category", name="uq_budget_user_month_category"),
        CheckConstraint("amount_limit > 0", name="budget_limit_positive"),
    )

    id = Column(Integer, primary_key=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    month = Column(String(7), nullable=False)
    category = Column(String(80), nullable=False)
    amount_limit = Column(Numeric(14, 2), nullable=False)


class Habit(TimestampMixin, Base):
    __tablename__ = "habits"

    id = Column(Integer, primary_key=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    name = Column(String(150), nullable=False)
    description = Column(Text, nullable=False, default="")
    category = Column(String(60), nullable=False, default="personal")
    frequency_per_week = Column(Integer, nullable=False, default=7)
    active = Column(Boolean, nullable=False, default=True)
    archived = Column(Boolean, nullable=False, default=False)

    logs = relationship("HabitLog", back_populates="habit", cascade="all, delete-orphan")


class HabitLog(TimestampMixin, Base):
    __tablename__ = "habit_logs"
    __table_args__ = (UniqueConstraint("habit_id", "log_date", name="uq_habit_log_date"),)

    id = Column(Integer, primary_key=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    habit_id = Column(Integer, ForeignKey("habits.id", ondelete="CASCADE"), nullable=False, index=True)
    log_date = Column(Date, nullable=False, default=date.today)
    completed = Column(Boolean, nullable=False, default=True)
    value = Column(Float, nullable=False, default=1)
    notes = Column(Text, nullable=False, default="")

    habit = relationship("Habit", back_populates="logs")


class Book(TimestampMixin, Base):
    __tablename__ = "books"
    __table_args__ = (CheckConstraint("status IN ('want_to_read','reading','completed')", name="book_status"),)

    id = Column(Integer, primary_key=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    title = Column(String(200), nullable=False)
    author = Column(String(150), nullable=False, default="")
    total_pages = Column(Integer, nullable=False, default=0)
    pages_read = Column(Integer, nullable=False, default=0)
    status = Column(String(20), nullable=False, default="want_to_read")
    started_on = Column(Date, nullable=True)
    completed_on = Column(Date, nullable=True)
    rating = Column(Integer, nullable=True)
    notes = Column(Text, nullable=False, default="")


class PersonalMilestone(TimestampMixin, Base):
    __tablename__ = "personal_milestones"

    id = Column(Integer, primary_key=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    title = Column(String(200), nullable=False)
    description = Column(Text, nullable=False, default="")
    category = Column(String(60), nullable=False, default="personal")
    target_date = Column(Date, nullable=True)
    achieved_on = Column(Date, nullable=True)
    achieved = Column(Boolean, nullable=False, default=False)
    evidence = Column(Text, nullable=False, default="")


class Review(TimestampMixin, Base):
    __tablename__ = "reviews"
    __table_args__ = (
        UniqueConstraint("user_id", "review_type", "period_start", name="uq_review_user_type_period"),
        CheckConstraint("review_type IN ('weekly','monthly')", name="review_type"),
        CheckConstraint("rating >= 1 AND rating <= 5", name="review_rating_range"),
    )

    id = Column(Integer, primary_key=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    review_type = Column(String(20), nullable=False)
    period_start = Column(Date, nullable=False)
    period_end = Column(Date, nullable=False)
    title = Column(String(200), nullable=False, default="")
    wins = Column(Text, nullable=False, default="")
    challenges = Column(Text, nullable=False, default="")
    lessons = Column(Text, nullable=False, default="")
    next_priorities = Column(Text, nullable=False, default="")
    corrective_actions = Column(Text, nullable=False, default="")
    missed_target_reasons = Column(Text, nullable=False, default="")
    rating = Column(Integer, nullable=False, default=3)
    notes = Column(Text, nullable=False, default="")


class MissedTarget(TimestampMixin, Base):
    __tablename__ = "missed_targets"
    __table_args__ = (
        UniqueConstraint("user_id", "source_type", "source_id", name="uq_missed_source"),
        CheckConstraint("final_outcome IN ('pending','improved','not_improved','abandoned')", name="missed_outcome"),
    )

    id = Column(Integer, primary_key=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    source_type = Column(String(20), nullable=False)
    source_id = Column(Integer, nullable=False)
    goal_id = Column(Integer, ForeignKey("goals.id", ondelete="SET NULL"), nullable=True)
    task_id = Column(Integer, ForeignKey("daily_tasks.id", ondelete="SET NULL"), nullable=True)
    title = Column(String(200), nullable=False)
    original_target = Column(Text, nullable=False, default="")
    planned_completion_date = Column(Date, nullable=False)
    actual_result = Column(Text, nullable=False, default="")
    reason = Column(Text, nullable=False, default="")
    time_management_issue = Column(Boolean, nullable=False, default=False)
    external_blocker = Column(Text, nullable=False, default="")
    corrective_action = Column(Text, nullable=False, default="")
    new_deadline = Column(Date, nullable=True)
    final_outcome = Column(String(20), nullable=False, default="pending")
