import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { AlertTriangle, Clock3, Edit3, Lightbulb, Plus, Repeat, ShieldAlert, Trash2 } from 'lucide-react'

import { api } from '../lib/api'
import { useToast } from '../lib/toast'
import { formatDate, formatShortDate, statusLabel, statusTone, todayISO } from '../lib/format'
import { useFetch } from '../lib/hooks'
import type { MissedTarget, MissedTargetsResponse } from '../lib/types'
import { EntityForm, type FieldDef } from '../components/EntityForm'
import { Badge, Button, Card, ConfirmDialog, EmptyState, ErrorState, LoadingState, PageHeader, SectionHeading, StatCard } from '../components/ui'

const outcomeOptions = [
  { label: 'Pending review', value: 'pending' },
  { label: 'Improved', value: 'improved' },
  { label: 'Not improved', value: 'not_improved' },
  { label: 'Abandoned', value: 'abandoned' },
]

const editFields: FieldDef[] = [
  { name: 'original_target', label: 'Original target', type: 'text', full: true },
  { name: 'planned_completion_date', label: 'Planned completion date', type: 'date', required: true },
  { name: 'actual_result', label: 'Actual result', type: 'text', full: true },
  { name: 'reason', label: 'Reason for failure', type: 'textarea', rows: 2, placeholder: 'Be honest. Recurring reasons create patterns.' },
  { name: 'time_management_issue', label: 'Time-management issue', type: 'checkbox', help: 'Tick if planning, estimates or protected time caused the miss.' },
  { name: 'external_blocker', label: 'External blocker', type: 'text', placeholder: 'Tools, other people, health, access…' },
  { name: 'corrective_action', label: 'Corrective action', type: 'textarea', rows: 2, placeholder: 'One small, testable change for next time.' },
  { name: 'new_deadline', label: 'New deadline', type: 'date' },
  { name: 'final_outcome', label: 'Final outcome', type: 'select', options: outcomeOptions },
]

