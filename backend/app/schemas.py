from datetime import date, datetime
from typing import Any, Literal

from pydantic import BaseModel, ConfigDict, EmailStr, Field, field_validator, model_validator

Priority = Literal["low", "medium", "high", "critical"]
GoalLevel = Literal["yearly", "monthly", "weekly"]
TaskStatus = Literal["pending", "completed", "partial", "missed"]
ProjectStatus = Literal["planned", "in_progress", "on_hold", "completed", "archived"]


class ORMModel(BaseModel):
    model_config = ConfigDict(from_attributes=True)


# ---------- Auth & user ----------
class RegisterIn(BaseModel):
    email: EmailStr
    password: str = Field(min_length=8, max_length=72)
    full_name: str = Field(default="", max_length=120)


class UserOut(ORMModel):
    id: int
    email: EmailStr
    full_name: str
    daily_study_hours: float
    planned_study_days: list[int]
    gamification_enabled: bool
    modules: dict[str, bool]
    currency: str
    demo_data_loaded: bool
    created_at: datetime


class TokenOut(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: UserOut


class UserUpdate(BaseModel):
    full_name: str | None = Field(default=None, max_length=120)
    daily_study_hours: float | None = Field(default=None, gt=0, le=24)
    planned_study_days: list[int] | None = None
    gamification_enabled: bool | None = None
    modules: dict[str, bool] | None = None
    currency: Literal["NPR", "USD"] | None = None

    @field_validator("currency", mode="before")
    @classmethod
    def valid_currency(cls, value: object) -> object:
        if value is None:
            return value
        code = str(value).strip().upper()
        if code not in {"NPR", "USD"}:
            raise ValueError("currency must be NPR or USD")
        return code

    @field_validator("planned_study_days")
    @classmethod
    def valid_days(cls, value: list[int] | None) -> list[int] | None:
        if value is not None:
            if not value or any(day < 0 or day > 6 for day in value):
                raise ValueError("planned_study_days must contain weekday numbers 0-6")
            return sorted(set(value))
        return value


# ---------- Learning ----------
class TrackCreate(BaseModel):
    name: str = Field(min_length=1, max_length=120)
    description: str = ""
    color: str = "#6366f1"
    icon: str = "book-open"
    priority: int = Field(default=1, ge=1, le=5)
    archived: bool = False


class TrackUpdate(BaseModel):
    name: str | None = Field(default=None, min_length=1, max_length=120)
    description: str | None = None
    color: str | None = None
    icon: str | None = None
    priority: int | None = Field(default=None, ge=1, le=5)
    archived: bool | None = None


class TrackOut(ORMModel):
    id: int
    name: str
    description: str
    color: str
    icon: str
    priority: int
    archived: bool
    created_at: datetime
    updated_at: datetime


class TopicCreate(BaseModel):
    title: str = Field(min_length=1, max_length=200)
    completed: bool = False
    notes: str = ""


class TopicUpdate(BaseModel):
    title: str | None = Field(default=None, min_length=1, max_length=200)
    completed: bool | None = None
    notes: str | None = None


class TopicOut(ORMModel):
    id: int
    skill_id: int
    title: str
    completed: bool
    completed_at: datetime | None
    notes: str


class ResourceCreate(BaseModel):
    title: str = Field(min_length=1, max_length=200)
    url: str = ""
    resource_type: str = "article"
    completed: bool = False


class ResourceUpdate(BaseModel):
    title: str | None = Field(default=None, min_length=1, max_length=200)
    url: str | None = None
    resource_type: str | None = None
    completed: bool | None = None


class ResourceOut(ORMModel):
    id: int
    skill_id: int
    title: str
    url: str
    resource_type: str
    completed: bool


class RevisionCreate(BaseModel):
    revised_on: date = Field(default_factory=date.today)
    duration_minutes: int = Field(default=0, ge=0)
    notes: str = ""
    confidence_after: int = Field(default=3, ge=1, le=5)


class RevisionUpdate(BaseModel):
    revised_on: date | None = None
    duration_minutes: int | None = Field(default=None, ge=0)
    notes: str | None = None
    confidence_after: int | None = Field(default=None, ge=1, le=5)


class RevisionOut(ORMModel):
    id: int
    skill_id: int
    revised_on: date
    duration_minutes: int
    notes: str
    confidence_after: int


class SkillCreate(BaseModel):
    track_id: int
    name: str = Field(min_length=1, max_length=120)
    description: str = ""
    current_level: int = Field(default=1, ge=1, le=5)
    target_level: int = Field(default=4, ge=1, le=5)
    theory_mastery: int = Field(default=0, ge=0, le=100)
    practical_mastery: int = Field(default=0, ge=0, le=100)
    confidence: int = Field(default=1, ge=1, le=5)
    archived: bool = False


class SkillUpdate(BaseModel):
    track_id: int | None = None
    name: str | None = Field(default=None, min_length=1, max_length=120)
    description: str | None = None
    current_level: int | None = Field(default=None, ge=1, le=5)
    target_level: int | None = Field(default=None, ge=1, le=5)
    theory_mastery: int | None = Field(default=None, ge=0, le=100)
    practical_mastery: int | None = Field(default=None, ge=0, le=100)
    confidence: int | None = Field(default=None, ge=1, le=5)
    archived: bool | None = None


class SkillOut(ORMModel):
    id: int
    track_id: int
    name: str
    description: str
    current_level: int
    target_level: int
    theory_mastery: int
    practical_mastery: int
    confidence: int
    archived: bool
    created_at: datetime
    updated_at: datetime


# ---------- Goals ----------
class GoalBase(BaseModel):
    title: str = Field(min_length=1, max_length=200)
    description: str = ""
    category: str = Field(default="General", max_length=80)
    track_id: int | None = None
    level: GoalLevel
    start_date: date = Field(default_factory=date.today)
    deadline: date
    priority: Priority = "medium"
    target_value: float | None = Field(default=None, ge=0)
    target_unit: str = Field(default="units", max_length=40)
    actual_value: float = Field(default=0, ge=0)
    status: Literal["active", "completed", "archived"] = "active"
    parent_id: int | None = None
    notes: str = ""
    evidence: str = ""
    rescheduled_to: date | None = None
    reschedule_reason: str = ""

    @model_validator(mode="after")
    def check_dates(self) -> "GoalBase":
        if self.deadline < self.start_date:
            raise ValueError("deadline must be on or after start_date")
        return self


class GoalCreate(GoalBase):
    pass


class GoalUpdate(BaseModel):
    title: str | None = Field(default=None, min_length=1, max_length=200)
    description: str | None = None
    category: str | None = Field(default=None, max_length=80)
    track_id: int | None = None
    level: GoalLevel | None = None
    start_date: date | None = None
    deadline: date | None = None
    priority: Priority | None = None
    target_value: float | None = Field(default=None, ge=0)
    target_unit: str | None = Field(default=None, max_length=40)
    actual_value: float | None = Field(default=None, ge=0)
    status: Literal["active", "completed", "archived"] | None = None
    parent_id: int | None = None
    notes: str | None = None
    evidence: str | None = None
    rescheduled_to: date | None = None
    reschedule_reason: str | None = None


class GoalOut(ORMModel):
    id: int
    title: str
    description: str
    category: str
    track_id: int | None
    track_name: str | None = None
    level: str
    start_date: date
    deadline: date
    priority: str
    target_value: float | None
    target_unit: str
    actual_value: float
    status: str
    effective_status: str = "active"
    completion_percentage: float = 0
    parent_id: int | None
    parent_title: str | None = None
    notes: str
    evidence: str
    rescheduled_to: date | None
    reschedule_reason: str
    completed_at: datetime | None
    days_remaining: int | None = None
    children_count: int = 0
    created_at: datetime
    updated_at: datetime


# ---------- Tasks & sessions ----------
class TaskBase(BaseModel):
    title: str = Field(min_length=1, max_length=200)
    description: str = ""
    task_date: date = Field(default_factory=date.today)
    goal_id: int | None = None
    skill_id: int | None = None
    track_id: int | None = None
    planned_minutes: int = Field(default=60, gt=0, le=1440)
    actual_minutes: int = Field(default=0, ge=0, le=1440)
    priority: Priority = "medium"
    status: TaskStatus = "pending"
    rescheduled_to: date | None = None
    reschedule_reason: str = ""
    missed_reason: str = ""
    notes: str = ""
    evidence: str = ""


class TaskCreate(TaskBase):
    pass


class TaskUpdate(BaseModel):
    title: str | None = Field(default=None, min_length=1, max_length=200)
    description: str | None = None
    task_date: date | None = None
    goal_id: int | None = None
    skill_id: int | None = None
    track_id: int | None = None
    planned_minutes: int | None = Field(default=None, gt=0, le=1440)
    actual_minutes: int | None = Field(default=None, ge=0, le=1440)
    priority: Priority | None = None
    status: TaskStatus | None = None
    rescheduled_to: date | None = None
    reschedule_reason: str | None = None
    missed_reason: str | None = None
    notes: str | None = None
    evidence: str | None = None


class TaskOut(ORMModel):
    id: int
    title: str
    description: str
    task_date: date
    goal_id: int | None
    goal_title: str | None = None
    skill_id: int | None
    skill_name: str | None = None
    track_id: int | None
    track_name: str | None = None
    planned_minutes: int
    actual_minutes: int
    priority: str
    status: str
    completion_credit: float
    rescheduled_from: date | None
    rescheduled_to: date | None
    reschedule_reason: str
    missed_reason: str
    notes: str
    evidence: str
    was_rescheduled: bool = False
    created_at: datetime
    updated_at: datetime


class SessionCreate(BaseModel):
    skill_id: int | None = None
    track_id: int | None = None
    session_date: date = Field(default_factory=date.today)
    planned_minutes: int = Field(default=0, ge=0, le=1440)
    actual_minutes: int = Field(default=60, gt=0, le=1440)
    notes: str = ""


class SessionUpdate(BaseModel):
    skill_id: int | None = None
    track_id: int | None = None
    session_date: date | None = None
    planned_minutes: int | None = Field(default=None, ge=0, le=1440)
    actual_minutes: int | None = Field(default=None, gt=0, le=1440)
    notes: str | None = None


class SessionOut(ORMModel):
    id: int
    task_id: int | None
    skill_id: int | None
    skill_name: str | None = None
    track_id: int | None
    track_name: str | None = None
    session_date: date
    planned_minutes: int
    actual_minutes: int
    source: str
    notes: str
    created_at: datetime


# ---------- Assessments ----------
class AssessmentTypeCreate(BaseModel):
    name: str = Field(min_length=1, max_length=100)
    archived: bool = False


class AssessmentTypeUpdate(BaseModel):
    name: str | None = Field(default=None, min_length=1, max_length=100)
    archived: bool | None = None


class AssessmentTypeOut(ORMModel):
    id: int
    name: str
    archived: bool


class AssessmentBase(BaseModel):
    title: str = Field(min_length=1, max_length=200)
    assessment_type: str = Field(min_length=1, max_length=100)
    skill_id: int | None = None
    project_id: int | None = None
    assessment_date: date = Field(default_factory=date.today)
    max_marks: float = Field(default=100, gt=0)
    score: float = Field(default=0, ge=0)
    pass_mark: float = Field(default=50, ge=0)
    time_taken_minutes: int = Field(default=0, ge=0)
    mistakes: str = ""
    improvement_plan: str = ""
    evidence: str = ""

    @model_validator(mode="after")
    def check_marks(self) -> "AssessmentBase":
        if self.score > self.max_marks:
            raise ValueError("score cannot be greater than max_marks")
        if self.pass_mark > self.max_marks:
            raise ValueError("pass_mark cannot be greater than max_marks")
        return self


class AssessmentCreate(AssessmentBase):
    pass


class AssessmentUpdate(BaseModel):
    title: str | None = Field(default=None, min_length=1, max_length=200)
    assessment_type: str | None = Field(default=None, min_length=1, max_length=100)
    skill_id: int | None = None
    project_id: int | None = None
    assessment_date: date | None = None
    max_marks: float | None = Field(default=None, gt=0)
    score: float | None = Field(default=None, ge=0)
    pass_mark: float | None = Field(default=None, ge=0)
    time_taken_minutes: int | None = Field(default=None, ge=0)
    mistakes: str | None = None
    improvement_plan: str | None = None
    evidence: str | None = None


class AssessmentOut(ORMModel):
    id: int
    title: str
    assessment_type: str
    skill_id: int | None
    skill_name: str | None = None
    project_id: int | None
    project_name: str | None = None
    assessment_date: date
    max_marks: float
    score: float
    pass_mark: float
    percentage: float = 0
    passed: bool = False
    time_taken_minutes: int
    mistakes: str
    improvement_plan: str
    evidence: str
    created_at: datetime
    updated_at: datetime


# ---------- Projects ----------
class MilestoneCreate(BaseModel):
    title: str = Field(min_length=1, max_length=200)
    description: str = ""
    due_date: date | None = None
    completed: bool = False


class MilestoneUpdate(BaseModel):
    title: str | None = Field(default=None, min_length=1, max_length=200)
    description: str | None = None
    due_date: date | None = None
    completed: bool | None = None


class MilestoneOut(ORMModel):
    id: int
    project_id: int
    title: str
    description: str
    due_date: date | None
    completed: bool
    completed_at: datetime | None


class ProjectTaskCreate(BaseModel):
    title: str = Field(min_length=1, max_length=200)
    status: Literal["pending", "in_progress", "completed"] = "pending"
    due_date: date | None = None


class ProjectTaskUpdate(BaseModel):
    title: str | None = Field(default=None, min_length=1, max_length=200)
    status: Literal["pending", "in_progress", "completed"] | None = None
    due_date: date | None = None


class ProjectTaskOut(ORMModel):
    id: int
    project_id: int
    title: str
    status: str
    due_date: date | None


class ProjectBase(BaseModel):
    name: str = Field(min_length=1, max_length=200)
    description: str = ""
    category: str = Field(default="General", max_length=80)
    technologies: list[str] = Field(default_factory=list)
    start_date: date = Field(default_factory=date.today)
    deadline: date | None = None
    status: ProjectStatus = "planned"
    github_url: str = ""
    documentation: str = ""
    manual_completion: float = Field(default=0, ge=0, le=100)
    skill_ids: list[int] = Field(default_factory=list)


class ProjectCreate(ProjectBase):
    pass


class ProjectUpdate(BaseModel):
    name: str | None = Field(default=None, min_length=1, max_length=200)
    description: str | None = None
    category: str | None = Field(default=None, max_length=80)
    technologies: list[str] | None = None
    start_date: date | None = None
    deadline: date | None = None
    status: ProjectStatus | None = None
    github_url: str | None = None
    documentation: str | None = None
    manual_completion: float | None = Field(default=None, ge=0, le=100)
    skill_ids: list[int] | None = None


class ProjectOut(ORMModel):
    id: int
    name: str
    description: str
    category: str
    technologies: list[str]
    start_date: date
    deadline: date | None
    status: str
    effective_status: str = "planned"
    github_url: str
    documentation: str
    manual_completion: float
    completion_percentage: float = 0
    skills: list[SkillOut] = Field(default_factory=list)
    milestones: list[MilestoneOut] = Field(default_factory=list)
    tasks: list[ProjectTaskOut] = Field(default_factory=list)
    created_at: datetime
    updated_at: datetime


# ---------- Achievements ----------
class AchievementCreate(BaseModel):
    title: str = Field(min_length=1, max_length=200)
    description: str = ""
    category: str = Field(default="Personal development", max_length=80)
    achieved_on: date = Field(default_factory=date.today)
    evidence: str = ""
    badge: str = "star"
    xp: int = Field(default=0, ge=0, le=10000)
    verified: bool = False


class AchievementUpdate(BaseModel):
    title: str | None = Field(default=None, min_length=1, max_length=200)
    description: str | None = None
    category: str | None = Field(default=None, max_length=80)
    achieved_on: date | None = None
    evidence: str | None = None
    badge: str | None = None
    xp: int | None = Field(default=None, ge=0, le=10000)
    verified: bool | None = None


class AchievementOut(ORMModel):
    id: int
    code: str | None
    title: str
    description: str
    category: str
    achieved_on: date
    evidence: str
    badge: str
    xp: int
    verified: bool
    auto_awarded: bool
    created_at: datetime


# ---------- Finance ----------
class FinanceCategoryCreate(BaseModel):
    name: str = Field(min_length=1, max_length=80)
    type: Literal["income", "expense"]
    archived: bool = False


class FinanceCategoryUpdate(BaseModel):
    name: str | None = Field(default=None, min_length=1, max_length=80)
    archived: bool | None = None


class FinanceCategoryOut(ORMModel):
    id: int
    name: str
    type: str
    archived: bool


class TransactionCreate(BaseModel):
    type: Literal["income", "expense"]
    category: str = Field(min_length=1, max_length=80)
    amount: float = Field(gt=0)
    transaction_date: date = Field(default_factory=date.today)
    description: str = Field(default="", max_length=300)
    notes: str = ""


class TransactionUpdate(BaseModel):
    type: Literal["income", "expense"] | None = None
    category: str | None = Field(default=None, min_length=1, max_length=80)
    amount: float | None = Field(default=None, gt=0)
    transaction_date: date | None = None
    description: str | None = Field(default=None, max_length=300)
    notes: str | None = None


class TransactionOut(ORMModel):
    id: int
    type: str
    category: str
    amount: float
    transaction_date: date
    description: str
    notes: str
    created_at: datetime


class FinancialGoalCreate(BaseModel):
    name: str = Field(min_length=1, max_length=150)
    goal_type: str = Field(default="general_savings", max_length=60)
    target_amount: float = Field(gt=0)
    current_amount: float = Field(default=0, ge=0)
    deadline: date | None = None
    notes: str = ""


class FinancialGoalUpdate(BaseModel):
    name: str | None = Field(default=None, min_length=1, max_length=150)
    goal_type: str | None = Field(default=None, max_length=60)
    target_amount: float | None = Field(default=None, gt=0)
    current_amount: float | None = Field(default=None, ge=0)
    deadline: date | None = None
    notes: str | None = None


class FinancialGoalOut(ORMModel):
    id: int
    name: str
    goal_type: str
    target_amount: float
    current_amount: float
    deadline: date | None
    notes: str
    progress_percentage: float = 0
    created_at: datetime


class BudgetCreate(BaseModel):
    month: str = Field(pattern=r"^\d{4}-\d{2}$")
    category: str = Field(min_length=1, max_length=80)
    amount_limit: float = Field(gt=0)


class BudgetUpdate(BaseModel):
    month: str | None = Field(default=None, pattern=r"^\d{4}-\d{2}$")
    category: str | None = Field(default=None, min_length=1, max_length=80)
    amount_limit: float | None = Field(default=None, gt=0)


class BudgetOut(ORMModel):
    id: int
    month: str
    category: str
    amount_limit: float
    spent: float = 0


# ---------- Life ----------
class HabitCreate(BaseModel):
    name: str = Field(min_length=1, max_length=150)
    description: str = ""
    category: str = Field(default="personal", max_length=60)
    frequency_per_week: int = Field(default=7, ge=1, le=7)
    active: bool = True
    archived: bool = False


class HabitUpdate(BaseModel):
    name: str | None = Field(default=None, min_length=1, max_length=150)
    description: str | None = None
    category: str | None = Field(default=None, max_length=60)
    frequency_per_week: int | None = Field(default=None, ge=1, le=7)
    active: bool | None = None
    archived: bool | None = None


class HabitLogCreate(BaseModel):
    log_date: date = Field(default_factory=date.today)
    completed: bool = True
    value: float = Field(default=1, ge=0)
    notes: str = ""


class HabitLogOut(ORMModel):
    id: int
    habit_id: int
    log_date: date
    completed: bool
    value: float
    notes: str


class HabitOut(ORMModel):
    id: int
    name: str
    description: str
    category: str
    frequency_per_week: int
    active: bool
    archived: bool
    logs: list[HabitLogOut] = Field(default_factory=list)
    current_streak: int = 0


class BookCreate(BaseModel):
    title: str = Field(min_length=1, max_length=200)
    author: str = Field(default="", max_length=150)
    total_pages: int = Field(default=0, ge=0)
    pages_read: int = Field(default=0, ge=0)
    status: Literal["want_to_read", "reading", "completed"] = "want_to_read"
    started_on: date | None = None
    completed_on: date | None = None
    rating: int | None = Field(default=None, ge=1, le=5)
    notes: str = ""


class BookUpdate(BaseModel):
    title: str | None = Field(default=None, min_length=1, max_length=200)
    author: str | None = Field(default=None, max_length=150)
    total_pages: int | None = Field(default=None, ge=0)
    pages_read: int | None = Field(default=None, ge=0)
    status: Literal["want_to_read", "reading", "completed"] | None = None
    started_on: date | None = None
    completed_on: date | None = None
    rating: int | None = Field(default=None, ge=1, le=5)
    notes: str | None = None


class BookOut(ORMModel):
    id: int
    title: str
    author: str
    total_pages: int
    pages_read: int
    status: str
    started_on: date | None
    completed_on: date | None
    rating: int | None
    notes: str


class PersonalMilestoneCreate(BaseModel):
    title: str = Field(min_length=1, max_length=200)
    description: str = ""
    category: str = Field(default="personal", max_length=60)
    target_date: date | None = None
    achieved_on: date | None = None
    achieved: bool = False
    evidence: str = ""


class PersonalMilestoneUpdate(BaseModel):
    title: str | None = Field(default=None, min_length=1, max_length=200)
    description: str | None = None
    category: str | None = Field(default=None, max_length=60)
    target_date: date | None = None
    achieved_on: date | None = None
    achieved: bool | None = None
    evidence: str | None = None


class PersonalMilestoneOut(ORMModel):
    id: int
    title: str
    description: str
    category: str
    target_date: date | None
    achieved_on: date | None
    achieved: bool
    evidence: str


# ---------- Reviews & missed targets ----------
class ReviewCreate(BaseModel):
    review_type: Literal["weekly", "monthly"]
    period_start: date
    period_end: date
    title: str = Field(default="", max_length=200)
    wins: str = ""
    challenges: str = ""
    lessons: str = ""
    next_priorities: str = ""
    corrective_actions: str = ""
    missed_target_reasons: str = ""
    rating: int = Field(default=3, ge=1, le=5)
    notes: str = ""


class ReviewUpdate(BaseModel):
    title: str | None = Field(default=None, max_length=200)
    period_start: date | None = None
    period_end: date | None = None
    wins: str | None = None
    challenges: str | None = None
    lessons: str | None = None
    next_priorities: str | None = None
    corrective_actions: str | None = None
    missed_target_reasons: str | None = None
    rating: int | None = Field(default=None, ge=1, le=5)
    notes: str | None = None


class ReviewOut(ORMModel):
    id: int
    review_type: str
    period_start: date
    period_end: date
    title: str
    wins: str
    challenges: str
    lessons: str
    next_priorities: str
    corrective_actions: str
    missed_target_reasons: str
    rating: int
    notes: str
    created_at: datetime
    updated_at: datetime


class MissedTargetCreate(BaseModel):
    title: str = Field(min_length=1, max_length=200)
    original_target: str = ""
    planned_completion_date: date
    actual_result: str = ""
    reason: str = ""
    time_management_issue: bool = False
    external_blocker: str = ""
    corrective_action: str = ""
    new_deadline: date | None = None
    final_outcome: Literal["pending", "improved", "not_improved", "abandoned"] = "pending"


class MissedTargetUpdate(BaseModel):
    original_target: str | None = None
    planned_completion_date: date | None = None
    actual_result: str | None = None
    reason: str | None = None
    time_management_issue: bool | None = None
    external_blocker: str | None = None
    corrective_action: str | None = None
    new_deadline: date | None = None
    final_outcome: Literal["pending", "improved", "not_improved", "abandoned"] | None = None


class MissedTargetOut(ORMModel):
    id: int
    source_type: str
    source_id: int
    goal_id: int | None
    task_id: int | None
    title: str
    original_target: str
    planned_completion_date: date
    actual_result: str
    reason: str
    time_management_issue: bool
    external_blocker: str
    corrective_action: str
    new_deadline: date | None
    final_outcome: str
    created_at: datetime
    updated_at: datetime


class DemoSeedOut(BaseModel):
    message: str
    created: dict[str, int]


class MessageOut(BaseModel):
    message: str
    detail: Any | None = None
