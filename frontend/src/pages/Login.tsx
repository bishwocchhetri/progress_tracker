import { useState, type FormEvent } from 'react'
import { Navigate, useLocation, useNavigate } from 'react-router-dom'
import {
  ArrowRight,
  BarChart3,
  CheckCircle2,
  ClipboardCheck,
  Clock3,
  Flame,
  FolderKanban,
  GraduationCap,
  LockKeyhole,
  ShieldCheck,
  Sparkles,
  Target,
  Timer,
  Wallet,
} from 'lucide-react'

import { useAuth } from '../lib/auth'
import { LiveClock } from '../components/LiveClock'
import { Motivation } from '../components/Motivation'
import { Button } from '../components/ui'

const features = [
  { icon: Target, title: 'Goals that roll up', text: 'Yearly → monthly → weekly → daily, with real completion numbers.' },
  { icon: GraduationCap, title: 'Two learning tracks', text: 'Theory and practical mastery measured separately.' },
  { icon: ClipboardCheck, title: 'Practical assessments', text: 'Labs, coding tests and SQL exercises with pass marks.' },
  { icon: FolderKanban, title: 'Projects and evidence', text: 'Milestones, tasks, GitHub links and documentation.' },
  { icon: Wallet, title: 'Finance in INR', text: 'Income, expenses, budgets, savings and net worth.' },
  { icon: BarChart3, title: 'Analytics from real records', text: 'Study hours, track progress, targets and savings trends.' },
]

const highlights = [
  { icon: Timer, label: 'Focus timer', value: '25 / 50 / 5 min' },
  { icon: Flame, label: 'Streak tracking', value: 'Daily consistency' },
  { icon: Clock3, label: 'Live time', value: 'Always on' },
]

