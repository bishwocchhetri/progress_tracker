import { useMemo } from 'react'
import { Archive, CalendarClock, Edit3, RotateCcw, Trash2 } from 'lucide-react'

import { api } from '../lib/api'
import { useToast } from '../lib/toast'
import { addDaysISO, formatDate, formatPercent, monthEndISO, statusLabel, statusTone, todayISO } from '../lib/format'
import type { Goal, GoalLevel, Track } from '../lib/types'
import { EntityForm, type FieldDef } from './EntityForm'
import { Badge, Button, Card, ProgressBar } from './ui'

export function buildGoalFields({
  level,
  tracks,
  parentGoals,
}: {
  level: GoalLevel
  tracks: Track[]
  parentGoals: Goal[]
}): FieldDef[] {
  const parentLabel = level === 'weekly' ? 'Parent monthly goal' : level === 'monthly' ? 'Parent yearly goal' : ''
  const fields: FieldDef[] = [
    { name: 'title', label: 'Goal title', type: 'text', required: true, full: true, placeholder: 'e.g. Finish the authentication module' },
    { name: 'description', label: 'Description', type: 'textarea', rows: 2 },
    { name: 'category', label: 'Category', type: 'text', required: true, placeholder: 'Career, Learning, Projects, Security…' },
    { name: 'track_id', label: 'Learning track', type: 'select', allowEmpty: true, options: tracks.map((t) => ({ label: t.name, value: t.id })) },
    { name: 'level', label: 'Goal level', type: 'select', options: [
      { label: 'Yearly goal', value: 'yearly' },
      { label: 'Monthly goal', value: 'monthly' },
      { label: 'Weekly goal', value: 'weekly' },
    ] },
    { name: 'start_date', label: 'Start date', type: 'date', required: true },
    { name: 'deadline', label: 'Deadline', type: 'date', required: true },
    { name: 'priority', label: 'Priority', type: 'select', options: ['low', 'medium', 'high', 'critical'].map((p) => ({ label: statusLabel(p), value: p })) },
    { name: 'target_value', label: 'Measurable target', type: 'number', min: 0, step: 'any' as unknown as number, placeholder: 'e.g. 10', help: 'Leave empty only for a binary goal that is completed or not completed.' },
    { name: 'target_unit', label: 'Target unit', type: 'text', placeholder: 'tasks, topics, labs, reports…' },
    { name: 'actual_value', label: 'Actual result', type: 'number', min: 0, step: 0.01, help: 'Progress = actual result ÷ measurable target. It is never auto-marked complete.' },
    { name: 'status', label: 'Stored status', type: 'select', options: [
      { label: 'Active', value: 'active' },
      { label: 'Completed', value: 'completed' },
      { label: 'Archived', value: 'archived' },
    ], help: 'A measurable goal stays active until actual result reaches target.' },
    { name: 'notes', label: 'Notes', type: 'textarea', rows: 2 },
    { name: 'evidence', label: 'Evidence', type: 'textarea', rows: 2, placeholder: 'Commit, screenshot, report, link…' },
  ]
  if (parentLabel) {
    fields.splice(4, 0, {
      name: 'parent_id',
      label: parentLabel,
      type: 'select',
      allowEmpty: true,
      options: parentGoals.map((g) => ({ label: `${g.title} (${formatDate(g.deadline, { day: 'numeric', month: 'short' })})`, value: g.id })),
      help: level === 'weekly' ? 'Weekly goals must belong to a monthly goal.' : 'Monthly goals must belong to a yearly goal.',
    })
  }
  return fields
}

export function defaultDeadline(level: GoalLevel): string {
  const today = todayISO()
  if (level === 'weekly') return addDaysISO(today, 6)
  if (level === 'monthly') return monthEndISO(today)
  return `${today.slice(0, 4)}-12-31`
}

export function GoalFormModal({
  open,
  editing,
  level,
  tracks,
  parentGoals,
  onClose,
  onSaved,
  initialStart,
  initialDeadline,
}: {
  open: boolean
  editing: Goal | null
  level: GoalLevel
  tracks: Track[]
  parentGoals: Goal[]
  onClose: () => void
  onSaved: () => Promise<void>
  initialStart?: string
  initialDeadline?: string
}) {
  const { success } = useToast()
  const fields = useMemo(() => buildGoalFields({ level, tracks, parentGoals }), [level, tracks, parentGoals])
  const initial = editing
    ? { ...editing }
    : {
        level,
        title: '',
        description: '',
        category: 'General',
        track_id: '',
        parent_id: '',
        start_date: initialStart || todayISO(),
        deadline: initialDeadline || defaultDeadline(level),
        priority: 'medium',
        target_value: '',
        target_unit: level === 'weekly' ? 'tasks' : level === 'monthly' ? 'milestones' : 'goals',
        actual_value: 0,
        status: 'active',
        notes: '',
        evidence: '',
      }

  return (
    <EntityForm
      open={open}
      title={editing ? 'Edit goal' : `Add ${level} goal`}
      subtitle={
        editing
          ? 'Update the target, actual result, deadline or evidence. Status is calculated from the numbers.'
          : 'Set a measurable target. The app tracks completion from actual results, not a manually typed percentage.'
      }
      fields={fields}
      initial={initial}
      onClose={onClose}
      submitLabel={editing ? 'Save goal' : 'Add goal'}
      wide
      onSubmit={async (values) => {
        if (editing) {
          await api.put(`/goals/${editing.id}`, values)
          success('Goal updated.')
        } else {
          await api.post('/goals', values)
          success('Goal created.')
        }
        onClose()
        await onSaved()
      }}
    />
  )
}

