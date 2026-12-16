export type Priority = 'low' | 'medium' | 'high' | 'critical'
export type GoalLevel = 'yearly' | 'monthly' | 'weekly'
export type TaskStatus = 'pending' | 'completed' | 'partial' | 'missed'

export interface User {
  id: number
  email: string
  full_name: string
  daily_study_hours: number
  planned_study_days: number[]
  gamification_enabled: boolean
  modules: Record<string, boolean>
  currency: string
  demo_data_loaded: boolean
  created_at: string
}

export interface TrackProgress {
  skill_count: number
  theory_mastery: number
  practical_mastery: number
  overall_progress: number
  study_minutes: number
}

export interface Track {
  id: number
  name: string
  description: string
  color: string
  icon: string
  priority: number
  archived: boolean
  created_at: string
  updated_at: string
  progress?: TrackProgress
}

export interface Skill {
  id: number
  track_id: number
  track_name?: string
  track_color?: string
  name: string
  description: string
  current_level: number
  target_level: number
  theory_mastery: number
  practical_mastery: number
  overall_mastery?: number
  confidence: number
  archived: boolean
  topics_total?: number
  topics_completed?: number
  topics_remaining?: number
  topic_completion?: number
  created_at: string
  updated_at: string
}

export interface Topic {
  id: number
  skill_id: number
  title: string
  completed: boolean
  completed_at: string | null
  notes: string
}

export interface Resource {
  id: number
  skill_id: number
  title: string
  url: string
  resource_type: string
  completed: boolean
}

export interface Revision {
  id: number
  skill_id: number
  revised_on: string
  duration_minutes: number
  notes: string
  confidence_after: number
}

export interface SkillDetail extends Skill {
  topics: Topic[]
  resources: Resource[]
  revisions: Revision[]
  assessments: Assessment[]
  projects: { id: number; name: string; status: string }[]
  assessment_average: number | null
}

export interface Goal {
  id: number
  title: string
  description: string
  category: string
  track_id: number | null
  track_name: string | null
  level: GoalLevel
  start_date: string
  deadline: string
  priority: Priority
  target_value: number | null
  target_unit: string
  actual_value: number
  status: string
  effective_status: string
  completion_percentage: number
  parent_id: number | null
  parent_title: string | null
  notes: string
  evidence: string
  rescheduled_to: string | null
  reschedule_reason: string
  completed_at: string | null
  days_remaining: number | null
  children_count: number
  created_at: string
  updated_at: string
}

export interface DailyTask {
  id: number
  title: string
  description: string
  task_date: string
  goal_id: number | null
  goal_title: string | null
  skill_id: number | null
  skill_name: string | null
  track_id: number | null
  track_name: string | null
  planned_minutes: number
  actual_minutes: number
  priority: Priority
  status: TaskStatus
  completion_credit: number
  rescheduled_from: string | null
  rescheduled_to: string | null
  reschedule_reason: string
  missed_reason: string
  notes: string
  evidence: string
  was_rescheduled: boolean
  created_at: string
  updated_at: string
}

export interface StudySession {
  id: number
  task_id: number | null
  skill_id: number | null
  skill_name: string | null
  track_id: number | null
  track_name: string | null
  session_date: string
  planned_minutes: number
  actual_minutes: number
  source: string
  notes: string
  created_at: string
}

export interface AssessmentType {
  id: number
  name: string
  archived: boolean
}

export interface Assessment {
  id: number
  title: string
  assessment_type: string
  skill_id: number | null
  skill_name: string | null
  project_id: number | null
  project_name: string | null
  assessment_date: string
  max_marks: number
  score: number
  pass_mark: number
  percentage: number
  passed: boolean
  time_taken_minutes: number
  mistakes: string
  improvement_plan: string
  evidence: string
  created_at: string
  updated_at: string
}

export interface Milestone {
  id: number
  project_id: number
  title: string
  description: string
  due_date: string | null
  completed: boolean
  completed_at: string | null
}

export interface ProjectTask {
  id: number
  project_id: number
  title: string
  status: 'pending' | 'in_progress' | 'completed'
  due_date: string | null
}

export interface Project {
  id: number
  name: string
  description: string
  category: string
  technologies: string[]
  start_date: string
  deadline: string | null
  status: string
  effective_status: string
  github_url: string
  documentation: string
  manual_completion: number
  completion_percentage: number
  skills: Skill[]
  milestones: Milestone[]
  tasks: ProjectTask[]
  created_at: string
  updated_at: string
}