export function MissedTargets() {
  const navigate = useNavigate()
  const { success, error: toastError } = useToast()
  const [editTarget, setEditTarget] = useState<MissedTarget | null>(null)
  const [addOpen, setAddOpen] = useState(false)
  const [deleteTarget, setDeleteTarget] = useState<MissedTarget | null>(null)
  const [deleting, setDeleting] = useState(false)
  const [outcomeFilter, setOutcomeFilter] = useState('all')

  const { data, loading, error, refetch } = useFetch<MissedTargetsResponse>(() => api.get<MissedTargetsResponse>('/missed-targets'), [])

  const items = data?.items || []
  const filtered = outcomeFilter === 'all' ? items : items.filter((item) => item.final_outcome === outcomeFilter)
  const pending = items.filter((item) => item.final_outcome === 'pending').length
  const timeIssues = items.filter((item) => item.time_management_issue).length
  const blockers = items.filter((item) => item.external_blocker.trim()).length

  const confirmDelete = async () => {
    if (!deleteTarget) return
    setDeleting(true)
    try {
      await api.del(`/missed-targets/${deleteTarget.id}`)
      success('Manual missed target deleted.')
      setDeleteTarget(null)
      await refetch()
    } catch (err) {
      toastError(err instanceof Error ? err.message : 'Could not delete missed target.')
    } finally {
      setDeleting(false)
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Plan → Failure analysis"
        title="Missed Targets"
        subtitle="Every missed goal and task stays visible here. Record the real reason, the corrective action, a new deadline and the final outcome. The app uses this data to show recurring patterns."
        actions={<Button variant="primary" icon={<Plus size={16} />} onClick={() => setAddOpen(true)}>Add missed target</Button>}
      />

      {loading && <LoadingState cards={4} rows={4} label="Loading missed targets" />}
      {error && <ErrorState message={error} onRetry={refetch} />}

      {!loading && !error && data && (
        <>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <StatCard label="Missed targets" value={items.length} hint="Overdue goals and missed tasks appear automatically" icon={<AlertTriangle size={19} />} tone={items.length ? 'rose' : 'neutral'} />
            <StatCard label="Waiting for review" value={pending} hint="Set a final outcome after the corrective action" icon={<Clock3 size={19} />} tone={pending ? 'amber' : 'green'} />
            <StatCard label="Time-management issues" value={timeIssues} hint="Misses linked to planning or estimates" icon={<Repeat size={19} />} tone={timeIssues ? 'violet' : 'neutral'} />
            <StatCard label="External blockers" value={blockers} hint="Misses linked to things outside your control" icon={<ShieldAlert size={19} />} tone={blockers ? 'teal' : 'neutral'} />
          </div>

          <div className="grid gap-5 lg:grid-cols-2">
            <Card>
              <SectionHeading title="Recurring patterns" subtitle="Built from the reasons and flags in your records." />
              {data.patterns.length === 0 ? (
                <p className="rounded-xl border border-dashed border-[var(--border-strong)] p-4 text-xs leading-relaxed muted">
                  No recurring pattern is strong enough yet. Patterns appear when the same reason or issue repeats at least twice.
                </p>
              ) : (
                <div className="space-y-2.5">
                  {data.patterns.map((pattern) => (
                    <div key={`${pattern.type}-${pattern.label}`} className="flex items-center justify-between gap-3 rounded-xl border border-rose-400/15 bg-rose-400/[0.05] px-3.5 py-3">
                      <div>
                        <p className="text-[12.5px] font-semibold">{pattern.label}</p>
                        <p className="mt-0.5 text-[10.5px] uppercase tracking-wider text-[var(--faint)]">{statusLabel(pattern.type)}</p>
                      </div>
                      <Badge tone="rose">{pattern.count} times</Badge>
                    </div>
                  ))}
                </div>
              )}
            </Card>
            <Card>
              <SectionHeading title="Improvement suggestions" subtitle="Generated from your recorded reasons, flags and outcomes." />
              <div className="space-y-2.5">
                {data.suggestions.map((suggestion, index) => (
                  <div key={index} className="flex items-start gap-3 rounded-xl border border-[var(--border)] bg-black/20 p-3.5">
                    <Lightbulb size={16} className="mt-0.5 shrink-0 text-amber-300" />
                    <p className="text-xs leading-relaxed text-soft">{suggestion}</p>
                  </div>
                ))}
              </div>
            </Card>
          </div>

          <section>
            <SectionHeading
              title="All missed targets"
              subtitle="Goals become missed when the deadline passes below target. Pending tasks become missed after their planned date."
              action={
                <div className="flex flex-wrap gap-1.5">
                  {['all', 'pending', 'improved', 'not_improved', 'abandoned'].map((outcome) => (
                    <button key={outcome} className={`tab-btn ${outcomeFilter === outcome ? 'active' : ''}`} onClick={() => setOutcomeFilter(outcome)}>
                      {outcome === 'all' ? 'All' : statusLabel(outcome)}
                    </button>
                  ))}
                </div>
              }
            />
            {filtered.length === 0 ? (
              <EmptyState
                icon={<AlertTriangle size={22} />}
                title={items.length ? 'No missed targets with this outcome' : 'No missed targets recorded'}
                description={items.length ? 'Choose another outcome filter.' : 'Missed goals and tasks appear here automatically. You can also record a missed target manually if it was not in the planner.'}
                action={<Button variant="primary" icon={<Plus size={15} />} onClick={() => setAddOpen(true)}>Add missed target</Button>}
              />
            ) : (
              <div className="space-y-3">
                {filtered.map((item) => (
                  <Card key={item.id} className="card-hover">
                    <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="text-[14px] font-semibold">{item.title}</h3>
                          <Badge tone={statusTone(item.final_outcome)}>{statusLabel(item.final_outcome)}</Badge>
                          <Badge tone="neutral">{statusLabel(item.source_type)}</Badge>
                          {item.time_management_issue && <Badge tone="amber">Time management</Badge>}
                        </div>
                        <div className="mt-3 grid gap-2.5 text-xs sm:grid-cols-2">
                          <div className="rounded-lg border border-[var(--border)] bg-black/20 p-2.5"><p className="text-[10px] uppercase tracking-wider text-[var(--faint)]">Original target</p><p className="mt-1 text-soft">{item.original_target || '—'}</p></div>
                          <div className="rounded-lg border border-[var(--border)] bg-black/20 p-2.5"><p className="text-[10px] uppercase tracking-wider text-[var(--faint)]">Planned completion</p><p className="mt-1 text-soft">{formatDate(item.planned_completion_date)}</p></div>
                          <div className="rounded-lg border border-[var(--border)] bg-black/20 p-2.5"><p className="text-[10px] uppercase tracking-wider text-[var(--faint)]">Actual result</p><p className="mt-1 text-soft">{item.actual_result || '—'}</p></div>
                          <div className="rounded-lg border border-[var(--border)] bg-black/20 p-2.5"><p className="text-[10px] uppercase tracking-wider text-[var(--faint)]">New deadline</p><p className="mt-1 text-soft">{item.new_deadline ? formatDate(item.new_deadline) : 'Not set'}</p></div>
                        </div>
                        <div className="mt-3 space-y-1.5 text-xs leading-relaxed">
                          <p><span className="font-semibold text-rose-300">Reason:</span> <span className="text-soft">{item.reason || 'Not recorded yet.'}</span></p>
                          {item.external_blocker && <p><span className="font-semibold text-amber-300">External blocker:</span> <span className="text-soft">{item.external_blocker}</span></p>}
                          <p><span className="font-semibold text-[#b8c0ff]">Corrective action:</span> <span className="text-soft">{item.corrective_action || 'Not recorded yet.'}</span></p>
                        </div>
                      </div>
                      <div className="shrink-0 text-left sm:text-right">
                        <p className="text-[11px] muted">Recorded {formatShortDate(item.created_at)}</p>
                        <div className="mt-2 flex flex-wrap gap-1.5 sm:justify-end">
                          <Button size="sm" variant="secondary" icon={<Edit3 size={13} />} onClick={() => setEditTarget(item)}>Record analysis</Button>
                          {item.source_type === 'manual' && <Button size="sm" variant="ghost" icon={<Trash2 size={13} />} onClick={() => setDeleteTarget(item)}>Delete</Button>}
                        </div>
                      </div>
                    </div>
                  </Card>
                ))}
              </div>
            )}
          </section>

          <Card>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="text-sm font-semibold">Need to fix the plan rather than just record the miss?</p>
                <p className="mt-1 text-xs leading-relaxed muted">Open your goals, reschedule what is still possible, or lower the daily load so the next week is realistic.</p>
              </div>
              <div className="flex flex-wrap gap-2">
                <Button variant="secondary" size="sm" onClick={() => navigate('/weekly')}>Weekly goals</Button>
                <Button variant="secondary" size="sm" onClick={() => navigate('/planner')}>Daily planner</Button>
                <Button variant="secondary" size="sm" onClick={() => navigate('/reviews')}>Write a review</Button>
              </div>
            </div>
          </Card>
        </>
      )}

      <EntityForm
        open={Boolean(editTarget)}
        title="Record missed-target analysis"
        subtitle={editTarget?.title}
        fields={editFields}
        initial={
          editTarget
            ? { ...editTarget }
            : {}
        }
        onClose={() => setEditTarget(null)}
        submitLabel="Save analysis"
        onSubmit={async (values) => {
          if (!editTarget) return
          await api.put(`/missed-targets/${editTarget.id}`, values)
          success('Missed-target analysis saved.')
          setEditTarget(null)
          await refetch()
        }}
        wide
      />

      <EntityForm
        open={addOpen}
        title="Add a missed target manually"
        subtitle="Use this only for a missed target that is not already in your goals or planner. Auto-detected misses appear here by themselves."
        fields={[{ name: 'title', label: 'Title', type: 'text', required: true, full: true, placeholder: 'What did you miss?' }, ...editFields]}
        initial={{ title: '', original_target: '', planned_completion_date: todayISO(), actual_result: '', reason: '', time_management_issue: false, external_blocker: '', corrective_action: '', new_deadline: '', final_outcome: 'pending' }}
        onClose={() => setAddOpen(false)}
        submitLabel="Add missed target"
        onSubmit={async (values) => {
          await api.post('/missed-targets', values)
          success('Missed target recorded.')
          setAddOpen(false)
          await refetch()
        }}
        wide
      />

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete manual missed target?"
        message={`This permanently removes “${deleteTarget?.title}”. Auto-detected misses cannot be deleted, so they always stay visible.`}
        onConfirm={confirmDelete}
        onCancel={() => setDeleteTarget(null)}
        loading={deleting}
      />
    </div>
  )
}
