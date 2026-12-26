import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { BarChart3, CheckCircle2, Clock3, Flame, Target, TrendingUp, Wallet } from 'lucide-react'

import { api } from '../lib/api'
import { useAuth } from '../lib/auth'
import { addDaysISO, formatCurrency, formatMonth, formatPercent, formatShortDate, todayISO } from '../lib/format'
import { useFetch } from '../lib/hooks'
import type { AnalyticsData } from '../lib/types'
import { BarSeriesChart, ChartFrame, DonutChart, FinanceComposedChart, LineSeriesChart, TrendAreaChart, moneyAxisTick } from '../components/Charts'
import { Badge, Button, Card, EmptyState, ErrorState, LoadingState, PageHeader, ProgressBar, SectionHeading, StatCard } from '../components/ui'

type Preset = '7' | '30' | '90' | 'year' | 'custom'

function rangeFor(preset: Preset): { from: string; to: string } {
  const today = todayISO()
  if (preset === '7') return { from: addDaysISO(today, -6), to: today }
  if (preset === '30') return { from: addDaysISO(today, -29), to: today }
  if (preset === '90') return { from: addDaysISO(today, -89), to: today }
  if (preset === 'year') return { from: `${today.slice(0, 4)}-01-01`, to: today }
  return { from: addDaysISO(today, -29), to: today }
}