export interface Achievement {
  id: number
  code: string | null
  title: string
  description: string
  category: string
  achieved_on: string
  evidence: string
  badge: string
  xp: number
  verified: boolean
  auto_awarded: boolean
  created_at: string
}

export interface AchievementSummary {
  xp_total: number
  level: number
  level_progress: number
  xp_to_next_level: number
  next_level_xp: number
  achievement_count: number
  verified_count: number
  pending_verification: number
  streak_days: number
  categories: Record<string, number>
  gamification_enabled: boolean
  recent: Achievement[]
}

export interface FinanceCategory {
  id: number
  name: string
  type: 'income' | 'expense'
  archived: boolean
}

export interface Transaction {
  id: number
  type: 'income' | 'expense'
  category: string
  amount: number
  transaction_date: string
  description: string
  notes: string
  created_at: string
}

export interface FinancialGoal {
  id: number
  name: string
  goal_type: string
  target_amount: number
  current_amount: number
  deadline: string | null
  notes: string
  progress_percentage: number
  created_at: string
}

export interface Budget {
  id: number
  month: string
  category: string
  amount_limit: number
  spent: number
}

export interface FinanceSummary {
  period: { date_from: string; date_to: string }
  has_data: boolean
  monthly_income: number
  monthly_expenses: number
  net_savings: number
  savings_rate: number | null
  total_education_expenditure: number
  certification_expenditure: number
  freelancing_income: number
  net_worth: number
  all_time_income: number
  all_time_expenses: number
  expense_by_category: { name: string; value: number }[]
  income_by_category: { name: string; value: number }[]
  monthly_series: { month: string; income: number; expenses: number; savings: number; savings_rate: number | null }[]
  financial_goals: FinancialGoal[]
  budgets: Budget[]
}

export interface HabitLog {
  id: number
  habit_id: number
  log_date: string
  completed: boolean
  value: number
  notes: string
}

export interface Habit {
  id: number
  name: string
  description: string
  category: string
  frequency_per_week: number
  active: boolean
  archived: boolean
  logs: HabitLog[]
  current_streak: number
}

export interface Book {
  id: number
  title: string
  author: string
  total_pages: number
  pages_read: number
  status: 'want_to_read' | 'reading' | 'completed'
  started_on: string | null
  completed_on: string | null
  rating: number | null
  notes: string
}

export interface PersonalMilestone {
  id: number
  title: string
  description: string
  category: string
  target_date: string | null
  achieved_on: string | null
  achieved: boolean
  evidence: string
}

export interface Review {
  id: number
  review_type: 'weekly' | 'monthly'
  period_start: string
  period_end: string
  title: string
  wins: string
  challenges: string
  lessons: string
  next_priorities: string
  corrective_actions: string
  missed_target_reasons: string
  rating: number
  notes: string
  created_at: string
  updated_at: string
}

export interface MissedTarget {
  id: number
  source_type: string
  source_id: number
  goal_id: number | null
  task_id: number | null
  title: string
  original_target: string
  planned_completion_date: string
  actual_result: string
  reason: string
  time_management_issue: boolean
  external_blocker: string
  corrective_action: string
  new_deadline: string | null
  final_outcome: string
  created_at: string
  updated_at: string
}

export interface MissedTargetsResponse {
  items: MissedTarget[]
  patterns: { label: string; count: number; type: string }[]
  suggestions: string[]
}

export interface DashboardData {
  date: string
  week_start: string
  week_end: string
  month_start: string
  month_end: string
  daily_target_hours: number
  today: {
    total: number
    completed: number
    partial: number
    missed: number
    pending: number
    planned_minutes: number
    actual_minutes: number
    completion_rate: number | null
    planned_hours: number
    actual_hours: number
    remaining: number
    achievement_percentage: number | null
    backend_minutes: number
    cybersecurity_minutes: number
    track_minutes: { track_id: number | null; name: string; color: string; minutes: number }[]
  }
  week: {
    total: number
    completed: number
    partial: number
    missed: number
    pending: number
    planned_minutes: number
    actual_minutes: number
    completion_rate: number | null
    study_minutes: number
    study_hours: number
    achievement_rate: number | null
    goal_count: number
    achieved_goals: number
    track_minutes: { track_id: number | null; name: string; color: string; minutes: number }[]
  }
  month: {
    study_minutes: number
    study_hours: number
    achievement_rate: number | null
    goal_count: number
    achieved_goals: number
    finance: { income: number; expenses: number; savings: number; savings_rate: number | null; transaction_count: number }
  }
  year: { achievement_rate: number | null; goal_count: number; achieved_goals: number }
  tracks: (Track & TrackProgress)[]
  upcoming_deadlines: Goal[]
  overdue_goals: Goal[]
  recent_achievements: Achievement[]
  xp: { xp_total: number; level: number; level_progress: number; xp_to_next_level: number; next_level_xp: number }
  streak_days: number
  study_consistency_30d: number | null
  missed_target_count: number
  has_data: boolean
}

