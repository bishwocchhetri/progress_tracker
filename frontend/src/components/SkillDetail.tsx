import { useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { Check, Edit3, ExternalLink, FileText, Link2, Plus, RefreshCw, Trash2 } from 'lucide-react'

import { api } from '../lib/api'
import { useToast } from '../lib/toast'
import { formatDate, formatMinutes, formatPercent, todayISO } from '../lib/format'
import { useFetch } from '../lib/hooks'
import type { Skill, SkillDetail as SkillDetailType } from '../lib/types'
import { Badge, Button, EmptyState, ErrorState, LoadingState, Modal, ProgressBar, Tabs } from './ui'

type DetailTab = 'topics' | 'resources' | 'revisions' | 'assessments'

export function SkillDetailModal({
  skillId,
  onClose,
  onEdit,
  onChanged,
}: {
  skillId: number | null
  onClose: () => void
  onEdit: (skill: Skill) => void
  onChanged: () => Promise<void> | void
}) {
  const navigate = useNavigate()
  const { success, error: toastError } = useToast()
  const [tab, setTab] = useState<DetailTab>('topics')
  const [refreshKey, setRefreshKey] = useState(0)
  const [busy, setBusy] = useState(false)

  const { data, loading, error, refetch } = useFetch<SkillDetailType | null>(
    async () => (skillId ? api.get<SkillDetailType>(`/skills/${skillId}`) : null),
    [skillId, refreshKey],
  )

  const refresh = async () => {
    setRefreshKey((value) => value + 1)
    await onChanged()
  }

  const run = async (action: () => Promise<unknown>, message: string) => {
    setBusy(true)
    try {
      await action()
      success(message)
      await refresh()
    } catch (err) {
      toastError(err instanceof Error ? err.message : 'Could not save change.')
    } finally {
      setBusy(false)
    }
  }

  if (!skillId) return null

  return (
    <Modal
      open={Boolean(skillId)}
      title={data?.name || 'Skill detail'}
      subtitle={data ? `${data.track_name || 'No track'} · Level ${data.current_level} → target ${data.target_level} · Confidence ${data.confidence}/5` : 'Loading skill…'}
      onClose={onClose}
      wide
      footer={
        <>
          {data && (
            <Button variant="secondary" icon={<Edit3 size={14} />} onClick={() => onEdit(data)}>
              Edit skill
            </Button>
          )}
          <Button variant="ghost" onClick={onClose}>Close</Button>
        </>
      }
    >
      {loading && <LoadingState cards={0} rows={4} label="Loading skill detail" />}
      {error && <ErrorState message={error} onRetry={refetch} />}
      {!loading && !error && data && (
        <div className="space-y-5">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-xl border border-[var(--border)] bg-black/20 p-3.5">
              <p className="text-[10.5px] font-semibold uppercase tracking-wider text-[var(--faint)]">Theory mastery</p>
              <p className="mt-1 text-xl font-extrabold">{data.theory_mastery}%</p>
              <ProgressBar value={data.theory_mastery} className="mt-2" />
              <p className="mt-1.5 text-[10.5px] muted">Can I explain the concept?</p>
            </div>
            <div className="rounded-xl border border-[var(--border)] bg-black/20 p-3.5">
              <p className="text-[10.5px] font-semibold uppercase tracking-wider text-[var(--faint)]">Practical mastery</p>
              <p className="mt-1 text-xl font-extrabold">{data.practical_mastery}%</p>
              <ProgressBar value={data.practical_mastery} tone="green" className="mt-2" />
              <p className="mt-1.5 text-[10.5px] muted">Can I apply it independently?</p>
            </div>
            <div className="rounded-xl border border-[var(--border)] bg-black/20 p-3.5">
              <p className="text-[10.5px] font-semibold uppercase tracking-wider text-[var(--faint)]">Overall mastery</p>
              <p className="mt-1 text-xl font-extrabold">{formatPercent(data.overall_mastery)}</p>
              <p className="mt-1.5 text-[10.5px] muted">Average of theory and practical mastery. Tutorials alone do not raise it.</p>
            </div>
            <div className="rounded-xl border border-[var(--border)] bg-black/20 p-3.5">
              <p className="text-[10.5px] font-semibold uppercase tracking-wider text-[var(--faint)]">Topics</p>
              <p className="mt-1 text-xl font-extrabold">{data.topics_completed}/{data.topics_total}</p>
              <ProgressBar value={data.topic_completion ?? 0} tone="amber" className="mt-2" />
              <p className="mt-1.5 text-[10.5px] muted">{data.topics_remaining} remaining · Assessment avg {data.assessment_average !== null ? `${data.assessment_average}%` : '—'}</p>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <Tabs<DetailTab>
              active={tab}
              onChange={setTab}
              tabs={[
                { key: 'topics', label: 'Topics', count: data.topics_total },
                { key: 'resources', label: 'Resources', count: data.resources.length },
                { key: 'revisions', label: 'Revisions', count: data.revisions.length },
                { key: 'assessments', label: 'Assessments', count: data.assessments.length },
              ]}
            />
            <Button
              size="sm"
              variant="secondary"
              icon={<ExternalLink size={13} />}
              onClick={() => {
                onClose()
                navigate(`/assessments?skill_id=${data.id}`)
              }}
            >
              Open assessments
            </Button>
          </div>

          {tab === 'topics' && <TopicsTab skill={data} busy={busy} run={run} />}
          {tab === 'resources' && <ResourcesTab skill={data} busy={busy} run={run} />}
          {tab === 'revisions' && <RevisionsTab skill={data} busy={busy} run={run} />}
          {tab === 'assessments' && (
            <div className="space-y-4">
              {data.assessments.length === 0 ? (
                <EmptyState icon={<FileText size={20} />} title="No assessments for this skill" description="Add a theory test, coding challenge, lab or project assessment to measure practical ability." />
              ) : (
                <div className="space-y-2.5">
                  {data.assessments.map((item) => (
                    <div key={item.id} className="flex flex-wrap items-start justify-between gap-3 rounded-xl border border-[var(--border)] bg-black/20 p-3.5">
                      <div className="min-w-0">
                        <p className="text-[13px] font-semibold">{item.title}</p>
                        <p className="mt-1 text-[11.5px] muted">{item.assessment_type} · {formatDate(item.assessment_date)} · {formatMinutes(item.time_taken_minutes)}</p>
                        {item.mistakes && <p className="mt-1.5 text-[11.5px] text-rose-200/75">Mistakes: {item.mistakes}</p>}
                        {item.improvement_plan && <p className="mt-1 text-[11.5px] text-[var(--faint)]">Improvement plan: {item.improvement_plan}</p>}
                      </div>
                      <Badge tone={item.passed ? 'green' : 'rose'}>{item.score}/{item.max_marks} · {formatPercent(item.percentage)} · {item.passed ? 'Passed' : 'Failed'}</Badge>
                    </div>
                  ))}
                </div>
              )}
              {data.projects.length > 0 && (
                <div>
                  <p className="mb-2 text-xs font-semibold text-soft">Related projects</p>
                  <div className="flex flex-wrap gap-2">
                    {data.projects.map((project) => <span key={project.id} className="chip">{project.name} · {project.status}</span>)}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </Modal>
  )
}

function TopicsTab({ skill, busy, run }: { skill: SkillDetailType; busy: boolean; run: (action: () => Promise<unknown>, message: string) => Promise<void> }) {
  const [title, setTitle] = useState('')
  const submit = async (event: FormEvent) => {
    event.preventDefault()
    if (!title.trim()) return
    await run(() => api.post(`/skills/${skill.id}/topics`, { title: title.trim() }), 'Topic added.')
    setTitle('')
  }
  return (
    <div className="space-y-4">
      <form onSubmit={submit} className="flex flex-col gap-2 sm:flex-row">
        <input className="input" value={title} onChange={(event) => setTitle(event.target.value)} placeholder="Add a topic to learn, e.g. Dependency injection" />
        <Button type="submit" variant="primary" loading={busy} icon={<Plus size={15} />}>Add topic</Button>
      </form>
      {skill.topics.length === 0 ? (
        <EmptyState icon={<Check size={20} />} title="No topics yet" description="Break the skill into small topics. Mark a topic done only when you can explain or apply it." />
      ) : (
        <div className="space-y-2">
          {skill.topics.map((topic) => (
            <div key={topic.id} className="flex items-center gap-3 rounded-xl border border-[var(--border)] bg-black/20 px-3.5 py-3">
              <button
                className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-md border transition ${topic.completed ? 'border-emerald-400/50 bg-emerald-400/20 text-emerald-300' : 'border-[var(--border-strong)] text-transparent hover:border-[var(--accent)]'}`}
                onClick={() => run(() => api.put(`/topics/${topic.id}`, { completed: !topic.completed }), topic.completed ? 'Topic marked as remaining.' : 'Topic completed.')}
                aria-label={topic.completed ? 'Mark topic as remaining' : 'Mark topic completed'}
              >
                <Check size={13} />
              </button>
              <div className="min-w-0 flex-1">
                <p className={`text-[13px] ${topic.completed ? 'text-[var(--muted)] line-through decoration-white/20' : 'font-medium'}`}>{topic.title}</p>
                {topic.completed_at && <p className="mt-0.5 text-[10.5px] muted">Completed {formatDate(topic.completed_at)}</p>}
              </div>
              <button className="btn btn-ghost btn-icon !h-8 !w-8" onClick={() => run(() => api.del(`/topics/${topic.id}`), 'Topic deleted.')} aria-label="Delete topic"><Trash2 size={14} /></button>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

function ResourcesTab({ skill, busy, run }: { skill: SkillDetailType; busy: boolean; run: (action: () => Promise<unknown>, message: string) => Promise<void> }) {
  const [title, setTitle] = useState('')
  const [url, setUrl] = useState('')
  const [resourceType, setResourceType] = useState('article')
  const submit = async (event: FormEvent) => {
    event.preventDefault()
    if (!title.trim()) return
    await run(() => api.post(`/skills/${skill.id}/resources`, { title: title.trim(), url: url.trim(), resource_type: resourceType }), 'Resource added.')
    setTitle('')
    setUrl('')
  }
  return (
    <div className="space-y-4">
      <form onSubmit={submit} className="grid gap-2 sm:grid-cols-[1fr_1fr_140px_auto]">
        <input className="input" value={title} onChange={(event) => setTitle(event.target.value)} placeholder="Resource title" />
        <input className="input" value={url} onChange={(event) => setUrl(event.target.value)} placeholder="https://…" />
        <input
          className="input"
          list="resource-type-suggestions"
          value={resourceType}
          onChange={(event) => setResourceType(event.target.value)}
          placeholder="Type (e.g. article)"
          aria-label="Resource type"
        />
        <datalist id="resource-type-suggestions">
          {['article', 'documentation', 'video', 'course', 'book', 'lab', 'notes', 'dataset', 'other'].map((type) => <option key={type} value={type} />)}
        </datalist>
        <Button type="submit" variant="primary" loading={busy} icon={<Plus size={15} />}>Add</Button>
      </form>
      {skill.resources.length === 0 ? (
        <EmptyState icon={<Link2 size={20} />} title="No learning resources yet" description="Save the documentation, course, book or lab you use. A resource is not proof of mastery." />
      ) : (
        <div className="space-y-2">
          {skill.resources.map((resource) => (
            <div key={resource.id} className="flex items-center gap-3 rounded-xl border border-[var(--border)] bg-black/20 px-3.5 py-3">
              <input type="checkbox" className="checkbox" checked={resource.completed} onChange={() => run(() => api.put(`/resources/${resource.id}`, { completed: !resource.completed }), resource.completed ? 'Marked as not finished.' : 'Resource marked finished.')} aria-label="Toggle resource finished" />
              <div className="min-w-0 flex-1">
                <p className="truncate text-[13px] font-medium">{resource.title}</p>
                <p className="mt-0.5 text-[10.5px] muted">{resource.resource_type}{resource.url ? ` · ${resource.url}` : ''}</p>
              </div>
              {resource.url && (
                <a className="btn btn-ghost btn-icon !h-8 !w-8" href={resource.url} target="_blank" rel="noreferrer" aria-label="Open resource"><ExternalLink size={14} /></a>
              )}
              <button className="btn btn-ghost btn-icon !h-8 !w-8" onClick={() => run(() => api.del(`/resources/${resource.id}`), 'Resource deleted.')} aria-label="Delete resource"><Trash2 size={14} /></button>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

function RevisionsTab({ skill, busy, run }: { skill: SkillDetailType; busy: boolean; run: (action: () => Promise<unknown>, message: string) => Promise<void> }) {
  const [revisedOn, setRevisedOn] = useState(todayISO())
  const [minutes, setMinutes] = useState('30')
  const [confidence, setConfidence] = useState('4')
  const [notes, setNotes] = useState('')
  const submit = async (event: FormEvent) => {
    event.preventDefault()
    await run(
      () => api.post(`/skills/${skill.id}/revisions`, { revised_on: revisedOn, duration_minutes: Number(minutes) || 0, confidence_after: Number(confidence), notes: notes.trim() }),
      'Revision saved. Confidence updated.',
    )
    setNotes('')
  }
  return (
    <div className="space-y-4">
      <form onSubmit={submit} className="grid gap-2 rounded-xl border border-[var(--border)] bg-black/20 p-3.5 sm:grid-cols-2 lg:grid-cols-[140px_110px_150px_1fr_auto]">
        <input className="input" type="date" value={revisedOn} onChange={(event) => setRevisedOn(event.target.value)} aria-label="Revision date" />
        <input className="input" type="number" min={0} value={minutes} onChange={(event) => setMinutes(event.target.value)} placeholder="Minutes" aria-label="Revision minutes" />
        <select className="select" value={confidence} onChange={(event) => setConfidence(event.target.value)} aria-label="Confidence after revision">
          {[1, 2, 3, 4, 5].map((n) => <option key={n} value={String(n)}>Confidence {n}/5</option>)}
        </select>
        <input className="input" value={notes} onChange={(event) => setNotes(event.target.value)} placeholder="What did you revise?" />
        <Button type="submit" variant="primary" loading={busy} icon={<RefreshCw size={14} />}>Log revision</Button>
      </form>
      {skill.revisions.length === 0 ? (
        <EmptyState icon={<RefreshCw size={20} />} title="No revisions logged" description="Log each revision with time and confidence. Revision history shows what stays with you." />
      ) : (
        <div className="space-y-2">
          {skill.revisions.map((revision) => (
            <div key={revision.id} className="flex items-start justify-between gap-3 rounded-xl border border-[var(--border)] bg-black/20 p-3.5">
              <div>
                <p className="text-[13px] font-semibold">{formatDate(revision.revised_on)} · {formatMinutes(revision.duration_minutes)}</p>
                <p className="mt-0.5 text-[11.5px] muted">Confidence after: {revision.confidence_after}/5</p>
                {revision.notes && <p className="mt-1 text-[11.5px] text-[var(--faint)]">{revision.notes}</p>}
              </div>
              <button className="btn btn-ghost btn-icon !h-8 !w-8" onClick={() => run(() => api.del(`/revisions/${revision.id}`), 'Revision deleted.')} aria-label="Delete revision"><Trash2 size={14} /></button>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