export function GoalCard({
  goal,
  onEdit,
  onReschedule,
  onArchiveToggle,
  onDelete,
}: {
  goal: Goal
  onEdit: (goal: Goal) => void
  onReschedule: (goal: Goal) => void
  onArchiveToggle: (goal: Goal) => void
  onDelete: (goal: Goal) => void
}) {
  const archived = goal.status === 'archived'
  return (
    <Card className={`card-hover ${archived ? 'opacity-65' : ''}`}>
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-[14.5px] font-semibold">{goal.title}</h3>
            <Badge tone={statusTone(goal.effective_status)}>{statusLabel(goal.effective_status)}</Badge>
            <Badge tone={goal.priority === 'critical' || goal.priority === 'high' ? 'amber' : 'neutral'}>{statusLabel(goal.priority)}</Badge>
          </div>
          {goal.description && <p className="mt-1.5 text-xs leading-relaxed muted">{goal.description}</p>}
          <div className="mt-2.5 flex flex-wrap items-center gap-2">
            <span className="chip">{goal.category}</span>
            {goal.track_name && <span className="chip">{goal.track_name}</span>}
            {goal.parent_title && <span className="chip">Parent: {goal.parent_title}</span>}
            <span className="chip">{formatDate(goal.start_date, { day: 'numeric', month: 'short' })} → {formatDate(goal.deadline, { day: 'numeric', month: 'short', year: 'numeric' })}</span>
            {goal.days_remaining !== null && !['completed', 'archived'].includes(goal.effective_status) && (
              <span className="chip">{goal.days_remaining < 0 ? `${Math.abs(goal.days_remaining)} days overdue` : goal.days_remaining === 0 ? 'Due today' : `${goal.days_remaining} days left`}</span>
            )}
          </div>
          {goal.rescheduled_to && (
            <p className="mt-2 text-[11.5px] text-amber-200/80">
              Rescheduled to {formatDate(goal.rescheduled_to)}{goal.reschedule_reason ? ` — ${goal.reschedule_reason}` : ''}
            </p>
          )}
          {goal.notes && <p className="mt-1.5 text-[11.5px] text-[var(--faint)]">Notes: {goal.notes}</p>}
          {goal.evidence && <p className="mt-1 text-[11.5px] text-[var(--faint)]">Evidence: {goal.evidence}</p>}
        </div>
        <div className="shrink-0 text-left sm:w-48 sm:text-right">
          <p className="kpi-value !text-2xl">{formatPercent(goal.completion_percentage)}</p>
          <p className="mt-1 text-[11.5px] muted">
            {goal.target_value !== null ? `${goal.actual_value} / ${goal.target_value} ${goal.target_unit}` : goal.status === 'completed' ? 'Marked complete' : 'No numeric target'}
          </p>
          <ProgressBar value={goal.completion_percentage} tone={goal.effective_status === 'missed' ? 'rose' : goal.effective_status === 'completed' ? 'green' : goal.effective_status === 'partially_achieved' ? 'amber' : ''} className="mt-3" />
        </div>
      </div>
      <div className="mt-4 flex flex-wrap items-center gap-1.5 border-t border-[var(--border)] pt-3.5">
        <Button size="sm" variant="secondary" icon={<Edit3 size={13} />} onClick={() => onEdit(goal)}>Update progress / edit</Button>
        {!archived && goal.effective_status !== 'completed' && (
          <Button size="sm" variant="secondary" icon={<CalendarClock size={13} />} onClick={() => onReschedule(goal)}>Reschedule</Button>
        )}
        <Button size="sm" variant="ghost" icon={archived ? <RotateCcw size={13} /> : <Archive size={13} />} onClick={() => onArchiveToggle(goal)}>{archived ? 'Restore' : 'Archive'}</Button>
        <span className="flex-1" />
        <Button size="sm" variant="ghost" icon={<Trash2 size={13} />} onClick={() => onDelete(goal)}>Delete</Button>
      </div>
    </Card>
  )
}

export function GoalRescheduleModal({
  goal,
  onClose,
  onSaved,
}: {
  goal: Goal | null
  onClose: () => void
  onSaved: () => Promise<void>
}) {
  const { success } = useToast()
  return (
    <EntityForm
      open={Boolean(goal)}
      title="Reschedule goal"
      subtitle={goal?.title}
      fields={[
        { name: 'rescheduled_to', label: 'New deadline', type: 'date', required: true, help: 'The goal shows as Rescheduled until this date passes.' },
        { name: 'reschedule_reason', label: 'Reason for rescheduling', type: 'textarea', required: true, rows: 3, placeholder: 'What changed? What will be different this time?' },
        { name: 'corrective_note', label: 'Add to notes (optional)', type: 'textarea', rows: 2, placeholder: 'This text is appended to the goal notes.' },
      ]}
      initial={{ rescheduled_to: goal ? addDaysISO(todayISO(), 7) : '', reschedule_reason: '', corrective_note: '' }}
      onClose={onClose}
      submitLabel="Reschedule"
      onSubmit={async (values) => {
        if (!goal) return
        const note = String(values.corrective_note || '').trim()
        const payload: Record<string, unknown> = {
          rescheduled_to: values.rescheduled_to,
          reschedule_reason: values.reschedule_reason,
        }
        if (note) payload.notes = `${goal.notes ? `${goal.notes}\n` : ''}${note}`
        await api.put(`/goals/${goal.id}`, payload)
        success('Goal rescheduled.')
        onClose()
        await onSaved()
      }}
    />
  )
}