export interface WeeklyData {
  week_start: string
  week_end: string
  has_data: boolean
  goals: Goal[]
  goal_stats: { total: number; achieved: number; missed: number; achievement_rate: number | null }
  task_stats: { total: number; completed: number; partial: number; missed: number; pending: number; planned_minutes: number; actual_minutes: number; completion_rate: number | null }
  study_minutes: number
  study_hours: number
  hours_by_skill: { name: string; minutes: number; hours: number }[]
  track_comparison: { track_id: number; name: string; color: string; planned_minutes: number; actual_minutes: number; tasks_completed: number; tasks_total: number }[]
  practical_exercises: Assessment[]
  achievements: Achievement[]
  missed_targets: MissedTarget[]
  review: Review | null
  next_week_priorities: string
  next_week_goals: Goal[]
}

export interface MonthlyData {
  month: string
  month_start: string
  month_end: string
  has_data: boolean
  goals: Goal[]
  goal_stats: { total: number; achieved: number; missed: number; achievement_rate: number | null }
  study_hours: number
  task_stats: { total: number; completed: number; partial: number; missed: number; pending: number; planned_minutes: number; actual_minutes: number; completion_rate: number | null }
  skills_improved: { id: number; name: string; theory_mastery: number; practical_mastery: number; revisions: number; assessment_average: number | null }[]
  assessments: { total: number; passed: number; average_score: number | null; items: Assessment[] }
  projects_delivered: { id: number; name: string; completion_percentage: number }[]
  certifications: Achievement[]
  finance: { income: number; expenses: number; savings: number; savings_rate: number | null; transaction_count: number }
  personal_development: { habits_total: number; habit_logs: number; habit_completion_rate: number | null; books_completed: number; personal_milestones_achieved: number }
  comparison: { month: string; study_hours: number; tasks_completed: number; goals_achieved: number; income: number; expenses: number; savings: number }[]
  review: Review | null
}

export interface AnnualData {
  year: number
  has_data: boolean
  goals: Goal[]
  goal_stats: { total: number; achieved: number; missed: number; achievement_rate: number | null }
  study_hours: number
  tasks_completed: number
  assessments_passed: number
  projects_delivered: number
  achievements_count: number
  finance: { income: number; expenses: number; savings: number; savings_rate: number | null; transaction_count: number }
  monthly: { month: string; study_hours: number; tasks_completed: number; goals_achieved: number; income: number; expenses: number; savings: number }[]
}

export interface AnalyticsData {
  date_from: string
  date_to: string
  has_data: boolean
  summary: {
    study_hours: number
    tasks_completed: number
    tasks_total: number
    assessments_completed: number
    assessments_passed: number
    average_assessment_score: number | null
    goal_completion_rate: number | null
    income: number
    expenses: number
    savings: number
    savings_rate: number | null
    streak_days: number
  }
  daily_series: { date: string; study_minutes: number; study_hours: number; tasks_completed: number; tasks_planned: number; cumulative_study_hours: number; cumulative_tasks: number; tracks: Record<string, number> }[]
  weekly_series: { week_start: string; study_minutes: number; study_hours: number; tasks_completed: number; achieved: number; missed: number }[]
  monthly_series: { month: string; study_minutes: number; study_hours: number; tasks_completed: number; achieved: number; missed: number }[]
  tracks: (Track & TrackProgress)[]
  skills_mastery: { id: number; name: string; track: string; theory_mastery: number; practical_mastery: number }[]
  goal_stats: { total: number; completed: number; missed: number; partially_achieved: number; rescheduled: number; active: number; completion_rate: number | null }
  finance_monthly: { month: string; income: number; expenses: number; savings: number; savings_rate: number | null }[]
}
