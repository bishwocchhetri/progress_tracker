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
  { icon: GraduationCap, title: 'Theory and practice', text: 'Mastery of explanation and independent application measured separately.' },
  { icon: ClipboardCheck, title: 'Practical assessments', text: 'Labs, coding tests and SQL exercises with pass marks.' },
  { icon: FolderKanban, title: 'Projects and evidence', text: 'Milestones, tasks, GitHub links and documentation.' },
  { icon: Wallet, title: 'Finance in NPR & USD', text: 'Income, expenses, budgets, savings and net worth in Nepalese Rupees or US Dollars — with your own categories.' },
  { icon: BarChart3, title: 'Analytics from records', text: 'Study hours, track progress, targets and savings trends.' },
]

const highlights = [
  { icon: Timer, label: 'Focus timer', value: '25 / 50 / 5 min' },
  { icon: Flame, label: 'Streak tracking', value: 'Daily consistency' },
  { icon: Clock3, label: 'Live time', value: 'Always on' },
]

const ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI']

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

      <div className="relative mx-auto grid min-h-dvh max-w-7xl items-center gap-12 px-5 py-10 lg:grid-cols-[1.15fr_0.85fr] lg:px-12">
        {/* Scholarly cover */}
        <div className="hidden lg:block">
          <div className="border-b-2 border-[var(--accent)] pb-7">
            <div className="flex items-center gap-3">
              <div className="brand-mark h-11 w-11 text-2xl" aria-hidden="true">
                <span>P</span>
              </div>
              <div className="flex-1">
                <p className="text-[15px] font-semibold tracking-tight">Progress OS</p>
                <p className="text-[9.5px] font-semibold tracking-[0.18em] text-[var(--faint)]">ACADEMIC EDITION</p>
              </div>
              <LiveClock variant="inline" className="text-[11px]" />
            </div>
          </div>

          <div className="mt-8">
            <p className="eyebrow">A personal progress workspace</p>
            <h1 className="mt-4 max-w-2xl text-5xl font-normal leading-[1.06] tracking-[-0.015em] xl:text-[64px]">
              Learn. Build. Practise.{' '}
              <span className="italic text-[var(--amber)]">Improve.</span>
            </h1>
            <p className="mt-5 max-w-xl text-[14.5px] leading-relaxed muted">
              A quiet, evidence-led system for goals, daily study, learning tracks, assessments, projects and finance. Every number is calculated from records you save — never invented.
            </p>
            <Motivation className="mt-6 max-w-xl" />
          </div>

          <div className="mt-8 grid max-w-2xl gap-0 border-t border-[var(--rule)]">
            {features.map((feature, index) => {
              const Icon = feature.icon
              return (
                <div key={feature.title} className="flex items-start gap-4 border-b border-[var(--rule)] py-3">
                  <span className="mt-0.5 w-6 shrink-0 font-mono text-[11px] text-[var(--faint)]">{ROMAN[index]}</span>
                  <Icon size={15} className="mt-0.5 shrink-0 text-[var(--accent)]" />
                  <div>
                    <p className="text-[13px] font-semibold">{feature.title}</p>
                    <p className="mt-0.5 text-[11.5px] leading-relaxed muted">{feature.text}</p>
                  </div>
                </div>
              )
            })}
          </div>

          <div className="mt-7 flex flex-wrap items-center gap-x-5 gap-y-2 text-[11px] text-[var(--faint)]">
            <span className="inline-flex items-center gap-1.5"><ShieldCheck size={13} className="text-[var(--teal)]" /> JWT protected</span>
            <span className="inline-flex items-center gap-1.5"><CheckCircle2 size={13} className="text-[var(--teal)]" /> PostgreSQL backed</span>
            <span className="inline-flex items-center gap-1.5"><LockKeyhole size={13} className="text-[var(--teal)]" /> Private by account</span>
          </div>
        </div>

        {/* Account panel */}
        <div className="mx-auto w-full max-w-[420px]">
          <div className="mb-6 flex items-center gap-3 lg:hidden">
            <div className="brand-mark h-11 w-11 text-2xl" aria-hidden="true"><span>P</span></div>
            <div>
              <p className="text-[15px] font-semibold tracking-tight">Progress OS</p>
              <p className="text-[9.5px] font-semibold tracking-[0.16em] text-[var(--faint)]">ACADEMIC EDITION</p>
            </div>
          </div>

          <div className="card overflow-hidden p-0 border-t-2 border-t-[var(--accent)]">
            <div className="border-b border-[var(--rule)] p-6 pb-5">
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
              <p className="eyebrow">{mode === 'login' ? 'Access your workspace' : 'Begin a new workspace'}</p>
              <h2 className="mt-1.5 text-[28px] font-normal tracking-tight">
                {mode === 'login' ? 'Welcome back' : 'Create your workspace'}
              </h2>
              <p className="mt-1.5 text-[13px] leading-relaxed muted">
                {mode === 'login'
                  ? 'Sign in and continue where your records left off.'
                  : 'Your account starts empty: create your own subjects, skills and topics as you go.'}
              </p>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4 p-6">
              {error && (
                <div className="notice notice-rose">
                  {error}
                </div>
              )}

              {mode === 'register' && (
                <div>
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

              <Button type="submit" variant="primary" loading={loading} className="mt-2 w-full" icon={!loading ? <ArrowRight size={15} /> : undefined}>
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

            <div className="border-t border-[var(--rule)] bg-[var(--paper-2)] px-6 py-4">
              <p className="text-[11.5px] leading-relaxed text-[var(--faint)]">
                After sign-up, open <span className="font-semibold text-[var(--text-soft)]">Settings → Demo data</span> if you want a clearly labelled sample workspace to explore. Clear it any time before adding your own records.
              </p>
            </div>
          </div>

          <div className="mt-4 grid grid-cols-3 divide-x divide-[var(--rule)] rounded-[var(--radius-sm)] border border-[var(--rule)] bg-[var(--surface)]">
            {highlights.map((item) => {
              const Icon = item.icon
              return (
                <div key={item.label} className="px-2 py-3 text-center">
                  <Icon size={14} className="mx-auto text-[var(--accent)]" />
                  <p className="mt-1.5 text-[10.5px] font-semibold">{item.value}</p>
                  <p className="text-[9px] uppercase tracking-[0.1em] text-[var(--faint)]">{item.label}</p>
                </div>
              )
            })}
          </div>
        </div>
      </div>
    </div>
  )
}
