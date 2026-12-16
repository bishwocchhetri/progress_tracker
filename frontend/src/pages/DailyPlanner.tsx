import { useMemo, useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  CalendarCheck,
  CalendarClock,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock3,
  Edit3,
  FileText,
  Plus,
  RotateCcw,
  Settings2,
  Timer,
  Trash2,
  XCircle,
} from 'lucide-react'

import { api } from '../lib/api'
import { useAuth } from '../lib/auth'
import { useToast } from '../lib/toast'
import { addDaysISO, formatMinutes, formatPercent, formatShortDate, formatWeekday, statusLabel, statusTone, todayISO } from '../lib/format'
import { useFetch } from '../lib/hooks'
import type { DailyTask, Goal, Priority, Skill, StudySession, Track } from '../lib/types'
import { EntityForm, type FieldDef } from '../components/EntityForm'
import { Badge, Button, Card, ConfirmDialog, EmptyState, ErrorState, LoadingState, Modal, PageHeader, ProgressBar, SectionHeading, StatCard } from '../components/ui'

interface PlannerData {
  tasks: DailyTask[]
  sessions: StudySession[]
  tracks: Track[]
  skills: Skill[]
  goals: Goal[]
}

type TaskAction = 'partial' | 'reschedule' | 'miss' | null