export function Analytics() {
  const { user } = useAuth()
  const navigate = useNavigate()
  const currency = user?.currency
  const initial = rangeFor('30')
  const [preset, setPreset] = useState<Preset>('30')
  const [dateFrom, setDateFrom] = useState(initial.from)
  const [dateTo, setDateTo] = useState(initial.to)

  const { data, loading, error, refetch } = useFetch<AnalyticsData>(
    () => api.get<AnalyticsData>(`/analytics?date_from=${dateFrom}&date_to=${dateTo}`),
    [dateFrom, dateTo],
  )

  const choosePreset = (next: Preset) => {
    setPreset(next)
    if (next !== 'custom') {
      const range = rangeFor(next)
      setDateFrom(range.from)
      setDateTo(range.to)
    }
  }

  const trackDaily = useMemo(() => {
    if (!data) return []
    return data.daily_series.map((row) => {
      const values: Record<string, unknown> = { date: row.date }
      for (const track of data.tracks) values[`track_${track.id}`] = row.tracks[track.name] ?? 0
      return values
    })
  }, [data])

  const trackSeries = useMemo(() => {
    if (!data) return []
    return data.tracks.map((track) => ({ key: `track_${track.id}`, name: track.name, color: track.color }))
  }, [data])

  const goalDonut = useMemo(() => {
    if (!data || data.goal_stats.total === 0) return []
    const stats = data.goal_stats
    return [
      { name: 'Completed', value: stats.completed, color: '#34d399' },
      { name: 'Partially achieved', value: stats.partially_achieved, color: '#f5b84b' },
      { name: 'Missed', value: stats.missed, color: '#fb7185' },
      { name: 'Rescheduled', value: stats.rescheduled, color: '#a78bfa' },
      { name: 'Active', value: stats.active, color: '#6d7cff' },
    ].filter((item) => item.value > 0)
  }, [data])

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Measure → Improve"
        title="Analytics"
        subtitle="Every chart is built from database records in the selected date range. No fake trends and no hardcoded figures."
        actions={<Button variant="secondary" icon={<TrendingUp size={15} />} onClick={() => navigate('/reviews')}>Write a review</Button>}
      />

      <Card>
        <div className="flex flex-col gap-4 xl:flex-row xl:items-center xl:justify-between">
          <div className="flex flex-wrap gap-1.5">
            {[
              ['7', 'Last 7 days'],
              ['30', 'Last 30 days'],
              ['90', 'Last 90 days'],
              ['year', 'This year'],
              ['custom', 'Custom range'],
            ].map(([key, label]) => (
              <button key={key} className={`tab-btn ${preset === key ? 'active' : ''}`} onClick={() => choosePreset(key as Preset)}>{label}</button>
            ))}
          </div>
          <div className="flex flex-wrap items-end gap-2">
            <div>
              <label className="label !mb-1 text-[10.5px]" htmlFor="analytics-from">From</label>
              <input id="analytics-from" className="input !min-h-9 !w-auto" type="date" value={dateFrom} onChange={(event) => { setPreset('custom'); setDateFrom(event.target.value) }} />
            </div>
            <div>
              <label className="label !mb-1 text-[10.5px]" htmlFor="analytics-to">To</label>
              <input id="analytics-to" className="input !min-h-9 !w-auto" type="date" value={dateTo} onChange={(event) => { setPreset('custom'); setDateTo(event.target.value) }} />
            </div>
          </div>
        </div>
      </Card>

      {loading && <LoadingState cards={4} rows={4} label="Loading analytics" />}
      {error && <ErrorState message={error} onRetry={refetch} />}

      {!loading && !error && data && (
        <>
          {!data.has_data ? (
            <EmptyState
              icon={<BarChart3 size={22} />}
              title="Not enough data for this date range"
              description="Add tasks, study sessions, goals, assessments or finance records — or choose a wider date range. Charts appear only when real records exist."
              action={<Button variant="primary" onClick={() => navigate('/planner')}>Open daily planner</Button>}
            />
          ) : (
            <>
              <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
                <StatCard label="Study hours" value={`${data.summary.study_hours}h`} hint={`${data.summary.tasks_completed} of ${data.summary.tasks_total} tasks completed`} icon={<Clock3 size={19} />} tone="accent" />
                <StatCard label="Goal completion rate" value={formatPercent(data.summary.goal_completion_rate)} hint={`${data.goal_stats.completed} completed · ${data.goal_stats.missed} missed · ${data.goal_stats.total} total goals`} icon={<Target size={19} />} tone="teal" progress={data.summary.goal_completion_rate ?? 0} />
                <StatCard label="Assessment average" value={formatPercent(data.summary.average_assessment_score, 1)} hint={`${data.summary.assessments_passed} of ${data.summary.assessments_completed} passed`} icon={<CheckCircle2 size={19} />} tone="violet" progress={data.summary.average_assessment_score ?? 0} />
                <StatCard label="Savings rate" value={formatPercent(data.summary.savings_rate, 1)} hint={`${formatCurrency(data.summary.savings, currency)} saved from ${formatCurrency(data.summary.income, currency)} income`} icon={<Wallet size={19} />} tone={data.summary.savings >= 0 ? 'green' : 'rose'} />
              </div>

              <div className="grid gap-5 lg:grid-cols-2">
                <ChartFrame title="Overall progress over time" subtitle="Cumulative study hours and cumulative completed tasks in the selected range.">
                  <TrendAreaChart
                    data={data.daily_series}
                    xKey="date"
                    xFormatter={formatShortDate}
                    series={[
                      { key: 'cumulative_study_hours', name: 'Study hours', color: '#6d7cff' },
                      { key: 'cumulative_tasks', name: 'Tasks completed', color: '#22c7b8' },
                    ]}
                    height={270}
                  />
                </ChartFrame>

                <ChartFrame title="Daily study hours" subtitle="Actual minutes from tasks and manual sessions, converted to hours.">
                  <BarSeriesChart data={data.daily_series} xKey="date" xFormatter={formatShortDate} series={[{ key: 'study_hours', name: 'Study hours', color: '#22c7b8' }]} height={270} />
                </ChartFrame>
              </div>

              <div className="grid gap-5 lg:grid-cols-[1.2fr_0.8fr]">
                <ChartFrame title="Progress by learning track" subtitle="Study hours per track over time. Every track uses the same mastery formula.">
                  {data.tracks.length ? (
                    <TrendAreaChart data={trackDaily} xKey="date" xFormatter={formatShortDate} series={trackSeries} height={280} />
                  ) : (
                    <EmptyState title="No active tracks" description="Create a track in Learning Tracker." />
                  )}
                </ChartFrame>
                <Card>
                  <SectionHeading title="Current track mastery" subtitle="Average theory and practical mastery across active skills." />
                  {data.tracks.length === 0 ? (
                    <p className="text-xs muted">No active tracks.</p>
                  ) : (
                    <div className="space-y-4">
                      {data.tracks.map((track) => (
                        <div key={track.id}>
                          <div className="mb-1.5 flex items-center justify-between gap-2 text-xs">
                            <span className="flex items-center gap-2 font-semibold"><span className="h-2 w-2 rounded-full" style={{ background: track.color }} />{track.name}</span>
                            <span className="font-bold">{formatPercent(track.overall_progress)}</span>
                          </div>
                          <ProgressBar value={track.overall_progress} />
                          <div className="mt-1.5 flex items-center justify-between text-[11px] muted">
                            <span>Theory {formatPercent(track.theory_mastery)}</span>
                            <span>Practical {formatPercent(track.practical_mastery)}</span>
                            <span>{(track.study_minutes / 60).toFixed(1)}h total</span>
                          </div>
                        </div>
                      ))}
                      <div className="rounded-xl border border-[var(--border)] bg-black/20 p-3 text-[11.5px] leading-relaxed muted">
                        Theory mastery asks “Can I explain it?”. Practical mastery asks “Can I apply it independently?”. Watching a tutorial does not count as mastery.
                      </div>
                    </div>
                  )}
                </Card>
              </div>

              <div className="grid gap-5 lg:grid-cols-2">
                <ChartFrame title="Weekly study hours" subtitle="Study hours grouped by week inside the selected range.">
                  {data.weekly_series.length ? (
                    <BarSeriesChart data={data.weekly_series} xKey="week_start" xFormatter={formatShortDate} series={[{ key: 'study_hours', name: 'Study hours', color: '#6d7cff' }]} height={260} />
                  ) : (
                    <EmptyState title="No weekly study data" description="Log study sessions to populate this chart." />
                  )}
                </ChartFrame>
                <ChartFrame title="Monthly study hours" subtitle="Study hours grouped by month inside the selected range.">
                  {data.monthly_series.length ? (
                    <BarSeriesChart data={data.monthly_series} xKey="month" xFormatter={formatMonth} series={[{ key: 'study_hours', name: 'Study hours', color: '#22c7b8' }]} height={260} />
                  ) : (
                    <EmptyState title="No monthly study data" description="Log study sessions to populate this chart." />
                  )}
                </ChartFrame>
              </div>

              <ChartFrame title="Theory vs practical mastery by skill" subtitle="Two independent dimensions for every active skill. A skill can be high in theory and low in practice.">
                {data.skills_mastery.length ? (
                  <BarSeriesChart
                    data={data.skills_mastery}
                    xKey="name"
                    series={[{ key: 'theory_mastery', name: 'Theory mastery', color: '#6d7cff' }, { key: 'practical_mastery', name: 'Practical mastery', color: '#34d399' }]}
                    horizontal
                    height={Math.max(260, data.skills_mastery.length * 34)}
                  />
                ) : (
                  <EmptyState title="No active skills" description="Add skills in Learning Tracker." />
                )}
              </ChartFrame>

              <div className="grid gap-5 lg:grid-cols-2">
                <ChartFrame title="Goal completion rate" subtitle="Goal status distribution across all yearly, monthly and weekly goals.">
                  {goalDonut.length ? (
                    <div className="grid items-center gap-4 sm:grid-cols-[220px_1fr]">
                      <DonutChart
                        data={goalDonut}
                        height={230}
                        centerLabel={<><span className="text-[10px] uppercase tracking-wider text-[var(--faint)]">Completed</span><span className="mt-0.5 text-xl font-extrabold">{formatPercent(data.goal_stats.completion_rate)}</span><span className="text-[10px] muted">{data.goal_stats.total} goals</span></>}
                      />
                      <div className="space-y-2">
                        {goalDonut.map((item) => (
                          <div key={item.name} className="flex items-center justify-between gap-2 text-xs">
                            <span className="flex items-center gap-2"><span className="h-2 w-2 rounded-full" style={{ background: item.color }} />{item.name}</span>
                            <span className="font-semibold">{item.value}</span>
                          </div>
                        ))}
                        <div className="mt-3 flex flex-wrap gap-1.5">
                          <Badge tone="green">{data.goal_stats.completed} achieved</Badge>
                          <Badge tone="rose">{data.goal_stats.missed} missed</Badge>
                          <Badge tone="amber">{data.goal_stats.partially_achieved} partial</Badge>
                        </div>
                      </div>
                    </div>
                  ) : (
                    <EmptyState title="No goals yet" description="Create yearly, monthly and weekly goals to see completion rates." />
                  )}
                </ChartFrame>

                <ChartFrame title="Missed vs achieved targets" subtitle="Weekly completed tasks and goals (achieved) against missed tasks and goals.">
                  {data.weekly_series.length ? (
                    <BarSeriesChart
                      data={data.weekly_series}
                      xKey="week_start"
                      xFormatter={formatShortDate}
                      series={[{ key: 'achieved', name: 'Achieved', color: '#34d399' }, { key: 'missed', name: 'Missed', color: '#fb7185' }]}
                      height={260}
                    />
                  ) : (
                    <EmptyState title="No weekly target data" description="Add tasks and goals to compare misses with achievements." />
                  )}
                </ChartFrame>
              </div>

              <div className="grid gap-5 lg:grid-cols-2">
                <ChartFrame title="Monthly financial performance" subtitle="Income, expenses and net savings by month.">
                  {data.finance_monthly.length ? (
                    <FinanceComposedChart data={data.finance_monthly} height={280} currency={currency} />
                  ) : (
                    <EmptyState title="No finance records in this range" description="Add real transactions in Finance." />
                  )}
                </ChartFrame>
                <div className="space-y-5">
                  <ChartFrame title="Income vs expenses" subtitle="Monthly totals from real transactions.">
                    {data.finance_monthly.length ? (
                      <BarSeriesChart
                        data={data.finance_monthly}
                        xKey="month"
                        xFormatter={formatMonth}
                        series={[{ key: 'income', name: 'Income', color: '#22c7b8' }, { key: 'expenses', name: 'Expenses', color: '#fb7185' }]}
                        height={220}
                        yTickFormatter={moneyAxisTick(currency)}
                        yWidth={72}
                        valueFormatter={(value) => formatCurrency(value, currency)}
                      />
                    ) : (
                      <EmptyState title="No income or expense records" />
                    )}
                  </ChartFrame>
                  <ChartFrame title="Savings trend" subtitle="Net savings by month.">
                    {data.finance_monthly.length ? (
                      <LineSeriesChart data={data.finance_monthly} xKey="month" xFormatter={formatMonth} series={[{ key: 'savings', name: 'Savings', color: '#6d7cff' }]} height={220} referenceY={0} yTickFormatter={moneyAxisTick(currency)} yWidth={72} valueFormatter={(value) => formatCurrency(value, currency)} />
                    ) : (
                      <EmptyState title="No savings records" />
                    )}
                  </ChartFrame>
                </div>
              </div>

              <Card>
                <div className="flex flex-wrap items-center justify-between gap-3 text-xs muted">
                  <span className="inline-flex items-center gap-2"><Flame size={14} className="text-amber-300" /> Current study streak: <strong className="text-soft">{data.summary.streak_days} days</strong></span>
                  <span>Date range: {formatShortDate(data.date_from)} → {formatShortDate(data.date_to)}</span>
                </div>
              </Card>
            </>
          )}
        </>
      )}
    </div>
  )
}
