import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Award, ChevronLeft, ChevronRight, FolderKanban, Plus, Target, TrendingUp, Trophy } from 'lucide-react'

import { api } from '../lib/api'
import { useAuth } from '../lib/auth'
import { useToast } from '../lib/toast'
import { formatCurrency, formatDate, formatMonth, formatPercent } from '../lib/format'
import { useFetch } from '../lib/hooks'
import type { AnnualData, Goal, Track } from '../lib/types'
import { BarSeriesChart, ChartFrame, FinanceComposedChart } from '../components/Charts'
import { GoalCard, GoalFormModal, GoalRescheduleModal } from '../components/GoalManager'
import { Button, Card, ConfirmDialog, EmptyState, ErrorState, LoadingState, PageHeader, SectionHeading, StatCard } from '../components/ui'

interface AnnualBundle {
  annual: AnnualData
  tracks: Track[]
}

export function AnnualGoals() {
  const { user } = useAuth()
  const navigate = useNavigate()
  const { success, error: toastError } = useToast()
  const currency = user?.currency
  const [year, setYear] = useState(new Date().getFullYear())
  const [goalModal, setGoalModal] = useState<{ open: boolean; editing: Goal | null }>({ open: false, editing: null })
  const [rescheduleGoal, setRescheduleGoal] = useState<Goal | null>(null)
  const [deleteGoal, setDeleteGoal] = useState<Goal | null>(null)
  const [deleting, setDeleting] = useState(false)

  const { data, loading, error, refetch } = useFetch<AnnualBundle>(async () => {
    const [annual, tracks] = await Promise.all([api.get<AnnualData>(`/annual?year=${year}`), api.get<Track[]>('/tracks')])
    return { annual, tracks }
  }, [year])

  const annual = data?.annual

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
        eyebrow="Plan → Annual"
        title="Annual Goals"
        subtitle="Your highest-level goals live here. Monthly goals must belong to a yearly goal, so the whole plan stays connected."
        actions={
          <>
            <Button variant="secondary" icon={<Target size={15} />} onClick={() => navigate('/monthly')}>Monthly goals</Button>
            <Button variant="primary" icon={<Plus size={16} />} onClick={() => setGoalModal({ open: true, editing: null })}>Add yearly goal</Button>
          </>
        }
      />

      <Card className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3">
          <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-amber-400/10 text-amber-300"><Trophy size={20} /></span>
          <div>
            <p className="text-lg font-bold tracking-tight">{year}</p>
            <p className="text-xs muted">{formatDate(`${year}-01-01`, { day: 'numeric', month: 'short' })} – {formatDate(`${year}-12-31`, { day: 'numeric', month: 'short' })}</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="secondary" size="icon" onClick={() => setYear((value) => value - 1)} aria-label="Previous year"><ChevronLeft size={17} /></Button>
          <span className="min-w-20 text-center text-sm font-bold">{year}</span>
          <Button variant="secondary" size="icon" onClick={() => setYear((value) => value + 1)} aria-label="Next year"><ChevronRight size={17} /></Button>
          <Button variant="secondary" size="sm" onClick={() => setYear(new Date().getFullYear())}>This year</Button>
        </div>
      </Card>

      {loading && <LoadingState cards={4} rows={3} label="Loading annual dashboard" />}
      {error && <ErrorState message={error} onRetry={refetch} />}

      {!loading && !error && data && annual && (
        <>
          {!annual.has_data && (
            <EmptyState
              icon={<Trophy size={22} />}
              title={`No records for ${year} yet`}
              description="Create a yearly goal and add monthly, weekly and daily work beneath it. This page fills from those records."
              action={<Button variant="primary" icon={<Plus size={15} />} onClick={() => setGoalModal({ open: true, editing: null })}>Add yearly goal</Button>}
            />
          )}

          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <StatCard label="Yearly achievement rate" value={formatPercent(annual.goal_stats.achievement_rate)} hint={`${annual.goal_stats.achieved} achieved · ${annual.goal_stats.missed} missed · ${annual.goal_stats.total} yearly goals`} icon={<Target size={19} />} tone="teal" progress={annual.goal_stats.achievement_rate ?? 0} />
            <StatCard label="Study hours in year" value={`${annual.study_hours}h`} hint={`${annual.tasks_completed} daily tasks completed`} icon={<TrendingUp size={19} />} tone="accent" />
            <StatCard label="Assessments passed" value={annual.assessments_passed} hint={`${annual.projects_delivered} projects delivered · ${annual.achievements_count} achievements`} icon={<FolderKanban size={19} />} tone="violet" />
            <StatCard label="Net savings in year" value={formatCurrency(annual.finance.savings, currency)} hint={`Income ${formatCurrency(annual.finance.income, currency)} · Expenses ${formatCurrency(annual.finance.expenses, currency)}`} icon={<Award size={19} />} tone={annual.finance.savings >= 0 ? 'green' : 'rose'} />
          </div>

          <section>
            <SectionHeading
              title="Yearly goals"
              subtitle="These goals can own monthly goals. Progress comes from actual results ÷ measurable target."
              action={<Button size="sm" variant="primary" icon={<Plus size={14} />} onClick={() => setGoalModal({ open: true, editing: null })}>Add yearly goal</Button>}
            />
            {annual.goals.length === 0 ? (
              <EmptyState icon={<Trophy size={22} />} title="No yearly goals overlap this year" description="Create one or two big, measurable outcomes for the year." />
            ) : (
              <div className="space-y-3">
                {annual.goals.map((goal) => (
                  <GoalCard key={goal.id} goal={goal} onEdit={(g) => setGoalModal({ open: true, editing: g })} onReschedule={setRescheduleGoal} onArchiveToggle={archiveToggle} onDelete={setDeleteGoal} />
                ))}
              </div>
            )}
          </section>

          <div className="grid gap-5 lg:grid-cols-2">
            <ChartFrame title="Study hours by month" subtitle={`Actual study time in ${year}.`}>
              <BarSeriesChart data={annual.monthly} xKey="month" xFormatter={formatMonth} series={[{ key: 'study_hours', name: 'Study hours', color: '#6d7cff' }]} height={260} />
            </ChartFrame>
            <ChartFrame title="Tasks and goals by month" subtitle="Completed daily tasks and achieved monthly goals.">
              <BarSeriesChart data={annual.monthly} xKey="month" xFormatter={formatMonth} series={[{ key: 'tasks_completed', name: 'Tasks', color: '#22c7b8' }, { key: 'goals_achieved', name: 'Goals', color: '#f5b84b' }]} height={260} />
            </ChartFrame>
          </div>

          <ChartFrame title="Income, expenses and savings by month" subtitle={`Finance records in ${year}.`}>
            <FinanceComposedChart data={annual.monthly} height={300} currency={currency} />
          </ChartFrame>

          <Card padded={false}>
            <div className="p-5 pb-0">
              <SectionHeading title="Monthly breakdown" subtitle="All important numbers for the year in one table." />
            </div>
            <div className="table-wrap !rounded-t-none !border-x-0 !border-b-0">
              <table className="table">
                <thead>
                  <tr>
                    <th>Month</th>
                    <th>Study hours</th>
                    <th>Tasks done</th>
                    <th>Goals achieved</th>
                    <th>Income</th>
                    <th>Expenses</th>
                    <th>Savings</th>
                  </tr>
                </thead>
                <tbody>
                  {annual.monthly.map((row) => (
                    <tr key={row.month}>
                      <td className="font-medium text-soft">{formatMonth(row.month)}</td>
                      <td>{row.study_hours}h</td>
                      <td>{row.tasks_completed}</td>
                      <td>{row.goals_achieved}</td>
                      <td className="text-emerald-300">{formatCurrency(row.income, currency)}</td>
                      <td className="text-rose-300">{formatCurrency(row.expenses, currency)}</td>
                      <td className={row.savings >= 0 ? 'font-semibold text-soft' : 'font-semibold text-rose-300'}>{formatCurrency(row.savings, currency)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        </>
      )}

      {data && (
        <>
          <GoalFormModal
            open={goalModal.open}
            editing={goalModal.editing}
            level="yearly"
            tracks={data.tracks}
            parentGoals={[]}
            initialStart={`${year}-01-01`}
            initialDeadline={`${year}-12-31`}
            onClose={() => setGoalModal({ open: false, editing: null })}
            onSaved={refetch}
          />
          <GoalRescheduleModal goal={rescheduleGoal} onClose={() => setRescheduleGoal(null)} onSaved={refetch} />
        </>
      )}

      <ConfirmDialog
        open={Boolean(deleteGoal)}
        title="Delete yearly goal?"
        message={`This will permanently remove “${deleteGoal?.title}”. Monthly goals stay, but their parent link is cleared.`}
        onConfirm={confirmDelete}
        onCancel={() => setDeleteGoal(null)}
        loading={deleting}
      />
    </div>
  )
}
