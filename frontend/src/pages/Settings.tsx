import { useEffect, useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { AlertTriangle, Check, Database, Download, LogOut, Rocket, Save, Settings2, Trash2, UserRound } from 'lucide-react'

import { api } from '../lib/api'
import { useAuth } from '../lib/auth'
import { CURRENCY_OPTIONS, currencyName, normalizeCurrency } from '../lib/format'
import { useToast } from '../lib/toast'
import type { User } from '../lib/types'
import { Badge, Button, Card, ConfirmDialog, Notice, PageHeader, SectionHeading } from '../components/ui'

const dayOptions = [
  { value: 1, label: 'Mon' },
  { value: 2, label: 'Tue' },
  { value: 3, label: 'Wed' },
  { value: 4, label: 'Thu' },
  { value: 5, label: 'Fri' },
  { value: 6, label: 'Sat' },
  { value: 0, label: 'Sun' },
]

const moduleInfo: { key: string; label: string; description: string }[] = [
  { key: 'reading', label: 'Reading tracker', description: 'Books, pages read, completion dates and ratings.' },
  { key: 'english', label: 'English communication', description: 'Speaking and writing practice habits.' },
  { key: 'fitness', label: 'Fitness', description: 'Workout and movement habits.' },
  { key: 'football', label: 'Football', description: 'Football practice and match habits.' },
  { key: 'chess', label: 'Chess', description: 'Puzzles, study and playing habits.' },
  { key: 'habits', label: 'Daily habits', description: 'General daily habit tracking with streaks.' },
  { key: 'milestones', label: 'Personal milestones', description: 'Non-technical goals with dates and evidence.' },
]

const exportEntities: { key: string; label: string }[] = [
  { key: 'goals', label: 'Goals' },
  { key: 'tasks', label: 'Daily tasks' },
  { key: 'sessions', label: 'Study sessions' },
  { key: 'skills', label: 'Skills' },
  { key: 'assessments', label: 'Assessments' },
  { key: 'projects', label: 'Projects' },
  { key: 'transactions', label: 'Finance transactions' },
  { key: 'achievements', label: 'Achievements' },
  { key: 'reviews', label: 'Reviews' },
  { key: 'missed-targets', label: 'Missed targets' },
  { key: 'books', label: 'Books' },
  { key: 'habits', label: 'Habit logs' },
]

const defaultModules: Record<string, boolean> = {
  reading: true,
  english: true,
  fitness: true,
  football: true,
  chess: true,
  habits: true,
  milestones: true,
}

export function SettingsPage() {
  const { user, setUser, refreshUser, logout } = useAuth()
  const navigate = useNavigate()
  const { success, error: toastError } = useToast()
  const [form, setForm] = useState({
    full_name: '',
    daily_study_hours: 4,
    planned_study_days: [0, 1, 2, 3, 4, 5, 6] as number[],
    gamification_enabled: true,
    currency: normalizeCurrency(user?.currency),
    modules: { ...defaultModules } as Record<string, boolean>,
  })
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [confirmAction, setConfirmAction] = useState<'seed' | 'clear' | null>(null)
  const [working, setWorking] = useState(false)
  const [exporting, setExporting] = useState<string | null>(null)

  useEffect(() => {
    if (user) {
      setForm({
        full_name: user.full_name || '',
        daily_study_hours: user.daily_study_hours,
        planned_study_days: user.planned_study_days,
        gamification_enabled: user.gamification_enabled,
        currency: normalizeCurrency(user.currency),
        modules: { ...defaultModules, ...(user.modules || {}) },
      })
    }
  }, [user])

  const toggleDay = (day: number) => {
    setForm((current) => ({
      ...current,
      planned_study_days: current.planned_study_days.includes(day)
        ? current.planned_study_days.filter((value) => value !== day)
        : [...current.planned_study_days, day].sort((a, b) => a - b),
    }))
  }

  const save = async (event: FormEvent) => {
    event.preventDefault()
    setError(null)
    if (!form.planned_study_days.length) {
      setError('Choose at least one planned study day.')
      return
    }
    if (form.daily_study_hours <= 0 || form.daily_study_hours > 24) {
      setError('Daily study hours must be between 0 and 24.')
      return
    }
    setSaving(true)
    try {
      const updated = await api.put<User>('/settings', {
        full_name: form.full_name.trim(),
        daily_study_hours: Number(form.daily_study_hours),
        planned_study_days: form.planned_study_days,
        gamification_enabled: form.gamification_enabled,
        currency: form.currency,
        modules: form.modules,
      })
      setUser(updated)
      success('Settings saved.')
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Could not save settings.'
      setError(message)
      toastError(message)
    } finally {
      setSaving(false)
    }
  }

  const runConfirm = async () => {
    if (!confirmAction) return
    setWorking(true)
    try {
      if (confirmAction === 'seed') {
        const result = await api.post<{ message: string }>('/demo/seed')
        success(result.message || 'Demo data loaded. It is clearly labelled and can be cleared here.')
      } else {
        const result = await api.del<{ message: string }>('/demo/clear')
        success(result.message || 'All records cleared.')
      }
      setConfirmAction(null)
      await refreshUser()
    } catch (err) {
      toastError(err instanceof Error ? err.message : 'Action failed.')
    } finally {
      setWorking(false)
    }
  }

  const exportCsv = async (key: string, label: string) => {
    setExporting(key)
    try {
      await api.download(`/export/${key}`, `personal-progress-${key}.csv`)
      success(`${label} exported to CSV.`)
    } catch (err) {
      toastError(err instanceof Error ? err.message : 'Export failed.')
    } finally {
      setExporting(null)
    }
  }

  const weeklyTarget = Number(form.daily_study_hours || 0) * form.planned_study_days.length

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Workspace"
        title="Settings"
        subtitle="Change your daily study schedule, enable or disable personal-development modules, control gamification, export data and manage clearly labelled demo data."
        actions={<Button variant="primary" type="submit" form="settings-form" loading={saving} icon={<Save size={15} />}>Save settings</Button>}
      />

      <form id="settings-form" onSubmit={save} className="space-y-5">
        {error && <div className="rounded-xl border border-rose-400/30 bg-rose-400/10 px-4 py-3 text-xs text-rose-200">{error}</div>}

        <div className="grid gap-5 lg:grid-cols-2">
          <Card>
            <SectionHeading title="Profile" subtitle="Your account details. Email is your login and cannot be changed here." />
            <div className="space-y-4">
              <div>
                <label className="label" htmlFor="settings-name">Full name</label>
                <input id="settings-name" className="input" value={form.full_name} onChange={(event) => setForm((current) => ({ ...current, full_name: event.target.value }))} placeholder="Your name" />
              </div>
              <div>
                <label className="label" htmlFor="settings-email">Email</label>
                <input id="settings-email" className="input opacity-70" value={user?.email || ''} readOnly />
              </div>
              <div>
                <label className="label" htmlFor="settings-currency">Currency</label>
                <select
                  id="settings-currency"
                  className="select"
                  value={form.currency}
                  onChange={(event) => setForm((current) => ({ ...current, currency: normalizeCurrency(event.target.value) }))}
                >
                  {CURRENCY_OPTIONS.map((option) => (
                    <option key={option.code} value={option.code}>{option.label}</option>
                  ))}
                </select>
                <p className="mt-1 text-[11px] leading-snug text-[var(--faint)]">
                  Finance records, dashboards and charts display in {currencyName(form.currency)} ({form.currency}). Amounts are shown as entered — switching currency does not convert old records.
                </p>
              </div>
            </div>
          </Card>

          <Card>
            <SectionHeading title="Study schedule" subtitle="This controls the daily target in the planner and the study-consistency calculation." />
            <div className="space-y-4">
              <div>
                <label className="label" htmlFor="settings-hours">Available study hours per day</label>
                <input id="settings-hours" className="input" type="number" min="0.5" max="24" step="0.25" value={form.daily_study_hours} onChange={(event) => setForm((current) => ({ ...current, daily_study_hours: Number(event.target.value) }))} />
                <p className="mt-1 text-[11px] text-[var(--faint)]">Default is 4 hours. Set what you can realistically protect each study day.</p>
              </div>
              <div>
                <label className="label">Planned study days</label>
                <div className="flex flex-wrap gap-2">
                  {dayOptions.map((day) => {
                    const active = form.planned_study_days.includes(day.value)
                    return (
                      <button key={day.value} type="button" onClick={() => toggleDay(day.value)} className={`flex min-w-[54px] items-center justify-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold transition ${active ? 'border-indigo-400/40 bg-indigo-400/15 text-[#c7ceff]' : 'border-[var(--border)] bg-black/20 text-[var(--muted)] hover:border-[var(--border-strong)]'}`}>
                        {active && <Check size={12} />}{day.label}
                      </button>
                    )
                  })}
                </div>
              </div>
              <div className="rounded-xl border border-[var(--border)] bg-black/20 p-3.5 text-xs">
                <span className="muted">Planned weekly study target: </span>
                <strong>{weeklyTarget.toFixed(2)} hours</strong>
                <span className="muted"> ({form.planned_study_days.length} days × {Number(form.daily_study_hours || 0)}h)</span>
              </div>
            </div>
          </Card>
        </div>

        <Card>
          <SectionHeading title="Personal development modules" subtitle="Turn optional modules on or off. Disabled modules hide their habits and pages without deleting any records." />
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {moduleInfo.map((module) => {
              const enabled = form.modules[module.key] !== false
              return (
                <label key={module.key} className={`flex cursor-pointer items-start gap-3 rounded-xl border p-3.5 transition ${enabled ? 'border-[var(--border-strong)] bg-black/25' : 'border-[var(--border)] bg-black/10 opacity-70'}`}>
                  <input type="checkbox" className="checkbox mt-0.5" checked={enabled} onChange={(event) => setForm((current) => ({ ...current, modules: { ...current.modules, [module.key]: event.target.checked } }))} />
                  <span>
                    <span className="block text-[13px] font-semibold">{module.label}</span>
                    <span className="mt-0.5 block text-[11px] leading-snug text-[var(--faint)]">{module.description}</span>
                  </span>
                </label>
              )
            })}
          </div>
        </Card>

        <Card>
          <SectionHeading title="Gamification" subtitle="XP and levels are optional. Achievements are still recorded when gamification is off." />
          <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-[var(--border-strong)] bg-black/25 p-3.5">
            <input type="checkbox" className="checkbox mt-0.5" checked={form.gamification_enabled} onChange={(event) => setForm((current) => ({ ...current, gamification_enabled: event.target.checked }))} />
            <span>
              <span className="block text-[13px] font-semibold">Show XP, level and streak progress</span>
              <span className="mt-0.5 block text-[11px] leading-snug text-[var(--faint)]">XP comes only from verified completed activities. Manual achievements add no XP until you verify their evidence.</span>
            </span>
          </label>
        </Card>

        <div className="flex justify-end">
          <Button variant="primary" type="submit" loading={saving} icon={<Save size={15} />}>Save settings</Button>
        </div>
      </form>

      <div className="grid gap-5 lg:grid-cols-2">
        <Card>
          <SectionHeading title="Demo data" subtitle="Demo records are clearly labelled everywhere. They exist only to help you explore the screens." />
          <div className="space-y-3">
            {user?.demo_data_loaded ? (
              <Notice tone="amber">
                Demo data is currently loaded. A banner appears on every page. Clear it before you start using the workspace for your own progress.
              </Notice>
            ) : (
              <Notice tone="accent">
                No demo data is loaded. Every screen shows only what you record. You can load demo data to preview charts and dashboards.
              </Notice>
            )}
            <div className="flex flex-wrap gap-2">
              <Button variant="secondary" icon={<Rocket size={15} />} disabled={Boolean(user?.demo_data_loaded)} onClick={() => setConfirmAction('seed')}>Load demo data</Button>
              <Button variant="danger" icon={<Trash2 size={15} />} onClick={() => setConfirmAction('clear')}>Clear all data</Button>
            </div>
            <p className="text-[11px] leading-relaxed text-[var(--faint)]">
              “Load demo data” fails if demo data is already loaded. “Clear all data” deletes every goal, task, session, skill, subject, assessment, project, achievement, transaction, habit, book, milestone and review in your account. It then restores the editable assessment types and finance categories.
            </p>
          </div>
        </Card>

        <Card>
          <SectionHeading title="Export your data" subtitle="Download CSV files. Each export contains only your own records." />
          <div className="grid gap-2 sm:grid-cols-2">
            {exportEntities.map((entity) => (
              <Button key={entity.key} variant="secondary" size="sm" loading={exporting === entity.key} icon={<Download size={13} />} onClick={() => exportCsv(entity.key, entity.label)} className="justify-start">
                {entity.label}
              </Button>
            ))}
          </div>
        </Card>
      </div>

      <Card>
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white/5 text-[var(--muted)]"><UserRound size={19} /></span>
            <div>
              <p className="text-sm font-semibold">Signed in as {user?.email}</p>
              <p className="mt-1 text-xs muted">Data is isolated per account with JWT authentication on every API request.</p>
            </div>
          </div>
          <Button variant="secondary" icon={<LogOut size={15} />} onClick={async () => { await logout(); navigate('/login', { replace: true }) }}>Log out</Button>
        </div>
      </Card>

      <div className="flex flex-wrap items-center gap-2 text-[11px] text-[var(--faint)]">
        <Settings2 size={13} /> <span>Personal Progress OS v1.0</span>
        <span className="opacity-40">·</span>
        <Database size={13} /> <span>PostgreSQL + FastAPI + React</span>
        <span className="opacity-40">·</span>
        <AlertTriangle size={13} /> <span>Never hide missed targets</span>
      </div>

      <ConfirmDialog
        open={Boolean(confirmAction)}
        title={confirmAction === 'seed' ? 'Load clearly labelled demo data?' : 'Clear all data?'}
        message={
          confirmAction === 'seed'
            ? 'This adds sample tracks, tasks, sessions, goals, assessments, projects, finance records, habits and reviews relative to today. Every page shows a “Demo data loaded” label. You can clear it later.'
            : 'This permanently deletes every record in your account (subjects, skills, topics, goals, tasks, sessions, projects, achievements, transactions and more). Assessment types and finance categories are restored. It cannot be undone. Export your data first if you need a copy.'
        }
        confirmLabel={confirmAction === 'seed' ? 'Load demo data' : 'Clear all data'}
        danger={confirmAction === 'clear'}
        loading={working}
        onConfirm={runConfirm}
        onCancel={() => setConfirmAction(null)}
      />
    </div>
  )
}
