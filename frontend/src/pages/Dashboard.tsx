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
  Flame,
  FolderKanban,
  GraduationCap,
  Rocket,
  Shield,
  Sparkles,
  Target,
  TrendingUp,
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

  return (
    <div className="space-y-6">
      <section className="hero-panel p-0">
        <div className="hero-inner grid gap-6 p-6 lg:grid-cols-[1.25fr_0.75fr] lg:items-center lg:p-8">
          <div className="relative z-10">
            <div className="flex flex-wrap items-center gap-2">
              <Badge tone="accent">
                <Sparkles size={12} />
                {formatDate(data.date, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}
              </Badge>
              <span className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-black/20 px-3 py-1">
                <LiveClock variant="inline" />
              </span>
            </div>
            <h1 className="mt-4 text-3xl font-extrabold tracking-[-0.035em] sm:text-4xl">
              {greeting()}, {firstName}
              <span className="text-gradient-animated">.</span>
            </h1>
            <p className="mt-2 max-w-xl text-sm leading-relaxed muted">
              Every number on this page comes from records you save. Protect your focus, finish one honest block at a time, and let the streak grow.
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
                <span className="hero-mini-value text-amber-300">{data.streak_days}d</span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {!data.has_data && (
        <Card className="hero-panel border-0 p-0">
          <div className="grid gap-6 p-6 lg:grid-cols-[1.2fr_0.8fr] lg:p-8">
            <div>
              <Badge tone="accent"><Sparkles size={12} /> Start here</Badge>
              <h2 className="mt-4 max-w-xl text-2xl font-extrabold tracking-tight sm:text-3xl">
                Your workspace is ready. There are no records yet.
              </h2>
              <p className="mt-3 max-w-xl text-sm leading-relaxed muted">
                Nothing on this page is invented. Add your first task, goal or study session, or load clearly labelled demo data in Settings to explore every screen. Clear the demo data any time before you start your own records.
              </p>
              <div className="mt-5 flex flex-wrap gap-2">
                <Button variant="primary" icon={<CalendarCheck size={15} />} onClick={() => navigate('/planner')}>Plan today</Button>
                <Button variant="secondary" icon={<Target size={15} />} onClick={() => navigate('/weekly')}>Create a weekly goal</Button>
                <Button variant="secondary" icon={<GraduationCap size={15} />} onClick={() => navigate('/learning')}>Review your tracks</Button>
                <Button variant="ghost" icon={<Rocket size={15} />} onClick={() => navigate('/settings')}>Load demo data</Button>
              </div>
            </div>
            <div className="grid gap-3">
              {[
                ['1', 'Set your daily study hours', 'Settings → Study schedule'],
                ['2', 'Add tasks to the Daily Planner', 'Assign a skill and a track'],
                ['3', 'Record actual minutes and evidence', 'Complete, part-complete or miss honestly'],
                ['4', 'Review weekly and monthly progress', 'See patterns and improve the plan'],
              ].map(([number, title, hint]) => (
                <div key={number} className="flex items-start gap-3 rounded-2xl border border-white/10 bg-black/20 p-3.5">
                  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[var(--accent-soft)] text-xs font-bold text-[#c7ceff]">{number}</span>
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

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Today's achievement"
          value={today.achievement_percentage === null ? '—' : <CountUp to={today.achievement_percentage} suffix="%" />}
          hint={`${today.completed} complete · ${today.partial} partial · ${today.total} planned`}
          icon={<CheckCircle2 size={19} />}
          tone="green"
          progress={today.achievement_percentage ?? 0}
        />
        <StatCard
          label="Study time today"
          value={<CountUp to={today.actual_hours} decimals={1} suffix="h" />}
          hint={`Planned ${today.planned_hours}h · Daily target ${data.daily_target_hours}h`}
          icon={<Clock3 size={19} />}
          tone="accent"
          progress={targetMinutes ? (today.actual_minutes / targetMinutes) * 100 : 0}
        />
        <StatCard
          label="Weekly achievement rate"
          value={data.week.achievement_rate === null ? '—' : <CountUp to={data.week.achievement_rate} suffix="%" />}
          hint={data.week.goal_count ? `${data.week.achieved_goals} of ${data.week.goal_count} weekly targets achieved` : 'No weekly goals overlap this week'}
          icon={<Target size={19} />}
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
          icon={<Wallet size={19} />}
          tone={data.month.finance.savings >= 0 ? 'green' : 'rose'}
        />
      </div>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Study streak"
          value={<CountUp to={data.streak_days} suffix={data.streak_days === 1 ? ' day' : ' days'} />}
          hint="Consecutive days with a logged study session"
          icon={<Flame size={19} />}
          tone="amber"
        />
        <StatCard
          label="Study consistency (30 days)"
          value={data.study_consistency_30d === null ? '—' : <CountUp to={data.study_consistency_30d} suffix="%" />}
          hint={`Days meeting the ${data.daily_target_hours}h target, over planned study days`}
          icon={<TrendingUp size={19} />}
          tone="violet"
          progress={data.study_consistency_30d ?? 0}
        />
        <StatCard
          label={user?.gamification_enabled ? 'Level and XP' : 'Achievements'}
          value={user?.gamification_enabled ? `Level ${data.xp.level}` : `${data.recent_achievements.length}`}
          hint={
            user?.gamification_enabled
              ? `${data.xp.xp_total} verified XP · ${data.xp.xp_to_next_level} XP to next level`
              : 'Gamification is turned off. Achievements are still recorded.'
          }
          icon={<Award size={19} />}
          tone="accent"
          progress={user?.gamification_enabled ? data.xp.level_progress : undefined}
        />
        <StatCard
          label="Missed targets"
          value={<CountUp to={data.missed_target_count} />}
          hint={data.overdue_goals.length ? `${data.overdue_goals.length} overdue goals need a review` : 'Nothing hidden. Review misses with a corrective action.'}
          icon={<AlertTriangle size={19} />}
          tone={data.missed_target_count ? 'rose' : 'neutral'}
        />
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
              <div className="ring ring-pulse mx-auto md:mx-0" style={{ ['--p' as string]: today.achievement_percentage ?? 0 }}>
                <div className="ring-inner">{formatPercent(today.achievement_percentage)}</div>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="rounded-xl border border-[var(--border)] bg-black/20 p-3.5">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--faint)]">Planned vs actual</p>
                  <p className="mt-1.5 text-lg font-bold">{today.planned_hours}h <span className="text-sm font-medium muted">planned</span></p>
                  <p className="text-sm font-semibold text-[#7fe6dc]">{today.actual_hours}h actual</p>
                  <ProgressBar value={targetMinutes ? (today.actual_minutes / targetMinutes) * 100 : 0} className="mt-2.5" />
                </div>
                <div className="rounded-xl border border-[var(--border)] bg-black/20 p-3.5">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--faint)]">Task status</p>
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
                series={[{ key: 'minutes', name: 'Minutes', color: '#7c8cff' }]}
                horizontal
                height={Math.max(170, data.tracks.length * 58)}
              />
            ) : (
              <EmptyState title={data.tracks.length ? "No study time logged this week yet" : "No active learning tracks"} description={data.tracks.length ? "Complete a task or log a study session to see study time by track." : "Add a track in Learning Tracker to see study time here."} />
            )}
          </ChartFrame>

          <Card>
            <SectionHeading
              title="Quick actions"
              subtitle="Jump straight to the tool you need now."
            />
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {[
                { label: 'Plan today', hint: 'Tasks, minutes, partial work', icon: CalendarCheck, to: '/planner', color: 'text-[#b8c0ff] bg-[var(--accent-soft)]' },
                { label: 'Weekly review', hint: 'Wins, misses and next week', icon: CalendarRange, to: '/reviews', color: 'text-[#7fe6dc] bg-[var(--teal-soft)]' },
                { label: 'Log assessment', hint: 'Labs, tests and scores', icon: ClipboardCheck, to: '/assessments', color: 'text-[#fbd38d] bg-[var(--amber-soft)]' },
                { label: 'Ship a project', hint: 'Milestones and evidence', icon: FolderKanban, to: '/projects', color: 'text-[#c4b5fd] bg-violet-400/10' },
              ].map((item) => {
                const Icon = item.icon
                return (
                  <button
                    key={item.label}
                    onClick={() => navigate(item.to)}
                    className="quick-action group flex items-start gap-3 rounded-xl border border-[var(--border)] bg-black/20 p-3.5 text-left"
                  >
                    <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${item.color}`}><Icon size={17} /></span>
                    <span>
                      <span className="block text-[13px] font-semibold">{item.label}</span>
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
              <div className="space-y-4">
                {data.tracks.map((track) => (
                  <button
                    key={track.id}
                    onClick={() => navigate(`/tracks/${track.id}`)}
                    className="track-row block w-full rounded-xl border border-[var(--border)] bg-black/20 p-4 text-left"
                  >
                    <div className="flex items-center justify-between gap-3">
                      <div className="flex items-center gap-2.5">
                        <span className="flex h-8 w-8 items-center justify-center rounded-lg" style={{ background: `${track.color}22`, color: track.color }}>
                          {track.name.toLowerCase().includes('backend') ? <ServerIcon /> : <Shield size={16} />}
                        </span>
                        <div>
                          <p className="text-[13.5px] font-semibold">{track.name}</p>
                          <p className="text-[11px] muted">{track.skill_count} skills · {formatMinutes(track.study_minutes)} studied</p>
                        </div>
                      </div>
                      <span className="text-lg font-extrabold tracking-tight">{formatPercent(track.overall_progress)}</span>
                    </div>
                    <ProgressBar value={track.overall_progress} className="mt-3" />
                    <div className="mt-2.5 flex items-center justify-between text-[11px] muted">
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
                    className="track-row flex w-full items-start justify-between gap-3 rounded-xl border border-[var(--border)] bg-black/20 p-3 text-left"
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
              <p className="rounded-xl border border-dashed border-[var(--border-strong)] p-4 text-xs leading-relaxed muted">
                No upcoming deadlines in the next 14 days.
              </p>
            )}
          </Card>

          {data.overdue_goals.length > 0 && (
            <Card className="border-rose-400/20">
              <SectionHeading
                title="Overdue goals"
                subtitle="These are incomplete and past their deadline. They stay visible."
                action={<Button size="sm" variant="ghost" onClick={() => navigate('/missed-targets')}>Review <ArrowRight size={14} /></Button>}
              />
              <div className="space-y-2.5">
                {data.overdue_goals.slice(0, 5).map((goal) => (
                  <div key={goal.id} className="flex items-start justify-between gap-3 rounded-xl border border-rose-400/15 bg-rose-400/[0.05] p-3">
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
                  <div key={item.id} className="flex items-start gap-3 rounded-xl border border-[var(--border)] bg-black/20 p-3">
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-amber-400/10 text-amber-300"><Award size={15} /></span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[12.5px] font-semibold">{item.title}</p>
                      <p className="mt-0.5 text-[11px] muted">{item.category} · {formatDate(item.achieved_on)}</p>
                    </div>
                    {item.verified && <Badge tone="green">+{item.xp} XP</Badge>}
                  </div>
                ))}
              </div>
            ) : (
              <p className="rounded-xl border border-dashed border-[var(--border-strong)] p-4 text-xs muted">No achievements yet. Verified completed work earns them automatically.</p>
            )}
          </Card>

          <Card>
            <SectionHeading
              title="This month's money"
              action={<Button size="sm" variant="ghost" onClick={() => navigate('/finance')}>Finance <ArrowRight size={14} /></Button>}
            />
            {data.month.finance.transaction_count ? (
              <div className="space-y-3">
                <div className="flex items-center justify-between text-sm"><span className="muted">Income</span><span className="font-semibold text-emerald-300">{formatCurrency(data.month.finance.income, user?.currency)}</span></div>
                <div className="flex items-center justify-between text-sm"><span className="muted">Expenses</span><span className="font-semibold text-rose-300">{formatCurrency(data.month.finance.expenses, user?.currency)}</span></div>
                <div className="divider !my-2" />
                <div className="flex items-center justify-between text-sm"><span className="font-semibold">Net savings</span><span className="font-bold">{formatCurrency(data.month.finance.savings, user?.currency)}</span></div>
                <div className="flex items-center justify-between text-xs muted"><span>Savings rate</span><span>{formatPercent(data.month.finance.savings_rate, 1)}</span></div>
              </div>
            ) : (
              <p className="rounded-xl border border-dashed border-[var(--border-strong)] p-4 text-xs leading-relaxed muted">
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
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <rect width="20" height="8" x="2" y="2" rx="2" />
      <rect width="20" height="8" x="2" y="14" rx="2" />
      <line x1="6" x2="6.01" y1="6" y2="6" />
      <line x1="6" x2="6.01" y1="18" y2="18" />
    </svg>
  )
}
