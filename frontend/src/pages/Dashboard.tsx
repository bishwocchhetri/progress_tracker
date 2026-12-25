import { useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  AlertTriangle,
  ArrowRight,
  Award,
  CalendarCheck,
  CalendarRange,
  CheckCircle2,
  ClipboardCheck,
  Clock3,
  FolderKanban,
  GraduationCap,
  Shield,
  Target,
  Wallet,
} from 'lucide-react'

import { api } from '../lib/api'
import { useAuth } from '../lib/auth'
import { formatCurrency, formatDate, formatMinutes, formatPercent, greeting, statusLabel, statusTone } from '../lib/format'
import { useFetch } from '../lib/hooks'
import type { DashboardData } from '../lib/types'
import { BarSeriesChart, ChartFrame } from '../components/Charts'
import { CountUp } from '../components/CountUp'
import { FocusTimerCard } from '../components/FocusTimer'
import { LiveClock } from '../components/LiveClock'
import { Motivation } from '../components/Motivation'
import { StudyTracker } from '../components/StudyTracker'
import { Badge, Button, Card, EmptyState, ErrorState, LoadingState, ProgressBar, SectionHeading, StatCard } from '../components/ui'

function levelRoute(level: string) {
  if (level === 'yearly') return '/annual'
  if (level === 'monthly') return '/monthly'
  return '/weekly'
}