export function DailyPlanner() {
  const { user } = useAuth()
  const { success, error: toastError } = useToast()
  const navigate = useNavigate()
  const [selectedDate, setSelectedDate] = useState(todayISO())
  const [taskModal, setTaskModal] = useState<{ open: boolean; editing: DailyTask | null }>({ open: false, editing: null })
  const [sessionModal, setSessionModal] = useState<{ open: boolean; editing: StudySession | null }>({ open: false, editing: null })
  const [actionState, setActionState] = useState<{ task: DailyTask; action: TaskAction } | null>(null)
  const [deleteState, setDeleteState] = useState<{ type: 'task' | 'session'; id: number; title: string } | null>(null)
  const [deleting, setDeleting] = useState(false)

  const { data, loading, error, refetch, setData } = useFetch<PlannerData>(async () => {
    const [tasks, sessions, tracks, skills, goals] = await Promise.all([
      api.get<DailyTask[]>(`/tasks?date_from=${selectedDate}&date_to=${selectedDate}`),
      api.get<StudySession[]>(`/sessions?date_from=${selectedDate}&date_to=${selectedDate}`),
      api.get<Track[]>('/tracks'),
      api.get<Skill[]>('/skills'),
      api.get<Goal[]>('/goals?level=weekly'),
    ])
    return { tasks, sessions, tracks, skills, goals }
  }, [selectedDate])

  const taskFields: FieldDef[] = useMemo(() => {
    const tracks = data?.tracks || []
    const skills = data?.skills || []
    const goals = data?.goals || []
    const fields: FieldDef[] = [
      { name: 'title', label: 'Task title', type: 'text', required: true, full: true, placeholder: 'e.g. Build JWT login endpoint' },
      { name: 'description', label: 'Description', type: 'textarea', rows: 2, placeholder: 'What exactly will you do?' },
      { name: 'task_date', label: 'Date', type: 'date', required: true },
      { name: 'planned_minutes', label: 'Planned minutes', type: 'number', required: true, min: 1, max: 1440, step: 1 },
      { name: 'goal_id', label: 'Weekly goal', type: 'select', allowEmpty: true, options: goals.map((g) => ({ label: g.title, value: g.id })), help: 'Link this task to a weekly goal.' },
      { name: 'track_id', label: 'Learning track', type: 'select', allowEmpty: true, options: tracks.map((t) => ({ label: t.name, value: t.id })) },
      { name: 'skill_id', label: 'Skill', type: 'select', allowEmpty: true, options: skills.map((s) => ({ label: `${s.track_name || 'No track'} · ${s.name}`, value: s.id })), help: 'If track is empty, the skill’s track is used.' },
      { name: 'priority', label: 'Priority', type: 'select', options: ['low', 'medium', 'high', 'critical'].map((p) => ({ label: statusLabel(p), value: p })) },
      { name: 'status', label: 'Status', type: 'select', options: ['pending', 'completed', 'partial', 'missed'].map((s) => ({ label: statusLabel(s), value: s })) },
      { name: 'actual_minutes', label: 'Actual minutes', type: 'number', min: 0, max: 1440, step: 1, help: 'Completed tasks use planned minutes when this is 0. Partial work needs actual minutes.' },
      { name: 'missed_reason', label: 'Reason if missed', type: 'textarea', rows: 2, placeholder: 'Only needed if the task was missed.' },
      { name: 'notes', label: 'Notes', type: 'textarea', rows: 2 },
      { name: 'evidence', label: 'Evidence', type: 'textarea', rows: 2, placeholder: 'Git commit, lab output, notes, link…' },
    ]
    return fields
  }, [data])

  const sessionFields: FieldDef[] = useMemo(() => {
    const tracks = data?.tracks || []
    const skills = data?.skills || []
    return [
      { name: 'session_date', label: 'Date', type: 'date', required: true },
      { name: 'actual_minutes', label: 'Actual minutes', type: 'number', required: true, min: 1, max: 1440, step: 1 },
      { name: 'planned_minutes', label: 'Planned minutes', type: 'number', min: 0, max: 1440, step: 1 },
      { name: 'track_id', label: 'Learning track', type: 'select', allowEmpty: true, options: tracks.map((t) => ({ label: t.name, value: t.id })) },
      { name: 'skill_id', label: 'Skill', type: 'select', allowEmpty: true, options: skills.map((s) => ({ label: `${s.track_name || 'No track'} · ${s.name}`, value: s.id })) },
      { name: 'notes', label: 'Notes', type: 'textarea', rows: 2, placeholder: 'What did you study or practise?' },
    ]
  }, [data])

  const tasks = data?.tasks || []
  const sessions = data?.sessions || []
  const manualSessions = sessions.filter((s) => s.source === 'manual')
  const plannedMinutes = tasks.reduce((sum, task) => sum + task.planned_minutes, 0)
  const actualMinutes = sessions.reduce((sum, session) => sum + session.actual_minutes, 0)
  const completed = tasks.filter((task) => task.status === 'completed').length
  const partial = tasks.filter((task) => task.status === 'partial').length
  const missed = tasks.filter((task) => task.status === 'missed').length
  const pending = tasks.filter((task) => task.status === 'pending').length
  const remaining = pending + partial
  const credits = tasks.reduce((sum, task) => sum + task.completion_credit, 0)
  const achievement = tasks.length ? Math.round((credits / tasks.length) * 1000) / 10 : null
  const targetMinutes = (user?.daily_study_hours || 4) * 60

  const trackMinutes = useMemo(() => {
    const map = new Map<string, { name: string; minutes: number; color: string }>()
    for (const session of sessions) {
      const key = session.track_name || 'Unassigned'
      const existing = map.get(key)
      const track = data?.tracks.find((t) => t.id === session.track_id)
      if (existing) existing.minutes += session.actual_minutes
      else map.set(key, { name: key, minutes: session.actual_minutes, color: track?.color || '#64748b' })
    }
    return Array.from(map.values())
  }, [sessions, data])

  const backendMinutes = trackMinutes.filter((t) => t.name.toLowerCase().includes('backend')).reduce((sum, t) => sum + t.minutes, 0)
  const cyberMinutes = trackMinutes
    .filter((t) => ['hack', 'cyber', 'security', 'ethical'].some((word) => t.name.toLowerCase().includes(word)))
    .reduce((sum, t) => sum + t.minutes, 0)

  const sortedTasks = [...tasks].sort((a, b) => {
    const order: Record<string, number> = { pending: 0, partial: 1, missed: 2, completed: 3 }
    return (order[a.status] ?? 9) - (order[b.status] ?? 9) || b.priority.localeCompare(a.priority)
  })

  const saveTask = async (values: Record<string, unknown>) => {
    if (taskModal.editing) {
      await api.put(`/tasks/${taskModal.editing.id}`, values)
      success('Task updated.')
    } else {
      await api.post('/tasks', values)
      success('Task added to the planner.')
    }
    setTaskModal({ open: false, editing: null })
    await refetch()
  }

  const saveSession = async (values: Record<string, unknown>) => {
    if (sessionModal.editing) {
      await api.put(`/sessions/${sessionModal.editing.id}`, values)
      success('Study session updated.')
    } else {
      await api.post('/sessions', values)
      success('Study session logged.')
    }
    setSessionModal({ open: false, editing: null })
    await refetch()
  }

  const quickUpdate = async (task: DailyTask, payload: Record<string, unknown>, message: string) => {
    try {
      await api.put(`/tasks/${task.id}`, payload)
      success(message)
      await refetch()
    } catch (err) {
      toastError(err instanceof Error ? err.message : 'Could not update task.')
    }
  }

  const confirmDelete = async () => {
    if (!deleteState) return
    setDeleting(true)
    try {
      if (deleteState.type === 'task') await api.del(`/tasks/${deleteState.id}`)
      else await api.del(`/sessions/${deleteState.id}`)
      success(deleteState.type === 'task' ? 'Task deleted.' : 'Study session deleted.')
      setDeleteState(null)
      await refetch()
    } catch (err) {
      toastError(err instanceof Error ? err.message : 'Could not delete.')
    } finally {
      setDeleting(false)
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Daily execution"
        title="Daily Planner"
        subtitle={`Plan your study day, record what actually happened, and keep partial work honest. Daily target: ${user?.daily_study_hours || 4} hours.`}
        actions={
          <>
            <Button variant="ghost" icon={<Settings2 size={15} />} onClick={() => navigate('/settings')}>Change daily schedule</Button>
            <Button variant="secondary" icon={<Timer size={15} />} onClick={() => setSessionModal({ open: true, editing: null })}>Log study session</Button>
            <Button variant="primary" icon={<Plus size={16} />} onClick={() => setTaskModal({ open: true, editing: null })}>Add task</Button>
          </>
        }
      />

      <Card className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3">
          <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-[var(--accent-soft)] text-[#b8c0ff]"><CalendarCheck size={20} /></span>
          <div>
            <p className="text-lg font-bold tracking-tight">{formatWeekday(selectedDate)}</p>
            <p className="text-xs muted">{selectedDate === todayISO() ? 'Today' : formatShortDate(selectedDate)} · {tasks.length} planned {tasks.length === 1 ? 'task' : 'tasks'}</p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="secondary" size="icon" onClick={() => setSelectedDate(addDaysISO(selectedDate, -1))} aria-label="Previous day"><ChevronLeft size={17} /></Button>
          <input className="input !w-auto" type="date" value={selectedDate} onChange={(event) => setSelectedDate(event.target.value || todayISO())} aria-label="Choose date" />
          <Button variant="secondary" size="icon" onClick={() => setSelectedDate(addDaysISO(selectedDate, 1))} aria-label="Next day"><ChevronRight size={17} /></Button>
          <Button variant="secondary" size="sm" onClick={() => setSelectedDate(todayISO())}>Today</Button>
        </div>
      </Card>

      {loading && <LoadingState cards={4} rows={3} label="Loading planner" />}
      {error && <ErrorState message={error} onRetry={refetch} />}

      {!loading && !error && data && (
        <>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <StatCard label="Today's planned hours" value={`${(plannedMinutes / 60).toFixed(2)}h`} hint={`${tasks.length} tasks · ${pending} pending · ${partial} partial`} icon={<CalendarClock size={19} />} tone="accent" />
            <StatCard label="Today's actual hours" value={`${(actualMinutes / 60).toFixed(2)}h`} hint={`Includes ${manualSessions.length} manual study ${manualSessions.length === 1 ? 'session' : 'sessions'}`} icon={<Clock3 size={19} />} tone="teal" progress={targetMinutes ? (actualMinutes / targetMinutes) * 100 : 0} />
            <StatCard label="Daily achievement" value={formatPercent(achievement)} hint={`${completed} complete · ${partial} partial · ${remaining} remaining`} icon={<Check size={19} />} tone="green" progress={achievement ?? 0} />
            <StatCard label="Tasks remaining" value={remaining} hint={`${missed} missed · ${tasks.length} total tasks`} icon={<RotateCcw size={19} />} tone={missed ? 'rose' : 'violet'} />
          </div>

          <div className="grid gap-4 lg:grid-cols-3">
            <Card className="lg:col-span-2">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--faint)]">Daily target progress</p>
                  <p className="mt-1 text-xl font-extrabold">{formatMinutes(actualMinutes)} <span className="text-sm font-medium muted">of {formatMinutes(targetMinutes)} target</span></p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <Badge tone="accent">Backend {formatMinutes(backendMinutes)}</Badge>
                  <Badge tone="teal">Cybersecurity {formatMinutes(cyberMinutes)}</Badge>
                </div>
              </div>
              <ProgressBar value={targetMinutes ? (actualMinutes / targetMinutes) * 100 : 0} className="mt-4 !h-2.5" />
              {trackMinutes.length > 0 && (
                <div className="mt-4 grid gap-2 sm:grid-cols-2">
                  {trackMinutes.map((row) => (
                    <div key={row.name} className="flex items-center justify-between rounded-lg border border-[var(--border)] bg-black/20 px-3 py-2 text-xs">
                      <span className="flex items-center gap-2"><span className="h-2 w-2 rounded-full" style={{ background: row.color }} />{row.name}</span>
                      <span className="font-semibold">{formatMinutes(row.minutes)}</span>
                    </div>
                  ))}
                </div>
              )}
            </Card>
            <Card>
              <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--faint)]">How completion is calculated</p>
              <p className="mt-2 text-sm font-semibold">Completed credits ÷ planned tasks × 100</p>
              <p className="mt-2 text-xs leading-relaxed muted">
                A completed task earns 1 credit. Partial work earns actual ÷ planned minutes. Missed and pending tasks earn 0 credits. Partial completion is always tracked separately.
              </p>
            </Card>
          </div>

          <div className="grid gap-5 xl:grid-cols-[1.4fr_0.6fr]">
            <div className="space-y-4">
              <SectionHeading
                title="Tasks for this day"
                subtitle="Complete, part-complete, reschedule or mark a task missed. Each action is saved to the database."
                action={<Button size="sm" variant="primary" icon={<Plus size={14} />} onClick={() => setTaskModal({ open: true, editing: null })}>Add task</Button>}
              />
              {sortedTasks.length === 0 ? (
                <EmptyState
                  icon={<CalendarCheck size={22} />}
                  title="No tasks planned for this day"
                  description="Add a task with a skill, learning track and planned minutes. You can split it later if you only finish part of it."
                  action={<Button variant="primary" icon={<Plus size={15} />} onClick={() => setTaskModal({ open: true, editing: null })}>Add first task</Button>}
                />
              ) : (
                <div className="space-y-3">
                  {sortedTasks.map((task) => {
                    const effectiveStatus = task.status === 'pending' && task.was_rescheduled ? 'rescheduled' : task.status
                    return (
                      <Card key={task.id} className={`card-hover ${task.status === 'completed' ? 'opacity-80' : ''}`}>
                        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <h3 className={`text-[14px] font-semibold ${task.status === 'completed' ? 'line-through decoration-white/25' : ''}`}>{task.title}</h3>
                              <Badge tone={statusTone(effectiveStatus)}>{statusLabel(effectiveStatus)}</Badge>
                              <Badge tone={task.priority === 'high' || task.priority === 'critical' ? 'amber' : 'neutral'}>{statusLabel(task.priority)}</Badge>
                            </div>
                            {task.description && <p className="mt-1.5 text-xs leading-relaxed muted">{task.description}</p>}
                            <div className="mt-2.5 flex flex-wrap items-center gap-2">
                              {task.track_name && <span className="chip"><span className="h-1.5 w-1.5 rounded-full bg-[var(--accent)]" />{task.track_name}</span>}
                              {task.skill_name && <span className="chip">{task.skill_name}</span>}
                              {task.goal_title && <span className="chip">Goal: {task.goal_title}</span>}
                              {task.rescheduled_from && <span className="chip">Moved from {formatShortDate(task.rescheduled_from)}</span>}
                            </div>
                            {task.missed_reason && <p className="mt-2 text-[11.5px] text-rose-200/80">Missed reason: {task.missed_reason}</p>}
                            {task.reschedule_reason && <p className="mt-1 text-[11.5px] text-amber-200/80">Reschedule reason: {task.reschedule_reason}</p>}
                            {task.notes && <p className="mt-1 text-[11.5px] text-[var(--faint)]">Notes: {task.notes}</p>}
                            {task.evidence && <p className="mt-1 text-[11.5px] text-[var(--faint)]">Evidence: {task.evidence}</p>}
                          </div>
                          <div className="shrink-0 text-left sm:text-right">
                            <p className="text-sm font-bold">{formatMinutes(task.actual_minutes)} <span className="text-xs font-medium muted">/ {formatMinutes(task.planned_minutes)}</span></p>
                            <p className="mt-0.5 text-[11px] muted">Credit {Math.round(task.completion_credit * 100)}%</p>
                            <ProgressBar value={task.completion_credit * 100} tone={task.status === 'completed' ? 'green' : task.status === 'missed' ? 'rose' : task.status === 'partial' ? 'amber' : ''} className="mt-2 w-32" />
                          </div>
                        </div>

                        <div className="mt-4 flex flex-wrap items-center gap-1.5 border-t border-[var(--border)] pt-3.5">
                          {task.status === 'pending' && (
                            <>
                              <Button size="sm" variant="primary" icon={<Check size={13} />} onClick={() => quickUpdate(task, { status: 'completed', actual_minutes: task.actual_minutes || task.planned_minutes }, 'Task completed.')}>Complete</Button>
                              <Button size="sm" variant="secondary" onClick={() => setActionState({ task, action: 'partial' })}>Partial</Button>
                              <Button size="sm" variant="secondary" icon={<CalendarClock size={13} />} onClick={() => setActionState({ task, action: 'reschedule' })}>Reschedule</Button>
                              <Button size="sm" variant="secondary" icon={<XCircle size={13} />} onClick={() => setActionState({ task, action: 'miss' })}>Missed</Button>
                            </>
                          )}
                          {task.status === 'partial' && (
                            <>
                              <Button size="sm" variant="primary" icon={<Check size={13} />} onClick={() => quickUpdate(task, { status: 'completed', actual_minutes: task.planned_minutes }, 'Task marked complete.')}>Finish task</Button>
                              <Button size="sm" variant="secondary" onClick={() => setActionState({ task, action: 'partial' })}>Adjust actual</Button>
                              <Button size="sm" variant="secondary" icon={<XCircle size={13} />} onClick={() => setActionState({ task, action: 'miss' })}>Mark missed</Button>
                            </>
                          )}
                          {task.status === 'missed' && (
                            <>
                              <Button size="sm" variant="secondary" icon={<RotateCcw size={13} />} onClick={() => quickUpdate(task, { status: 'pending', actual_minutes: 0, missed_reason: '' }, 'Task reopened.')}>Reopen</Button>
                              <Button size="sm" variant="secondary" icon={<CalendarClock size={13} />} onClick={() => setActionState({ task, action: 'reschedule' })}>Reschedule</Button>
                            </>
                          )}
                          {task.status === 'completed' && (
                            <Button size="sm" variant="secondary" icon={<RotateCcw size={13} />} onClick={() => quickUpdate(task, { status: 'pending', actual_minutes: 0 }, 'Task reopened.')}>Reopen</Button>
                          )}
                          <span className="flex-1" />
                          <Button size="sm" variant="ghost" icon={<Edit3 size={13} />} onClick={() => setTaskModal({ open: true, editing: task })}>Edit</Button>
                          <Button size="sm" variant="ghost" icon={<Trash2 size={13} />} onClick={() => setDeleteState({ type: 'task', id: task.id, title: task.title })}>Delete</Button>
                        </div>
                      </Card>
                    )
                  })}
                </div>
              )}
            </div>

            <div className="space-y-5">
              <Card>
                <SectionHeading
                  title="Log a study session"
                  subtitle="Use this for study that is not tied to a task."
                  action={<Button size="sm" variant="secondary" icon={<Plus size={13} />} onClick={() => setSessionModal({ open: true, editing: null })}>Log</Button>}
                />
                {manualSessions.length === 0 ? (
                  <p className="rounded-xl border border-dashed border-[var(--border-strong)] p-4 text-xs leading-relaxed muted">
                    No manual sessions for this day. Completed tasks already create study sessions automatically.
                  </p>
                ) : (
                  <div className="space-y-2.5">
                    {manualSessions.map((session) => (
                      <div key={session.id} className="rounded-xl border border-[var(--border)] bg-black/20 p-3">
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <p className="truncate text-[12.5px] font-semibold">{session.skill_name || session.track_name || 'Study session'}</p>
                            <p className="mt-0.5 text-[11px] muted">{session.track_name || 'No track'} · {formatMinutes(session.actual_minutes)}</p>
                          </div>
                          <div className="flex gap-1">
                            <button className="btn btn-ghost btn-icon !h-7 !w-7" onClick={() => setSessionModal({ open: true, editing: session })} aria-label="Edit session"><Edit3 size={13} /></button>
                            <button className="btn btn-ghost btn-icon !h-7 !w-7" onClick={() => setDeleteState({ type: 'session', id: session.id, title: session.skill_name || 'study session' })} aria-label="Delete session"><Trash2 size={13} /></button>
                          </div>
                        </div>
                        {session.notes && <p className="mt-1.5 text-[11.5px] leading-snug text-[var(--faint)]">{session.notes}</p>}
                      </div>
                    ))}
                  </div>
                )}
              </Card>

              <Card>
                <SectionHeading title="Daily checklist" subtitle="A quick honesty check before you close the day." />
                <div className="space-y-2.5 text-xs">
                  {[
                    ['Planned hours are realistic', plannedMinutes <= targetMinutes ? 'Within target' : 'Above target — consider reducing'],
                    ['Actual minutes are recorded', actualMinutes > 0 ? formatMinutes(actualMinutes) : 'Nothing recorded yet'],
                    ['Missed tasks have reasons', missed === 0 ? 'No missed tasks' : `${tasks.filter((t) => t.status === 'missed' && !t.missed_reason).length} missing reason(s)`],
                    ['Evidence is attached', tasks.some((t) => t.evidence) ? 'Some evidence saved' : 'No evidence yet'],
                  ].map(([label, value]) => (
                    <div key={label} className="flex items-center justify-between gap-3 rounded-lg border border-[var(--border)] bg-black/20 px-3 py-2">
                      <span className="muted">{label}</span>
                      <span className="text-right font-medium text-soft">{value}</span>
                    </div>
                  ))}
                </div>
              </Card>
            </div>
          </div>
        </>
      )}

      <EntityForm
        open={taskModal.open}
        title={taskModal.editing ? 'Edit task' : 'Add daily task'}
        subtitle={taskModal.editing ? 'Update the plan or record what actually happened.' : 'Add a task, choose a skill and track, and plan the minutes.'}
        fields={taskFields}
        initial={
          taskModal.editing
            ? { ...taskModal.editing }
            : { task_date: selectedDate, planned_minutes: 60, actual_minutes: 0, priority: 'medium', status: 'pending', task_date_default: selectedDate }
        }
        onSubmit={saveTask}
        onClose={() => setTaskModal({ open: false, editing: null })}
        submitLabel={taskModal.editing ? 'Save task' : 'Add task'}
        wide
      />

      <EntityForm
        open={sessionModal.open}
        title={sessionModal.editing ? 'Edit study session' : 'Log study session'}
        subtitle="Record time studied outside a daily task. It adds to study hours and track totals."
        fields={sessionFields}
        initial={
          sessionModal.editing
            ? { ...sessionModal.editing }
            : { session_date: selectedDate, planned_minutes: 0, actual_minutes: 60 }
        }
        onSubmit={saveSession}
        onClose={() => setSessionModal({ open: false, editing: null })}
        submitLabel={sessionModal.editing ? 'Save session' : 'Log session'}
      />

      {actionState && (
        <TaskActionModal
          task={actionState.task}
          action={actionState.action}
          onClose={() => setActionState(null)}
          onDone={async () => {
            setActionState(null)
            await refetch()
          }}
        />
      )}

      <ConfirmDialog
        open={Boolean(deleteState)}
        title={deleteState?.type === 'task' ? 'Delete task?' : 'Delete study session?'}
        message={`This will permanently remove “${deleteState?.title}”. This action cannot be undone.`}
        onConfirm={confirmDelete}
        onCancel={() => setDeleteState(null)}
        loading={deleting}
      />
    </div>
  )
}

