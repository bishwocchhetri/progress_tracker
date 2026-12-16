import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  AlertTriangle,
  Award,
  CalendarRange,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  ClipboardCheck,
  Plus,
  Target,
  TrendingUp,
} from 'lucide-react'

import { api } from '../lib/api'
import { useToast } from '../lib/toast'
import { addDaysISO, formatDate, formatMinutes, formatPercent, formatShortDate, statusLabel, statusTone, todayISO, weekStartISO } from '../lib/format'
import { useFetch } from '../lib/hooks'
import type { Goal, Skill, Track, WeeklyData } from '../lib/types'
import { BarSeriesChart, ChartFrame } from '../components/Charts'
import { GoalCard, GoalFormModal, GoalRescheduleModal } from '../components/GoalManager'
import { ReviewForm } from '../components/ReviewForm'
import { Badge, Button, Card, ConfirmDialog, EmptyState, ErrorState, LoadingState, PageHeader, ProgressBar, SectionHeading, StatCard } from '../components/ui'

interface WeeklyBundle {
  weekly: WeeklyData
  parentGoals: Goal[]
  tracks: Track[]
  skills: Skill[]
}

export function WeeklyGoals() {
  const navigate = useNavigate()
  const { success, error: toastError } = useToast()
  const [weekStart, setWeekStart] = useState(weekStartISO(todayISO()))
  const [goalModal, setGoalModal] = useState<{ open: boolean; editing: Goal | null }>({ open: false, editing: null })
  const [rescheduleGoal, setRescheduleGoal] = useState<Goal | null>(null)
  const [deleteGoal, setDeleteGoal] = useState<Goal | null>(null)
  const [deleting, setDeleting] = useState(false)

  const { data, loading, error, refetch } = useFetch<WeeklyBundle>(async () => {
    const [weekly, parentGoals, tracks, skills] = await Promise.all([
      api.get<WeeklyData>(`/weekly?week_start=${weekStart}`),
      api.get<Goal[]>('/goals?level=monthly'),
      api.get<Track[]>('/tracks'),
      api.get<Skill[]>('/skills'),
    ])
    return { weekly, parentGoals, tracks, skills }
  }, [weekStart])

  const weekly = data?.weekly
  const weekEnd = addDaysISO(weekStart, 6)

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
        eyebrow="Plan → Weekly"
        title="Weekly Goals"
        subtitle="Set measurable weekly targets, compare planned work with completed work, review failures, and choose next week's priorities."
        actions={
          <>
            <Button variant="secondary" icon={<ClipboardCheck size={15} />} onClick={() => navigate('/planner')}>Open planner</Button>
            <Button variant="primary" icon={<Plus size={16} />} onClick={() => setGoalModal({ open: true, editing: null })}>Add weekly goal</Button>
          </>
        }
      />

      <Card className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3">
          <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-[var(--teal-soft)] text-[#7fe6dc]"><CalendarRange size={20} /></span>
          <div>
            <p className="text-lg font-bold tracking-tight">{formatDate(weekStart, { day: 'numeric', month: 'short' })} – {formatDate(weekEnd, { day: 'numeric', month: 'short', year: 'numeric' })}</p>
            <p className="text-xs muted">{weekStart === weekStartISO(todayISO()) ? 'Current week' : 'Selected week'}</p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="secondary" size="icon" onClick={() => setWeekStart(addDaysISO(weekStart, -7))} aria-label="Previous week"><ChevronLeft size={17} /></Button>
          <input className="input !w-auto" type="date" value={weekStart} onChange={(event) => setWeekStart(weekStartISO(event.target.value || todayISO()))} aria-label="Choose week" />
          <Button variant="secondary" size="icon" onClick={() => setWeekStart(addDaysISO(weekStart, 7))} aria-label="Next week"><ChevronRight size={17} /></Button>
          <Button variant="secondary" size="sm" onClick={() => setWeekStart(weekStartISO(todayISO()))}>This week</Button>
        </div>
      </Card>

      {loading && <LoadingState cards={4} rows={3} label="Loading weekly dashboard" />}
      {error && <ErrorState message={error} onRetry={refetch} />}

      {!loading && !error && data && weekly && (
        <>
          {!weekly.has_data && (
            <EmptyState
              icon={<CalendarRange size={22} />}
              title="No records for this week yet"
              description="Add a weekly goal and plan daily tasks. The weekly dashboard will fill from those real records."
              action={<Button variant="primary" icon={<Plus size={15} />} onClick={() => setGoalModal({ open: true, editing: null })}>Add weekly goal</Button>}
            />
          )}

          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <StatCard label="Weekly achievement rate" value={formatPercent(weekly.goal_stats.achievement_rate)} hint={`${weekly.goal_stats.achieved} achieved · ${weekly.goal_stats.missed} missed · ${weekly.goal_stats.total} targets`} icon={<Target size={19} />} tone="teal" progress={weekly.goal_stats.achievement_rate ?? 0} />
            <StatCard label="Study hours" value={`${weekly.study_hours}h`} hint={`${weekly.task_stats.completed} tasks complete · ${weekly.task_stats.partial} partial`} icon={<TrendingUp size={19} />} tone="accent" />
            <StatCard label="Task completion rate" value={formatPercent(weekly.task_stats.completion_rate)} hint={`${formatMinutes(weekly.task_stats.actual_minutes)} actual of ${formatMinutes(weekly.task_stats.planned_minutes)} planned`} icon={<CheckCircle2 size={19} />} tone="green" progress={weekly.task_stats.completion_rate ?? 0} />
            <StatCard label="Practical exercises" value={weekly.practical_exercises.length} hint={`${weekly.achievements.length} achievements this week`} icon={<ClipboardCheck size={19} />} tone="violet" />
          </div>

          <div className="grid gap-5 xl:grid-cols-[1.35fr_0.65fr]">
            <div className="space-y-5">
              <section>
                <SectionHeading
                  title="This week's targets"
                  subtitle="Achievement rate = achieved weekly targets ÷ total weekly targets × 100."
                  action={<Button size="sm" variant="primary" icon={<Plus size={14} />} onClick={() => setGoalModal({ open: true, editing: null })}>Add goal</Button>}
                />
                {weekly.goals.length === 0 ? (
                  <EmptyState icon={<Target size={22} />} title="No weekly goals overlap this week" description="Create a weekly target with a measurable unit, such as tasks, labs or sessions." />
                ) : (
                  <div className="space-y-3">
                    {weekly.goals.map((goal) => (
                      <GoalCard key={goal.id} goal={goal} onEdit={(g) => setGoalModal({ open: true, editing: g })} onReschedule={setRescheduleGoal} onArchiveToggle={archiveToggle} onDelete={setDeleteGoal} />
                    ))}
                  </div>
                )}
              </section>

              <div className="grid gap-5 lg:grid-cols-2">
                <ChartFrame title="Backend vs cybersecurity" subtitle="Planned minutes against actual study minutes for each track.">
                  {weekly.track_comparison.some((t) => t.planned_minutes || t.actual_minutes) ? (
                    <BarSeriesChart
                      data={weekly.track_comparison}
                      xKey="name"
                      xFormatter={(value) => value.split(' ')[0]}
                      series={[
                        { key: 'planned_minutes', name: 'Planned', color: '#6d7cff' },
                        { key: 'actual_minutes', name: 'Actual', color: '#22c7b8' },
                      ]}
                      height={240}
                    />
                  ) : (
                    <EmptyState title="No task or session data this week" description="Plan tasks with a track to compare both tracks." />
                  )}
                </ChartFrame>

                <ChartFrame title="Study hours by skill" subtitle="Actual minutes from tasks and manual sessions this week.">
                  {weekly.hours_by_skill.length ? (
                    <BarSeriesChart
                      data={weekly.hours_by_skill.slice(0, 8)}
                      xKey="name"
                      series={[{ key: 'minutes', name: 'Minutes', color: '#22c7b8' }]}
                      horizontal
                      height={Math.max(200, weekly.hours_by_skill.slice(0, 8).length * 38)}
                    />
                  ) : (
                    <EmptyState title="No skill time logged" description="Assign a skill when you plan or log study." />
                  )}
                </ChartFrame>
              </div>

              <Card>
                <SectionHeading title="Weekly progress by track" subtitle="Planned vs completed tasks and actual minutes." />
                {weekly.track_comparison.length ? (
                  <div className="space-y-4">
                    {weekly.track_comparison.map((track) => (
                      <div key={track.track_id}>
                        <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                          <span className="flex items-center gap-2 font-semibold"><span className="h-2 w-2 rounded-full" style={{ background: track.color }} />{track.name}</span>
                          <span className="muted">{track.tasks_completed}/{track.tasks_total} tasks · {formatMinutes(track.actual_minutes)} of {formatMinutes(track.planned_minutes)} planned</span>
                        </div>
                        <ProgressBar value={track.planned_minutes ? (track.actual_minutes / track.planned_minutes) * 100 : 0} />
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-xs muted">No active tracks.</p>
                )}
              </Card>

              <div className="grid gap-5 lg:grid-cols-2">
                <Card>
                  <SectionHeading title="Practical exercises" subtitle="Assessments recorded this week." />
                  {weekly.practical_exercises.length === 0 ? (
                    <p className="rounded-xl border border-dashed border-[var(--border-strong)] p-4 text-xs muted">No assessments logged this week.</p>
                  ) : (
                    <div className="space-y-2.5">
                      {weekly.practical_exercises.map((item) => (
                        <div key={item.id} className="flex items-start justify-between gap-3 rounded-xl border border-[var(--border)] bg-black/20 p-3">
                          <div className="min-w-0">
                            <p className="truncate text-[12.5px] font-semibold">{item.title}</p>
                            <p className="mt-0.5 text-[11px] muted">{item.assessment_type} · {item.skill_name || 'No skill'} · {formatShortDate(item.assessment_date)}</p>
                          </div>
                          <Badge tone={item.passed ? 'green' : 'rose'}>{item.score}/{item.max_marks} · {formatPercent(item.percentage)}</Badge>
                        </div>
                      ))}
                    </div>
                  )}
                </Card>
                <Card>
                  <SectionHeading title="Weekly achievements" subtitle="Verified or manual achievements dated this week." />
                  {weekly.achievements.length === 0 ? (
                    <p className="rounded-xl border border-dashed border-[var(--border-strong)] p-4 text-xs muted">No achievements recorded this week.</p>
                  ) : (
                    <div className="space-y-2.5">
                      {weekly.achievements.map((item) => (
                        <div key={item.id} className="flex items-start gap-3 rounded-xl border border-[var(--border)] bg-black/20 p-3">
                          <Award size={16} className="mt-0.5 shrink-0 text-amber-300" />
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-[12.5px] font-semibold">{item.title}</p>
                            <p className="mt-0.5 text-[11px] muted">{item.category} · {formatShortDate(item.achieved_on)}</p>
                          </div>
                          {item.verified && <Badge tone="green">+{item.xp} XP</Badge>}
                        </div>
                      ))}
                    </div>
                  )}
                </Card>
              </div>
            </div>

            <div className="space-y-5">
              <Card className="border-rose-400/20">
                <SectionHeading
                  title="Missed targets this week"
                  subtitle="Never hidden. Add a corrective action in Missed Targets."
                  action={<Button size="sm" variant="ghost" onClick={() => navigate('/missed-targets')}>Open <AlertTriangle size={13} /></Button>}
                />
                {weekly.missed_targets.length === 0 ? (
                  <p className="rounded-xl border border-dashed border-[var(--border-strong)] p-4 text-xs muted">No missed targets dated this week.</p>
                ) : (
                  <div className="space-y-2.5">
                    {weekly.missed_targets.map((item) => (
                      <button key={item.id} onClick={() => navigate('/missed-targets')} className="block w-full rounded-xl border border-rose-400/15 bg-rose-400/[0.05] p-3 text-left transition hover:border-rose-400/30">
                        <div className="flex items-start justify-between gap-2">
                          <p className="text-[12.5px] font-semibold">{item.title}</p>
                          <Badge tone={statusTone(item.final_outcome)}>{statusLabel(item.final_outcome)}</Badge>
                        </div>
                        <p className="mt-1 text-[11px] muted">Target: {item.original_target} · Planned {formatShortDate(item.planned_completion_date)}</p>
                        {item.reason && <p className="mt-1 text-[11px] text-rose-200/75">Reason: {item.reason}</p>}
                      </button>
                    ))}
                  </div>
                )}
              </Card>

              <Card>
                <SectionHeading title="Next week's priorities" subtitle="Pulled from your saved review." />
                {weekly.next_week_priorities ? (
                  <p className="whitespace-pre-line rounded-xl border border-[var(--border)] bg-black/20 p-3.5 text-xs leading-relaxed text-soft">{weekly.next_week_priorities}</p>
                ) : (
                  <p className="rounded-xl border border-dashed border-[var(--border-strong)] p-4 text-xs muted">Write next week's priorities in the weekly review form below.</p>
                )}
                {weekly.next_week_goals.length > 0 && (
                  <div className="mt-3 space-y-2">
                    {weekly.next_week_goals.map((goal) => (
                      <div key={goal.id} className="flex items-center justify-between gap-2 rounded-lg border border-[var(--border)] bg-black/20 px-3 py-2 text-xs">
                        <span className="truncate font-medium">{goal.title}</span>
                        <span className="shrink-0 muted">{formatPercent(goal.completion_percentage)}</span>
                      </div>
                    ))}
                  </div>
                )}
              </Card>

              <Card>
                <SectionHeading title="Weekly task snapshot" />
                <div className="grid grid-cols-2 gap-2.5 text-xs">
                  {[
                    ['Planned tasks', weekly.task_stats.total],
                    ['Completed', weekly.task_stats.completed],
                    ['Partial', weekly.task_stats.partial],
                    ['Missed', weekly.task_stats.missed],
                  ].map(([label, value]) => (
                    <div key={String(label)} className="rounded-xl border border-[var(--border)] bg-black/20 p-3">
                      <p className="text-[10.5px] uppercase tracking-wider text-[var(--faint)]">{label}</p>
                      <p className="mt-1 text-lg font-bold">{value}</p>
                    </div>
                  ))}
                </div>
              </Card>
            </div>
          </div>

          <ReviewForm
            reviewType="weekly"
            periodStart={weekly.week_start}
            periodEnd={weekly.week_end}
            existing={weekly.review}
            onSaved={refetch}
            title={weekly.review ? 'Edit weekly review' : 'Weekly review'}
          />
        </>
      )}

      {data && (
        <>
          <GoalFormModal
            open={goalModal.open}
            editing={goalModal.editing}
            level="weekly"
            tracks={data.tracks}
            parentGoals={data.parentGoals}
            initialStart={weekStart}
            initialDeadline={weekEnd}
            onClose={() => setGoalModal({ open: false, editing: null })}
            onSaved={refetch}
          />
          <GoalRescheduleModal goal={rescheduleGoal} onClose={() => setRescheduleGoal(null)} onSaved={refetch} />
        </>
      )}

      <ConfirmDialog
        open={Boolean(deleteGoal)}
        title="Delete weekly goal?"
        message={`This will permanently remove “${deleteGoal?.title}”. Linked daily tasks stay, but they will no longer have this goal.`}
        onConfirm={confirmDelete}
        onCancel={() => setDeleteGoal(null)}
        loading={deleting}
      />
    </div>
  )
}