export function Dashboard() {
  const { user } = useAuth()
  const navigate = useNavigate()
  const { data, loading, error, refetch } = useFetch(() => api.get<DashboardData>('/dashboard'), [])

  useEffect(() => {
    const onSessionLogged = () => void refetch()
    window.addEventListener('ppo:session-logged', onSessionLogged)
    return () => window.removeEventListener('ppo:session-logged', onSessionLogged)
  }, [refetch])

  if (loading) return <LoadingState cards={4} rows={3} label="Loading dashboard" />
  if (error) return <ErrorState message={error} onRetry={refetch} />
  if (!data) return null

  const today = data.today
  const targetMinutes = data.daily_target_hours * 60
  const firstName = (user?.full_name || 'there').split(' ')[0]
  const weekTrackData = data.tracks.map((track) => {
    const found = data.week.track_minutes.find((item) => item.track_id === track.id)
    return { name: track.name, minutes: found?.minutes || 0 }
  })

  const secondaryMeasures = [
    {
      label: 'Study streak',
      value: `${data.streak_days}d`,
      hint: 'Consecutive days with a logged session',
    },
    {
      label: 'Consistency · 30d',
      value: formatPercent(data.study_consistency_30d),
      hint: `Days meeting the ${data.daily_target_hours}h target`,
    },
    {
      label: user?.gamification_enabled ? 'Level & XP' : 'Achievements',
      value: user?.gamification_enabled ? `L${data.xp.level}` : `${data.recent_achievements.length}`,
      hint: user?.gamification_enabled ? `${data.xp.xp_total} verified XP` : 'Verified outcomes recorded',
    },
    {
      label: 'Missed targets',
      value: `${data.missed_target_count}`,
      hint: data.overdue_goals.length ? `${data.overdue_goals.length} overdue goals` : 'Nothing hidden',
    },
  ]

  return (
    <div className="space-y-6">
      {/* Daily ledger masthead */}
      <section className="hero-panel p-0">
        <div className="hero-inner grid gap-6 p-6 lg:grid-cols-[1.25fr_0.75fr] lg:items-center lg:p-8">
          <div className="relative z-10">
            <div className="flex flex-wrap items-center gap-3">
              <p className="eyebrow">{formatDate(data.date, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}</p>
              <span className="hidden h-3 w-px bg-[var(--rule-strong)] sm:inline-block" />
              <LiveClock variant="inline" />
            </div>
            <h1 className="mt-4 text-4xl font-normal leading-[1.1] tracking-[-0.015em] sm:text-5xl">
              {greeting()}, {firstName}
              <span className="text-[var(--amber)]">.</span>
            </h1>
            <p className="mt-3 max-w-xl text-[13.5px] leading-relaxed muted">
              Every figure in this workspace is calculated from records you save. Plan one honest block at a time and let the evidence accumulate.
            </p>
            <Motivation className="mt-5 max-w-xl" />
            <div className="mt-6 flex flex-wrap gap-2">
              <Button variant="primary" icon={<CalendarCheck size={15} />} onClick={() => navigate('/planner')}>
                Open planner
              </Button>
              <Button variant="secondary" icon={<Target size={15} />} onClick={() => navigate('/weekly')}>
                Add a goal
              </Button>
            </div>
          </div>

          <div className="hero-snapshot relative z-10">
            <div className="flex items-center justify-between gap-4">
              <div className="min-w-0">
                <p className="eyebrow">Today&apos;s achievement</p>
                <p className="mt-1 text-sm font-semibold">
                  {today.total ? `${today.completed} of ${today.total} tasks complete` : 'No tasks planned yet'}
                </p>
                <p className="mt-1 text-xs muted">
                  {today.total ? `${today.remaining} still need attention today.` : 'Add your first task in the planner.'}
                </p>
              </div>
              <div className="ring ring-xl" style={{ ['--p' as string]: today.achievement_percentage ?? 0 }}>
                <div className="ring-inner">
                  {today.achievement_percentage === null ? '—' : `${Math.round(today.achievement_percentage)}%`}
                </div>
              </div>
            </div>
            <div className="mt-5 grid grid-cols-3 gap-2">
              <div className="hero-mini">
                <span className="hero-mini-label">Focused</span>
                <span className="hero-mini-value">{today.actual_hours}h</span>
              </div>
              <div className="hero-mini">
                <span className="hero-mini-label">Target</span>
                <span className="hero-mini-value">{data.daily_target_hours}h</span>
              </div>
              <div className="hero-mini">
                <span className="hero-mini-label">Streak</span>
                <span className="hero-mini-value text-[var(--amber)]">{data.streak_days}d</span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {!data.has_data && (
        <Card className="border-t-2 border-t-[var(--accent)] p-0">
          <div className="grid gap-6 p-6 lg:grid-cols-[1.2fr_0.8fr] lg:p-8">
            <div>
              <p className="eyebrow">Start here</p>
              <h2 className="mt-3 max-w-xl text-2xl font-normal tracking-tight sm:text-3xl">
                Your workspace is ready. There are no records yet.
              </h2>
              <p className="mt-3 max-w-xl text-sm leading-relaxed muted">
                Nothing on this page is invented. Add your first task, goal or study session, or load clearly labelled sample data in Settings to explore every screen. Clear it before recording your own progress.
              </p>
              <div className="mt-5 flex flex-wrap gap-2">
                <Button variant="primary" icon={<CalendarCheck size={15} />} onClick={() => navigate('/planner')}>Plan today</Button>
                <Button variant="secondary" icon={<Target size={15} />} onClick={() => navigate('/weekly')}>Create a weekly goal</Button>
                <Button variant="secondary" icon={<GraduationCap size={15} />} onClick={() => navigate('/learning')}>Review your tracks</Button>
                <Button variant="ghost" onClick={() => navigate('/settings')}>Load sample data</Button>
              </div>
            </div>
            <div className="grid gap-2.5">
              {[
                ['1', 'Set your daily study hours', 'Settings → Study schedule'],
                ['2', 'Add tasks to the Daily Planner', 'Assign a skill and a track'],
                ['3', 'Record actual minutes and evidence', 'Complete, part-complete or miss honestly'],
                ['4', 'Review weekly and monthly progress', 'See patterns and improve the plan'],
              ].map(([number, title, hint]) => (
                <div key={number} className="flex items-start gap-3 rounded-[var(--radius-sm)] border border-[var(--rule)] bg-[var(--paper-2)] p-3.5">
                  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-[var(--radius-sm)] bg-[var(--accent-soft)] text-xs font-semibold text-[var(--accent)]">{number}</span>
                  <div>
                    <p className="text-[13px] font-semibold">{title}</p>
                    <p className="mt-0.5 text-[11.5px] muted">{hint}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </Card>
      )}

      {/* Primary measures */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Today's achievement"
          value={today.achievement_percentage === null ? '—' : <CountUp to={today.achievement_percentage} suffix="%" />}
          hint={`${today.completed} complete · ${today.partial} partial · ${today.total} planned`}
          icon={<CheckCircle2 size={18} />}
          tone="green"
          progress={today.achievement_percentage ?? 0}
        />
        <StatCard
          label="Study time today"
          value={<CountUp to={today.actual_hours} decimals={1} suffix="h" />}
          hint={`Planned ${today.planned_hours}h · Daily target ${data.daily_target_hours}h`}
          icon={<Clock3 size={18} />}
          tone="accent"
          progress={targetMinutes ? (today.actual_minutes / targetMinutes) * 100 : 0}
        />
        <StatCard
          label="Weekly achievement rate"
          value={data.week.achievement_rate === null ? '—' : <CountUp to={data.week.achievement_rate} suffix="%" />}
          hint={data.week.goal_count ? `${data.week.achieved_goals} of ${data.week.goal_count} weekly targets achieved` : 'No weekly goals overlap this week'}
          icon={<Target size={18} />}
          tone="teal"
          progress={data.week.achievement_rate ?? 0}
        />
        <StatCard
          label="This month's savings"
          value={<CountUp to={data.month.finance.savings} format={(value) => formatCurrency(value, user?.currency)} />}
          hint={
            data.month.finance.transaction_count
              ? `Income ${formatCurrency(data.month.finance.income, user?.currency)} · Expenses ${formatCurrency(data.month.finance.expenses, user?.currency)}`
              : 'No finance records this month yet'
          }
          icon={<Wallet size={18} />}
          tone={data.month.finance.savings >= 0 ? 'green' : 'rose'}
        />
      </div>

      {/* Secondary measures — a single ruled ledger row */}
      <div className="card grid grid-cols-2 divide-x divide-y divide-[var(--rule)] sm:grid-cols-4 sm:divide-y-0">
        {secondaryMeasures.map((measure) => (
          <div key={measure.label} className="p-4">
            <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-[var(--faint)]">{measure.label}</p>
            <p className="mt-1.5 font-mono text-[19px] font-medium tabular-nums">{measure.value}</p>
            <p className="mt-1 text-[11px] leading-snug muted">{measure.hint}</p>
          </div>
        ))}
      </div>

      <div className="grid gap-5 xl:grid-cols-[1.35fr_0.65fr]">
        <StudyTracker />
        <FocusTimerCard />
      </div>

      <div className="grid gap-5 xl:grid-cols-[1.35fr_0.65fr]">
        <div className="space-y-5">
          <Card>
            <SectionHeading
              title="Today's focus"
              subtitle={today.total ? `${today.remaining} tasks still need attention today.` : 'No tasks are planned for today.'}
              action={<Button size="sm" variant="secondary" onClick={() => navigate('/planner')}>Open planner <ArrowRight size={14} /></Button>}
            />
            <div className="grid gap-5 md:grid-cols-[auto_1fr] md:items-center">
              <div className="ring mx-auto md:mx-0" style={{ ['--p' as string]: today.achievement_percentage ?? 0 }}>
                <div className="ring-inner">{formatPercent(today.achievement_percentage)}</div>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="rounded-[var(--radius-sm)] border border-[var(--rule)] bg-[var(--paper-2)] p-3.5">
                  <p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-[var(--faint)]">Planned vs actual</p>
                  <p className="mt-1.5 text-lg font-semibold">{today.planned_hours}h <span className="text-sm font-normal muted">planned</span></p>
                  <p className="text-sm font-semibold text-[var(--teal)]">{today.actual_hours}h actual</p>
                  <ProgressBar value={targetMinutes ? (today.actual_minutes / targetMinutes) * 100 : 0} className="mt-2.5" />
                </div>
                <div className="rounded-[var(--radius-sm)] border border-[var(--rule)] bg-[var(--paper-2)] p-3.5">
                  <p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-[var(--faint)]">Task status</p>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    <Badge tone="green">{today.completed} complete</Badge>
                    <Badge tone="amber">{today.partial} partial</Badge>
                    <Badge tone="neutral">{today.pending} pending</Badge>
                    <Badge tone="rose">{today.missed} missed</Badge>
                  </div>
                  <p className="mt-2.5 text-[11.5px] leading-snug muted">
                    Backend {formatMinutes(today.backend_minutes)} · Cybersecurity {formatMinutes(today.cybersecurity_minutes)}
                  </p>
                </div>
              </div>
            </div>
          </Card>

          <ChartFrame
            title="Study time by track this week"
            subtitle={`${data.week.study_hours}h studied from ${formatDate(data.week_start, { day: 'numeric', month: 'short' })} to ${formatDate(data.week_end, { day: 'numeric', month: 'short' })}`}
          >
            {data.tracks.length && weekTrackData.some((row) => row.minutes > 0) ? (
              <BarSeriesChart
                data={weekTrackData}
                xKey="name"
                series={[{ key: 'minutes', name: 'Minutes', color: '#1e3d5a' }]}
                horizontal
                height={Math.max(170, data.tracks.length * 58)}
              />
            ) : (
              <EmptyState title={data.tracks.length ? "No study time logged this week yet" : "No active learning tracks"} description={data.tracks.length ? "Complete a task or log a study session to see study time by track." : "Add a track in Learning Tracker to see study time here."} />
            )}
          </ChartFrame>

          <Card>
            <SectionHeading title="Quick actions" subtitle="Jump straight to the tool you need now." />
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {[
                { label: 'Plan today', hint: 'Tasks, minutes, partial work', icon: CalendarCheck, to: '/planner', tone: 'icon-accent' },
                { label: 'Weekly review', hint: 'Wins, misses and next week', icon: CalendarRange, to: '/reviews', tone: 'icon-teal' },
                { label: 'Log assessment', hint: 'Labs, tests and scores', icon: ClipboardCheck, to: '/assessments', tone: 'icon-amber' },
                { label: 'Ship a project', hint: 'Milestones and evidence', icon: FolderKanban, to: '/projects', tone: 'icon-violet' },
              ].map((item) => {
                const Icon = item.icon
                return (
                  <button
                    key={item.label}
                    onClick={() => navigate(item.to)}
                    className="quick-action group flex items-start gap-3 rounded-[var(--radius-sm)] border border-[var(--rule)] bg-[var(--paper-2)] p-3.5 text-left"
                  >
                    <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-[var(--radius-sm)] ${item.tone}`}><Icon size={16} /></span>
                    <span>
                      <span className="block text-[12.5px] font-semibold">{item.label}</span>
                      <span className="mt-0.5 block text-[11px] leading-snug text-[var(--faint)]">{item.hint}</span>
                    </span>
                  </button>
                )
              })}
            </div>
          </Card>
        </div>

        <div className="space-y-5">
          <Card>
            <SectionHeading
              title="Learning tracks"
              subtitle="Equal priority. Measured from theory and practical mastery."
              action={<Button size="sm" variant="ghost" onClick={() => navigate('/learning')}>Open <ArrowRight size={14} /></Button>}
            />
            {data.tracks.length ? (
              <div className="space-y-3">
                {data.tracks.map((track) => (
                  <button
                    key={track.id}
                    onClick={() => navigate(`/tracks/${track.id}`)}
                    className="track-row block w-full rounded-[var(--radius-sm)] border border-[var(--rule)] bg-[var(--paper-2)] p-3.5 text-left"
                  >
                    <div className="flex items-center justify-between gap-3">
                      <div className="flex items-center gap-2.5">
                        <span className="flex h-8 w-8 items-center justify-center rounded-[var(--radius-sm)] icon-accent">
                          {track.name.toLowerCase().includes('backend') ? <ServerIcon /> : <Shield size={15} />}
                        </span>
                        <div>
                          <p className="text-[13px] font-semibold">{track.name}</p>
                          <p className="text-[11px] muted">{track.skill_count} skills · {formatMinutes(track.study_minutes)} studied</p>
                        </div>
                      </div>
                      <span className="font-mono text-base font-medium tabular-nums">{formatPercent(track.overall_progress)}</span>
                    </div>
                    <ProgressBar value={track.overall_progress} className="mt-3" />
                    <div className="mt-2 flex items-center justify-between text-[11px] muted">
                      <span>Theory {formatPercent(track.theory_mastery)}</span>
                      <span>Practical {formatPercent(track.practical_mastery)}</span>
                    </div>
                  </button>
                ))}
              </div>
            ) : (
              <EmptyState title="No learning tracks" description="Create a track in Learning Tracker." />
            )}
          </Card>

          <Card>
            <SectionHeading
              title="Upcoming deadlines"
              subtitle="Goals due in the next 14 days."
              action={<Button size="sm" variant="ghost" onClick={() => navigate('/weekly')}>Goals <ArrowRight size={14} /></Button>}
            />
            {data.upcoming_deadlines.length ? (
              <div className="space-y-2.5">
                {data.upcoming_deadlines.map((goal) => (
                  <button
                    key={goal.id}
                    onClick={() => navigate(levelRoute(goal.level))}
                    className="track-row flex w-full items-start justify-between gap-3 rounded-[var(--radius-sm)] border border-[var(--rule)] bg-[var(--paper-2)] p-3 text-left"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-[12.5px] font-semibold">{goal.title}</p>
                      <p className="mt-1 text-[11px] muted">
                        {goal.level} · {formatDate(goal.deadline, { day: 'numeric', month: 'short' })} · {goal.days_remaining === 0 ? 'due today' : `${goal.days_remaining} days left`}
                      </p>
                      <ProgressBar value={goal.completion_percentage} className="mt-2" />
                    </div>
                    <Badge tone={statusTone(goal.effective_status)}>{statusLabel(goal.effective_status)}</Badge>
                  </button>
                ))}
              </div>
            ) : (
              <p className="rounded-[var(--radius-sm)] border border-dashed border-[var(--rule-strong)] p-4 text-xs leading-relaxed muted">
                No upcoming deadlines in the next 14 days.
              </p>
            )}
          </Card>

          {data.overdue_goals.length > 0 && (
            <Card>
              <SectionHeading
                title="Overdue goals"
                subtitle="These are incomplete and past their deadline. They stay visible."
                action={<Button size="sm" variant="ghost" onClick={() => navigate('/missed-targets')}>Review <ArrowRight size={14} /></Button>}
              />
              <div className="space-y-2.5">
                {data.overdue_goals.slice(0, 5).map((goal) => (
                  <div key={goal.id} className="flex items-start justify-between gap-3 rounded-[var(--radius-sm)] border border-[var(--rose-border)] bg-[var(--rose-soft)] p-3">
                    <div className="min-w-0">
                      <p className="truncate text-[12.5px] font-semibold">{goal.title}</p>
                      <p className="mt-1 text-[11px] muted">Due {formatDate(goal.deadline)} · {formatPercent(goal.completion_percentage)} complete</p>
                    </div>
                    <Badge tone="rose">Missed</Badge>
                  </div>
                ))}
              </div>
            </Card>
          )}

          <Card>
            <SectionHeading
              title="Recent achievements"
              action={<Button size="sm" variant="ghost" onClick={() => navigate('/achievements')}>All <ArrowRight size={14} /></Button>}
            />
            {data.recent_achievements.length ? (
              <div className="space-y-2.5">
                {data.recent_achievements.map((item) => (
                  <div key={item.id} className="flex items-start gap-3 rounded-[var(--radius-sm)] border border-[var(--rule)] bg-[var(--paper-2)] p-3">
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[var(--radius-sm)] icon-amber"><Award size={15} /></span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[12.5px] font-semibold">{item.title}</p>
                      <p className="mt-0.5 text-[11px] muted">{item.category} · {formatDate(item.achieved_on)}</p>
                    </div>
                    {item.verified && <Badge tone="green">+{item.xp} XP</Badge>}
                  </div>
                ))}
              </div>
            ) : (
              <p className="rounded-[var(--radius-sm)] border border-dashed border-[var(--rule-strong)] p-4 text-xs muted">No achievements yet. Verified completed work earns them automatically.</p>
            )}
          </Card>

          <Card>
            <SectionHeading
              title="This month's money"
              action={<Button size="sm" variant="ghost" onClick={() => navigate('/finance')}>Finance <ArrowRight size={14} /></Button>}
            />
            {data.month.finance.transaction_count ? (
              <div className="space-y-3">
                <div className="flex items-center justify-between text-sm"><span className="muted">Income</span><span className="font-semibold text-[var(--green)]">{formatCurrency(data.month.finance.income, user?.currency)}</span></div>
                <div className="flex items-center justify-between text-sm"><span className="muted">Expenses</span><span className="font-semibold text-[var(--rose)]">{formatCurrency(data.month.finance.expenses, user?.currency)}</span></div>
                <div className="divider !my-2" />
                <div className="flex items-center justify-between text-sm"><span className="font-semibold">Net savings</span><span className="font-semibold">{formatCurrency(data.month.finance.savings, user?.currency)}</span></div>
                <div className="flex items-center justify-between text-xs muted"><span>Savings rate</span><span>{formatPercent(data.month.finance.savings_rate, 1)}</span></div>
              </div>
            ) : (
              <p className="rounded-[var(--radius-sm)] border border-dashed border-[var(--rule-strong)] p-4 text-xs leading-relaxed muted">
                No income or expense records this month. Add real transactions in Finance.
              </p>
            )}
          </Card>
        </div>
      </div>
    </div>
  )
}

function ServerIcon() {
  return (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <rect width="20" height="8" x="2" y="2" rx="2" />
      <rect width="20" height="8" x="2" y="14" rx="2" />
      <line x1="6" x2="6.01" y1="6" y2="6" />
      <line x1="6" x2="6.01" y1="18" y2="18" />
    </svg>
  )
}