export function Login() {
  const { user, login, register } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const [mode, setMode] = useState<'login' | 'register'>('login')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [fullName, setFullName] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)

  if (user) return <Navigate to="/" replace />

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault()
    setError(null)
    if (!email.trim() || !password) {
      setError('Enter your email and password.')
      return
    }
    if (mode === 'register' && password.length < 8) {
      setError('Password must be at least 8 characters.')
      return
    }
    setLoading(true)
    try {
      if (mode === 'login') await login(email.trim(), password)
      else await register(email.trim(), password, fullName.trim())
      const from = (location.state as { from?: string } | null)?.from
      navigate(from && from !== '/login' ? from : '/', { replace: true })
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not sign in. Try again.')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="login-shell relative min-h-dvh overflow-hidden">
      <div className="login-grid-decor pointer-events-none absolute inset-0" aria-hidden="true" />

      <div className="relative mx-auto grid min-h-dvh max-w-7xl items-center gap-10 px-5 py-10 lg:grid-cols-[1.12fr_0.88fr] lg:px-10">
        <div className="hidden lg:block">
          <div className="login-hero-anim">
            <div className="mb-7 flex items-center gap-3">
              <div className="brand-mark h-12 w-12 text-xl" aria-hidden="true">
                <span>P</span>
              </div>
              <div>
                <p className="text-base font-extrabold tracking-tight">Progress Tracker</p>
                <p className="text-[10px] font-bold tracking-[0.18em] text-[var(--faint)]">PERSONAL PROGRESS OS</p>
              </div>
              <span className="ml-2 inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/[0.04] px-3 py-1.5 text-[10.5px] font-semibold uppercase tracking-[0.14em] text-[var(--muted)]">
                <span className="clock-live-dot" />
                <LiveClock variant="inline" className="text-[11px]" />
              </span>
            </div>

            <div className="mb-5 inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/[0.04] px-3.5 py-1.5 text-[11px] font-semibold uppercase tracking-[0.14em] text-[var(--muted)]">
              <Sparkles size={13} className="text-amber-300" />
              Your personal operating system
            </div>
            <h1 className="max-w-2xl text-5xl font-extrabold leading-[1.03] tracking-[-0.045em] xl:text-[64px]">
              Learn. Build. Practise.{' '}
              <span className="text-gradient-animated">Improve.</span>
            </h1>
            <p className="mt-6 max-w-xl text-base leading-relaxed text-[var(--muted)]">
              One calm, motivating workspace for your goals, daily study, backend engineering, ethical hacking, assessments, projects, achievements and money — measured from real records, not guesses.
            </p>

            <Motivation className="mt-7 max-w-xl" />
          </div>

          <div className="feature-grid mt-8 grid max-w-2xl gap-3 sm:grid-cols-2">
            {features.map((feature) => {
              const Icon = feature.icon
              return (
                <div key={feature.title} className="feature-tile card-soft flex items-start gap-3 p-4">
                  <div className="feature-icon flex h-9 w-9 shrink-0 items-center justify-center rounded-xl">
                    <Icon size={17} />
                  </div>
                  <div>
                    <p className="text-[13px] font-semibold">{feature.title}</p>
                    <p className="mt-1 text-[11.5px] leading-relaxed text-[var(--faint)]">{feature.text}</p>
                  </div>
                </div>
              )
            })}
          </div>

          <div className="mt-8 flex flex-wrap items-center gap-x-5 gap-y-2 text-[11.5px] text-[var(--faint)]">
            <span className="inline-flex items-center gap-1.5"><ShieldCheck size={14} className="text-teal-400" /> JWT protected</span>
            <span className="inline-flex items-center gap-1.5"><CheckCircle2 size={14} className="text-teal-400" /> PostgreSQL backed</span>
            <span className="inline-flex items-center gap-1.5"><LockKeyhole size={14} className="text-teal-400" /> Private by account</span>
          </div>
        </div>

        <div className="mx-auto w-full max-w-md login-card-anim">
          <div className="mb-6 flex items-center gap-3 lg:hidden">
            <div className="brand-mark h-11 w-11 text-lg" aria-hidden="true"><span>P</span></div>
            <div>
              <p className="text-base font-extrabold tracking-tight">Progress Tracker</p>
              <p className="text-[10px] font-bold tracking-[0.16em] text-[var(--faint)]">LEARN. BUILD. PRACTISE. IMPROVE.</p>
            </div>
          </div>

          <div className="card auth-card overflow-hidden p-0">
            <div className="auth-glow" aria-hidden="true" />
            <div className="relative border-b border-[var(--border)] p-6 pb-5">
              <div className="auth-mode-tabs mb-5">
                <button
                  type="button"
                  className={`auth-mode-tab ${mode === 'login' ? 'active' : ''}`}
                  onClick={() => { setMode('login'); setError(null) }}
                >
                  Sign in
                </button>
                <button
                  type="button"
                  className={`auth-mode-tab ${mode === 'register' ? 'active' : ''}`}
                  onClick={() => { setMode('register'); setError(null) }}
                >
                  Create account
                </button>
              </div>
              <h2 className="text-2xl font-extrabold tracking-tight">{mode === 'login' ? 'Welcome back' : 'Create your workspace'}</h2>
              <p className="mt-1.5 text-sm leading-relaxed muted">
                {mode === 'login'
                  ? 'Sign in and keep the streak alive.'
                  : 'Your account starts empty: create your own subjects, skills and topics as you go.'}
              </p>
            </div>

            <form onSubmit={handleSubmit} className="relative space-y-4 p-6">
              {error && (
                <div className="rounded-xl border border-rose-400/30 bg-rose-400/10 px-3.5 py-2.5 text-xs leading-relaxed text-rose-200">
                  {error}
                </div>
              )}

              {mode === 'register' && (
                <div className="field-anim">
                  <label className="label" htmlFor="full-name">Full name</label>
                  <input
                    id="full-name"
                    className="input"
                    type="text"
                    autoComplete="name"
                    placeholder="Your name"
                    value={fullName}
                    onChange={(event) => setFullName(event.target.value)}
                  />
                </div>
              )}

              <div>
                <label className="label" htmlFor="email">Email</label>
                <input
                  id="email"
                  className="input"
                  type="email"
                  autoComplete="email"
                  placeholder="you@example.com"
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  required
                />
              </div>

              <div>
                <label className="label" htmlFor="password">Password</label>
                <input
                  id="password"
                  className="input"
                  type="password"
                  autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                  placeholder={mode === 'login' ? 'Your password' : 'At least 8 characters'}
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  required
                  minLength={mode === 'register' ? 8 : undefined}
                />
              </div>

              <Button type="submit" variant="primary" loading={loading} className="mt-2 w-full" icon={!loading ? <ArrowRight size={16} /> : undefined}>
                {mode === 'login' ? 'Sign in' : 'Create account'}
              </Button>

              <p className="text-center text-xs muted">
                {mode === 'login' ? 'New here?' : 'Already have an account?'}{' '}
                <button
                  type="button"
                  className="link"
                  onClick={() => {
                    setMode(mode === 'login' ? 'register' : 'login')
                    setError(null)
                  }}
                >
                  {mode === 'login' ? 'Create an account' : 'Sign in instead'}
                </button>
              </p>
            </form>

            <div className="relative border-t border-[var(--border)] bg-black/15 px-6 py-4">
              <p className="text-[11.5px] leading-relaxed text-[var(--faint)]">
                After sign-up, open <span className="font-semibold text-soft">Settings → Demo data</span> if you want a clearly labelled sample workspace to explore. Clear it any time before adding your own records.
              </p>
            </div>
          </div>

          <div className="login-highlights mt-4 grid grid-cols-3 gap-2">
            {highlights.map((item) => {
              const Icon = item.icon
              return (
                <div key={item.label} className="rounded-xl border border-[var(--border)] bg-white/[0.025] px-3 py-2.5 text-center">
                  <Icon size={15} className="mx-auto text-[#b8c0ff]" />
                  <p className="mt-1.5 text-[10.5px] font-bold">{item.value}</p>
                  <p className="text-[9.5px] uppercase tracking-[0.1em] text-[var(--faint)]">{item.label}</p>
                </div>
              )
            })}
          </div>
        </div>
      </div>
    </div>
  )
}
