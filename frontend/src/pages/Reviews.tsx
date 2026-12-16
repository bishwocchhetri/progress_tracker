import { useState } from 'react'
import { CalendarRange, Edit3, NotebookPen, Star, Trash2 } from 'lucide-react'

import { api } from '../lib/api'
import { useToast } from '../lib/toast'
import { addDaysISO, formatDate, formatMonth, formatPercent, monthEndISO, monthStartISO, todayISO, weekStartISO } from '../lib/format'
import { useFetch } from '../lib/hooks'
import type { MonthlyData, Review, WeeklyData } from '../lib/types'
import { ReviewForm } from '../components/ReviewForm'
import { Badge, Button, Card, ConfirmDialog, EmptyState, ErrorState, LoadingState, PageHeader, SectionHeading, StatCard, Tabs } from '../components/ui'

interface ReviewBundle {
  reviews: Review[]
  existing: Review | null
  context: {
    study_hours: number
    achievement_rate: number | null
    tasks_completed: number
    tasks_total: number
    missed_targets: number
    assessments: number
  }
}

export function Reviews() {
  const { success, error: toastError } = useToast()
  const [tab, setTab] = useState<'weekly' | 'monthly'>('weekly')
  const [weekStart, setWeekStart] = useState(weekStartISO(todayISO()))
  const [month, setMonth] = useState(todayISO().slice(0, 7))
  const [deleteTarget, setDeleteTarget] = useState<Review | null>(null)
  const [deleting, setDeleting] = useState(false)

  const periodStart = tab === 'weekly' ? weekStart : monthStartISO(`${month}-01`)
  const periodEnd = tab === 'weekly' ? addDaysISO(weekStart, 6) : monthEndISO(`${month}-01`)

  const { data, loading, error, refetch } = useFetch<ReviewBundle>(async () => {
    const reviews = await api.get<Review[]>(`/reviews?review_type=${tab}`)
    if (tab === 'weekly') {
      const weekly = await api.get<WeeklyData>(`/weekly?week_start=${periodStart}`)
      return {
        reviews,
        existing: weekly.review,
        context: {
          study_hours: weekly.study_hours,
          achievement_rate: weekly.goal_stats.achievement_rate,
          tasks_completed: weekly.task_stats.completed,
          tasks_total: weekly.task_stats.total,
          missed_targets: weekly.missed_targets.length,
          assessments: weekly.practical_exercises.length,
        },
      }
    }
    const monthly = await api.get<MonthlyData>(`/monthly?month=${month}`)
    return {
      reviews,
      existing: monthly.review,
      context: {
        study_hours: monthly.study_hours,
        achievement_rate: monthly.goal_stats.achievement_rate,
        tasks_completed: monthly.task_stats.completed,
        tasks_total: monthly.task_stats.total,
        missed_targets: monthly.goal_stats.missed,
        assessments: monthly.assessments.total,
      },
    }
  }, [tab, periodStart, periodEnd, month])

  const confirmDelete = async () => {
    if (!deleteTarget) return
    setDeleting(true)
    try {
      await api.del(`/reviews/${deleteTarget.id}`)
      success('Review deleted.')
      setDeleteTarget(null)
      await refetch()
    } catch (err) {
      toastError(err instanceof Error ? err.message : 'Could not delete review.')
    } finally {
      setDeleting(false)
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Reflect → Adjust"
        title="Reviews"
        subtitle="Write weekly and monthly reviews. See the real numbers for the period, record wins and misses honestly, and choose corrective actions for the next period."
      />

      <div className="flex flex-wrap items-center justify-between gap-3">
        <Tabs<'weekly' | 'monthly'>
          active={tab}
          onChange={(next) => { setTab(next); setDeleteTarget(null) }}
          tabs={[{ key: 'weekly', label: 'Weekly review' }, { key: 'monthly', label: 'Monthly review' }]}
        />
        <div className="flex flex-wrap items-center gap-2">
          {tab === 'weekly' ? (
            <>
              <span className="text-xs muted">Week starting</span>
              <input className="input !min-h-9 !w-auto" type="date" value={weekStart} onChange={(event) => setWeekStart(weekStartISO(event.target.value || todayISO()))} aria-label="Week starting" />
              <Button size="sm" variant="secondary" onClick={() => setWeekStart(weekStartISO(todayISO()))}>This week</Button>
            </>
          ) : (
            <>
              <span className="text-xs muted">Month</span>
              <input className="input !min-h-9 !w-auto" type="month" value={month} onChange={(event) => setMonth(event.target.value || todayISO().slice(0, 7))} aria-label="Review month" />
              <Button size="sm" variant="secondary" onClick={() => setMonth(todayISO().slice(0, 7))}>This month</Button>
            </>
          )}
        </div>
      </div>

      {loading && <LoadingState cards={4} rows={3} label="Loading reviews" />}
      {error && <ErrorState message={error} onRetry={refetch} />}

      {!loading && !error && data && (
        <>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <StatCard label="Study hours in period" value={`${data.context.study_hours}h`} hint={tab === 'weekly' ? `${formatDate(periodStart, { day: 'numeric', month: 'short' })} – ${formatDate(periodEnd, { day: 'numeric', month: 'short' })}` : formatMonth(periodStart)} icon={<CalendarRange size={19} />} tone="accent" />
            <StatCard label="Goal achievement rate" value={formatPercent(data.context.achievement_rate)} hint="Measured from goals in this period" icon={<Star size={19} />} tone="teal" progress={data.context.achievement_rate ?? 0} />
            <StatCard label="Tasks completed" value={`${data.context.tasks_completed}/${data.context.tasks_total}`} hint={`${data.context.assessments} practical exercise(s) recorded`} icon={<NotebookPen size={19} />} tone="green" />
            <StatCard label="Missed targets" value={data.context.missed_targets} hint="Record reasons and corrective actions honestly" icon={<Trash2 size={19} />} tone={data.context.missed_targets ? 'rose' : 'neutral'} />
          </div>

          <ReviewForm
            reviewType={tab}
            periodStart={periodStart}
            periodEnd={periodEnd}
            existing={data.existing}
            onSaved={refetch}
            title={data.existing ? `Edit ${tab} review` : `Write ${tab} review`}
          />

          <section>
            <SectionHeading title={`Saved ${tab} reviews`} subtitle="Click edit to open a past review for its own period." />
            {data.reviews.length === 0 ? (
              <EmptyState icon={<NotebookPen size={22} />} title={`No ${tab} reviews saved yet`} description="Write your first review above. It is saved to the database and linked to the review period." />
            ) : (
              <div className="grid gap-4 md:grid-cols-2">
                {data.reviews.map((review) => (
                  <Card key={review.id} className="card-hover">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <h3 className="text-[14px] font-bold">{review.title || `${review.review_type === 'weekly' ? 'Weekly' : 'Monthly'} review`}</h3>
                        <p className="mt-0.5 text-[11px] muted">{formatDate(review.period_start, { day: 'numeric', month: 'short' })} – {formatDate(review.period_end, { day: 'numeric', month: 'short', year: 'numeric' })}</p>
                      </div>
                      <Badge tone="amber">{'★'.repeat(review.rating)}{'☆'.repeat(5 - review.rating)}</Badge>
                    </div>
                    <div className="mt-3 space-y-2 text-xs leading-relaxed">
                      {review.wins && <p><span className="font-semibold text-emerald-300">Wins:</span> <span className="text-soft">{review.wins}</span></p>}
                      {review.challenges && <p><span className="font-semibold text-rose-300">Challenges:</span> <span className="text-soft">{review.challenges}</span></p>}
                      {review.lessons && <p><span className="font-semibold text-[#b8c0ff]">Lessons:</span> <span className="text-soft">{review.lessons}</span></p>}
                      {review.corrective_actions && <p><span className="font-semibold text-amber-300">Corrective actions:</span> <span className="text-soft">{review.corrective_actions}</span></p>}
                      {review.next_priorities && <p><span className="font-semibold text-[#7fe6dc]">Next priorities:</span> <span className="text-soft">{review.next_priorities}</span></p>}
                    </div>
                    <div className="mt-3.5 flex gap-1.5 border-t border-[var(--border)] pt-3">
                      <Button
                        size="sm"
                        variant="secondary"
                        icon={<Edit3 size={13} />}
                        onClick={() => {
                          setTab(review.review_type)
                          if (review.review_type === 'weekly') setWeekStart(review.period_start)
                          else setMonth(review.period_start.slice(0, 7))
                          window.scrollTo({ top: 0, behavior: 'smooth' })
                        }}
                      >
                        Edit this review
                      </Button>
                      <span className="flex-1" />
                      <Button size="sm" variant="ghost" icon={<Trash2 size={13} />} onClick={() => setDeleteTarget(review)}>Delete</Button>
                    </div>
                  </Card>
                ))}
              </div>
            )}
          </section>
        </>
      )}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete review?"
        message={`This permanently removes the ${deleteTarget?.review_type || ''} review for ${formatDate(deleteTarget?.period_start)}.`}
        onConfirm={confirmDelete}
        onCancel={() => setDeleteTarget(null)}
        loading={deleting}
      />
    </div>
  )
}