function TaskActionModal({ task, action, onClose, onDone }: { task: DailyTask; action: TaskAction; onClose: () => void; onDone: () => Promise<void> }) {
  const { success, error: toastError } = useToast()
  const [actual, setActual] = useState(String(Math.round(task.planned_minutes / 2)))
  const [notes, setNotes] = useState('')
  const [newDate, setNewDate] = useState(addDaysISO(task.task_date, 1))
  const [reason, setReason] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  if (!action) return null
  const title = action === 'partial' ? 'Record partial completion' : action === 'reschedule' ? 'Reschedule task' : 'Mark task missed'

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    setError(null)
    setSaving(true)
    try {
      if (action === 'partial') {
        const minutes = Number(actual)
        if (!minutes || minutes <= 0) throw new Error('Enter actual minutes greater than 0.')
        await api.put(`/tasks/${task.id}`, { status: 'partial', actual_minutes: minutes, notes: notes.trim() || task.notes })
        success('Partial completion recorded.')
      } else if (action === 'reschedule') {
        if (!newDate) throw new Error('Choose a new date.')
        if (!reason.trim()) throw new Error('Add a short reason for rescheduling.')
        await api.put(`/tasks/${task.id}`, { rescheduled_to: newDate, reschedule_reason: reason.trim() })
        success(`Task moved to ${formatShortDate(newDate)}.`)
      } else {
        if (!reason.trim()) throw new Error('Add a short reason for missing this task.')
        await api.put(`/tasks/${task.id}`, { status: 'missed', actual_minutes: task.actual_minutes || 0, missed_reason: reason.trim() })
        success('Task marked missed. It will appear in Missed Targets.')
      }
      await onDone()
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Could not update task.'
      setError(message)
      toastError(message)
    } finally {
      setSaving(false)
    }
  }

  return (
    <Modal
      open={Boolean(action)}
      title={title}
      subtitle={task.title}
      onClose={onClose}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>Cancel</Button>
          <Button variant={action === 'miss' ? 'danger' : 'primary'} loading={saving} type="submit" form="task-action-form">{action === 'miss' ? 'Mark missed' : action === 'reschedule' ? 'Move task' : 'Save partial'}</Button>
        </>
      }
    >
      <form id="task-action-form" onSubmit={submit} className="space-y-4">
        {error && <div className="rounded-xl border border-rose-400/30 bg-rose-400/10 px-3.5 py-2.5 text-xs text-rose-200">{error}</div>}
        {action === 'partial' && (
          <>
            <div>
              <label className="label" htmlFor="partial-minutes">Actual minutes spent</label>
              <input id="partial-minutes" className="input" type="number" min={1} max={task.planned_minutes} value={actual} onChange={(event) => setActual(event.target.value)} required />
              <p className="mt-1 text-[11px] text-[var(--faint)]">Planned: {formatMinutes(task.planned_minutes)}. Credit = actual ÷ planned.</p>
            </div>
            <div>
              <label className="label" htmlFor="partial-notes">Notes (optional)</label>
              <textarea id="partial-notes" className="textarea" rows={2} value={notes} onChange={(event) => setNotes(event.target.value)} placeholder="What did you finish? What is left?" />
            </div>
          </>
        )}
        {action === 'reschedule' && (
          <>
            <div>
              <label className="label" htmlFor="reschedule-date">New date</label>
              <input id="reschedule-date" className="input" type="date" value={newDate} onChange={(event) => setNewDate(event.target.value)} required />
            </div>
            <div>
              <label className="label" htmlFor="reschedule-reason">Reason for rescheduling</label>
              <textarea id="reschedule-reason" className="textarea" rows={2} value={reason} onChange={(event) => setReason(event.target.value)} placeholder="Be honest. This helps find patterns later." required />
            </div>
          </>
        )}
        {action === 'miss' && (
          <div>
            <label className="label" htmlFor="miss-reason">Reason for missing the task</label>
            <textarea id="miss-reason" className="textarea" rows={3} value={reason} onChange={(event) => setReason(event.target.value)} placeholder="e.g. Underestimated the work and had no protected study block." required />
            <p className="mt-1 text-[11px] text-[var(--faint)]">The task stays visible in Missed Targets so you can add a corrective action.</p>
          </div>
        )}
      </form>
    </Modal>
  )
}
