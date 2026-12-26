import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  Award,
  BookOpen,
  CalendarRange,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  ClipboardCheck,
  FolderKanban,
  Plus,
  Target,
  TrendingUp,
  Wallet,
} from 'lucide-react'

import { api } from '../lib/api'
import { useAuth } from '../lib/auth'
import { useToast } from '../lib/toast'
import { addDaysISO, formatCurrency, formatDate, formatMonth, formatPercent, monthEndISO, monthStartISO, statusLabel, statusTone, todayISO } from '../lib/format'
import { useFetch } from '../lib/hooks'
import type { AnnualData, Goal, MonthlyData, Track } from '../lib/types'
import { BarSeriesChart, ChartFrame, FinanceComposedChart } from '../components/Charts'
import { GoalCard, GoalFormModal, GoalRescheduleModal } from '../components/GoalManager'
import { ReviewForm } from '../components/ReviewForm'
import { Badge, Button, Card, ConfirmDialog, EmptyState, ErrorState, LoadingState, PageHeader, ProgressBar, SectionHeading, StatCard } from '../components/ui'

interface MonthlyBundle {
  monthly: MonthlyData
  parentGoals: Goal[]
  tracks: Track[]
}

function shiftMonth(month: string, delta: number): string {
  const [y, m] = month.split('-').map(Number)
  const date = new Date(y, m - 1 + delta, 1)
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`
}

export function MonthlyGoals() {
  const { user } = useAuth()
  const navigate = useNavigate()
  const { success, error: toastError } = useToast()
  const [month, setMonth] = useState(todayISO().slice(0, 7))
  const [goalModal, setGoalModal] = useState<{ open: boolean; editing: Goal | null }>({ open: false, editing: null })
  const [rescheduleGoal, setRescheduleGoal] = useState<Goal | null>(null)
  const [deleteGoal, setDeleteGoal] = useState<Goal | null>(null)
  const [deleting, setDeleting] = useState(false)

  const { data, loading, error, refetch } = useFetch<MonthlyBundle>(async () => {
    const [monthly, parentGoals, tracks] = await Promise.all([
      api.get<MonthlyData>(`/monthly?month=${month}`),
      api.get<Goal[]>('/goals?level=yearly'),
      api.get<Track[]>('/tracks'),
    ])
    return { monthly, parentGoals, tracks }
  }, [month])

  const monthly = data?.monthly
  const monthStart = `${month}-01`
  const monthEnd = monthEndISO(monthStart)

  const archiveToggle = async (goal: Goal) => {
    try {
      await api.put(`/goals/${goal.id}`, { status: goal.status === 'archived' ? 'active' : 'archived' })
      success(goal.status === 'archived' ? 'Goal restored.' : 'Goal archived.')
      await refetch()
    } catch (err) {
      toastError(err instanceof Error ? err.message : 'Could not update goal.')
    }
  }

  const confirmDelete = async () => {
    if (!deleteGoal) return
    setDeleting(true)
    try {
      await api.del(`/goals/${deleteGoal.id}`)
      success('Goal deleted.')
      setDeleteGoal(null)
      await refetch()
    } catch (err) {
      toastError(err instanceof Error ? err.message : 'Could not delete goal.')
    } finally {
      setDeleting(false)
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Plan → Monthly"
        title="Monthly Goals"
        subtitle="Track monthly targets, completed and missed milestones, study hours, skills improved, assessments, projects, certifications, money and personal development."
        actions={
          <>
            <Button variant="secondary" icon={<Target size={15} />} onClick={() => navigate('/weekly')}>Weekly goals</Button>
            <Button variant="primary" icon={<Plus size={16} />} onClick={() => setGoalModal({ open: true, editing: null })}>Add monthly goal</Button>
          </>
        }
      />

      <Card className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3">
          <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-[var(--accent-soft)] text-[#b8c0ff]"><CalendarRange size={20} /></span>
          <div>
            <p className="text-lg font-bold tracking-tight">{formatMonth(monthStart)}</p>
            <p className="text-xs muted">{formatDate(monthStart)} – {formatDate(monthEnd)}</p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="secondary" size="icon" onClick={() => setMonth(shiftMonth(month, -1))} aria-label="Previous month"><ChevronLeft size={17} /></Button>
          <input className="input !w-auto" type="month" value={month} onChange={(event) => setMonth(event.target.value || todayISO().slice(0, 7))} aria-label="Choose month" />
          <Button variant="secondary" size="icon" onClick={() => setMonth(shiftMonth(month, 1))} aria-label="Next month"><ChevronRight size={17} /></Button>
          <Button variant="secondary" size="sm" onClick={() => setMonth(todayISO().slice(0, 7))}>This month</Button>
        </div>
      </Card>

      {loading && <LoadingState cards={4} rows={3} label="Loading monthly dashboard" />}
      {error && <ErrorState message={error} onRetry={refetch} />}

      {!loading && !error && data && monthly && (
        <>
          {!monthly.has_data && (
            <EmptyState
              icon={<CalendarRange size={22} />}
              title="No records for this month yet"
              description="Add a monthly goal, plan tasks or log study sessions. The monthly dashboard uses only real records."
              action={<Button variant="primary" icon={<Plus size={15} />} onClick={() => setGoalModal({ open: true, editing: null })}>Add monthly goal</Button>}
            />
          )}

          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <StatCard label="Monthly achievement rate" value={formatPercent(monthly.goal_stats.achievement_rate)} hint={`${monthly.goal_stats.achieved} achieved · ${monthly.goal_stats.missed} missed · ${monthly.goal_stats.total} monthly goals`} icon={<Target size={19} />} tone="teal" progress={monthly.goal_stats.achievement_rate ?? 0} />
            <StatCard label="Study hours" value={`${monthly.study_hours}h`} hint={`${monthly.task_stats.completed} tasks completed · ${monthly.task_stats.missed} missed`} icon={<TrendingUp size={19} />} tone="accent" />
            <StatCard label="Assessments" value={monthly.assessments.total} hint={`${monthly.assessments.passed} passed · average ${formatPercent(monthly.assessments.average_score, 1)}`} icon={<ClipboardCheck size={19} />} tone="violet" />
            <StatCard label="Projects delivered" value={monthly.projects_delivered.length} hint={`${monthly.certifications.length} certification achievement(s)`} icon={<FolderKanban size={19} />} tone="green" />
          </div>

          <div className="grid gap-5 xl:grid-cols-[1.35fr_0.65fr]">
            <div className="space-y-5">
              <section>
                <SectionHeading
                  title="Monthly goals"
                  subtitle="Achievement rate = achieved monthly milestones ÷ total monthly milestones × 100."
                  action={<Button size="sm" variant="primary" icon={<Plus size={14} />} onClick={() => setGoalModal({ open: true, editing: null })}>Add goal</Button>}
                />
                {monthly.goals.length === 0 ? (
                  <EmptyState icon={<Target size={22} />} title="No monthly goals overlap this month" description="Create monthly goals under a yearly goal to build the hierarchy." />
                ) : (
                  <div className="space-y-3">
                    {monthly.goals.map((goal) => (
                      <GoalCard key={goal.id} goal={goal} onEdit={(g) => setGoalModal({ open: true, editing: g })} onReschedule={setRescheduleGoal} onArchiveToggle={archiveToggle} onDelete={setDeleteGoal} />
                    ))}
                  </div>
                )}
              </section>

              <div className="grid gap-5 lg:grid-cols-2">
                <ChartFrame title="Study hours — last 6 months" subtitle="Actual study minutes from tasks and manual sessions.">
                  <BarSeriesChart data={monthly.comparison} xKey="month" xFormatter={formatMonth} series={[{ key: 'study_hours', name: 'Study hours', color: '#6d7cff' }]} height={240} />
                </ChartFrame>
                <ChartFrame title="Tasks vs goals — last 6 months" subtitle="Completed tasks and achieved monthly goals.">
                  <BarSeriesChart data={monthly.comparison} xKey="month" xFormatter={formatMonth} series={[{ key: 'tasks_completed', name: 'Tasks completed', color: '#22c7b8' }, { key: 'goals_achieved', name: 'Goals achieved', color: '#f5b84b' }]} height={240} />
                </ChartFrame>
              </div>

              <ChartFrame title="Financial performance — last 6 months" subtitle="Income, expenses and savings from your finance records.">
                <FinanceComposedChart data={monthly.comparison} height={280} currency={user?.currency} />
              </ChartFrame>

              <div className="grid gap-5 lg:grid-cols-2">
                <Card>
                  <SectionHeading title="Skills improved" subtitle="Skills with a revision or assessment this month." />
                  {monthly.skills_improved.length === 0 ? (
                    <p className="rounded-xl border border-dashed border-[var(--border-strong)] p-4 text-xs muted">No skill revisions or assessments this month.</p>
                  ) : (
                    <div className="space-y-3">
                      {monthly.skills_improved.map((skill) => (
                        <div key={skill.id} className="rounded-xl border border-[var(--border)] bg-black/20 p-3">
                          <div className="flex items-center justify-between gap-2">
                            <p className="text-[12.5px] font-semibold">{skill.name}</p>
                            <span className="text-[11px] muted">{skill.revisions} revision(s){skill.assessment_average !== null ? ` · avg ${skill.assessment_average}%` : ''}</span>
                          </div>
                          <div className="mt-2 grid gap-2 text-[11px]">
                            <div><div className="mb-1 flex justify-between"><span className="muted">Theory</span><span>{skill.theory_mastery}%</span></div><ProgressBar value={skill.theory_mastery} /></div>
                            <div><div className="mb-1 flex justify-between"><span className="muted">Practical</span><span>{skill.practical_mastery}%</span></div><ProgressBar value={skill.practical_mastery} tone="green" /></div>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </Card>

                <Card>
                  <SectionHeading title="Assessments completed" subtitle="Theory tests, labs, exercises and project assessments." />
                  {monthly.assessments.items.length === 0 ? (
                    <p className="rounded-xl border border-dashed border-[var(--border-strong)] p-4 text-xs muted">No assessments this month.</p>
                  ) : (
                    <div className="space-y-2.5">
                      {monthly.assessments.items.map((item) => (
                        <div key={item.id} className="flex items-start justify-between gap-3 rounded-xl border border-[var(--border)] bg-black/20 p-3">
                          <div className="min-w-0">
                            <p className="truncate text-[12.5px] font-semibold">{item.title}</p>
                            <p className="mt-0.5 text-[11px] muted">{item.assessment_type} · {item.skill_name || 'No skill'} · {formatDate(item.assessment_date, { day: 'numeric', month: 'short' })}</p>
                          </div>
                          <Badge tone={item.passed ? 'green' : 'rose'}>{formatPercent(item.percentage)}</Badge>
                        </div>
                      ))}
                    </div>
                  )}
                </Card>
              </div>
            </div>

            <div className="space-y-5">
              <Card>
                <SectionHeading title="Financial performance" subtitle={`Income, spending and savings for ${formatMonth(monthStart)}.`} action={<Button size="sm" variant="ghost" onClick={() => navigate('/finance')}>Finance <Wallet size={13} /></Button>} />
                {monthly.finance.transaction_count ? (
                  <div className="space-y-2.5 text-sm">
                    <div className="flex justify-between"><span className="muted">Income</span><span className="font-semibold text-emerald-300">{formatCurrency(monthly.finance.income, user?.currency)}</span></div>
                    <div className="flex justify-between"><span className="muted">Expenses</span><span className="font-semibold text-rose-300">{formatCurrency(monthly.finance.expenses, user?.currency)}</span></div>
                    <div className="divider !my-2" />
                    <div className="flex justify-between"><span className="font-semibold">Net savings</span><span className="font-bold">{formatCurrency(monthly.finance.savings, user?.currency)}</span></div>
                    <div className="flex justify-between text-xs muted"><span>Savings rate</span><span>{formatPercent(monthly.finance.savings_rate, 1)}</span></div>
                  </div>
                ) : (
                  <p className="rounded-xl border border-dashed border-[var(--border-strong)] p-4 text-xs muted">No finance records this month.</p>
                )}
              </Card>

              <Card>
                <SectionHeading title="Projects delivered" subtitle="Projects with 100% of milestones or tasks done this month." />
                {monthly.projects_delivered.length === 0 ? (
                  <p className="rounded-xl border border-dashed border-[var(--border-strong)] p-4 text-xs muted">No projects delivered this month.</p>
                ) : (
                  <div className="space-y-2">
                    {monthly.projects_delivered.map((project) => (
                      <div key={project.id} className="flex items-center justify-between gap-2 rounded-xl border border-[var(--border)] bg-black/20 p-3 text-xs">
                        <span className="truncate font-semibold">{project.name}</span>
                        <Badge tone="green">{formatPercent(project.completion_percentage)}</Badge>
                      </div>
                    ))}
                  </div>
                )}
              </Card>

              <Card>
                <SectionHeading title="Certifications" subtitle="Achievements in the Certifications category." />
                {monthly.certifications.length === 0 ? (
                  <p className="rounded-xl border border-dashed border-[var(--border-strong)] p-4 text-xs muted">No certification achievements this month.</p>
                ) : (
                  <div className="space-y-2">
                    {monthly.certifications.map((cert) => (
                      <div key={cert.id} className="flex items-start gap-2.5 rounded-xl border border-[var(--border)] bg-black/20 p-3">
                        <Award size={15} className="mt-0.5 shrink-0 text-amber-300" />
                        <div><p className="text-[12.5px] font-semibold">{cert.title}</p><p className="mt-0.5 text-[11px] muted">{formatDate(cert.achieved_on)}{cert.evidence ? ` · ${cert.evidence}` : ''}</p></div>
                      </div>
                    ))}
                  </div>
                )}
              </Card>

              <Card>
                <SectionHeading title="Personal development" subtitle="Habits, books and personal milestones this month." action={<Button size="sm" variant="ghost" onClick={() => navigate('/personal')}>Open <BookOpen size={13} /></Button>} />
                <div className="grid grid-cols-2 gap-2.5 text-xs">
                  <div className="rounded-xl border border-[var(--border)] bg-black/20 p-3"><p className="text-[10.5px] uppercase tracking-wider text-[var(--faint)]">Habit completion</p><p className="mt-1 text-lg font-bold">{formatPercent(monthly.personal_development.habit_completion_rate)}</p><p className="mt-0.5 text-[10.5px] muted">{monthly.personal_development.habit_logs} logs</p></div>
                  <div className="rounded-xl border border-[var(--border)] bg-black/20 p-3"><p className="text-[10.5px] uppercase tracking-wider text-[var(--faint)]">Books completed</p><p className="mt-1 text-lg font-bold">{monthly.personal_development.books_completed}</p><p className="mt-0.5 text-[10.5px] muted">{monthly.personal_development.habits_total} active habits</p></div>
                  <div className="col-span-2 rounded-xl border border-[var(--border)] bg-black/20 p-3"><p className="text-[10.5px] uppercase tracking-wider text-[var(--faint)]">Personal milestones achieved</p><p className="mt-1 text-lg font-bold">{monthly.personal_development.personal_milestones_achieved}</p></div>
                </div>
              </Card>

              <Card>
                <SectionHeading title="Monthly goal snapshot" />
                <div className="space-y-2 text-xs">
                  <div className="flex items-center justify-between rounded-lg border border-[var(--border)] bg-black/20 px-3 py-2"><span className="muted">Completed milestones</span><span className="font-semibold text-emerald-300">{monthly.goal_stats.achieved}</span></div>
                  <div className="flex items-center justify-between rounded-lg border border-[var(--border)] bg-black/20 px-3 py-2"><span className="muted">Missed milestones</span><span className="font-semibold text-rose-300">{monthly.goal_stats.missed}</span></div>
                  <div className="flex items-center justify-between rounded-lg border border-[var(--border)] bg-black/20 px-3 py-2"><span className="muted">Tasks completed</span><span className="font-semibold">{monthly.task_stats.completed}</span></div>
                </div>
              </Card>
            </div>
          </div>

          <ReviewForm
            reviewType="monthly"
            periodStart={monthly.month_start}
            periodEnd={monthly.month_end}
            existing={monthly.review}
            onSaved={refetch}
            title={monthly.review ? 'Edit monthly review' : 'Monthly review'}
          />
        </>
      )}

      {data && (
        <>
          <GoalFormModal
            open={goalModal.open}
            editing={goalModal.editing}
            level="monthly"
            tracks={data.tracks}
            parentGoals={data.parentGoals}
            initialStart={monthStart}
            initialDeadline={monthEnd}
            onClose={() => setGoalModal({ open: false, editing: null })}
            onSaved={refetch}
          />
          <GoalRescheduleModal goal={rescheduleGoal} onClose={() => setRescheduleGoal(null)} onSaved={refetch} />
        </>
      )}

      <ConfirmDialog
        open={Boolean(deleteGoal)}
        title="Delete monthly goal?"
        message={`This will permanently remove “${deleteGoal?.title}”. Weekly goals and daily tasks stay, but their parent link is cleared.`}
        onConfirm={confirmDelete}
        onCancel={() => setDeleteGoal(null)}
        loading={deleting}
      />
    </div>
  )
}
