import { useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Archive, CheckCircle2, ClipboardCheck, Edit3, Plus, RotateCcw, Search, Settings2, Trash2, XCircle } from 'lucide-react'

import { api } from '../lib/api'
import { useToast } from '../lib/toast'
import { formatDate, formatMinutes, formatPercent, statusLabel, todayISO } from '../lib/format'
import { useFetch } from '../lib/hooks'
import type { Assessment, AssessmentType, Project, Skill } from '../lib/types'
import { EntityForm, type FieldDef } from '../components/EntityForm'
import { Badge, Button, Card, ConfirmDialog, EmptyState, ErrorState, LoadingState, Modal, PageHeader, SectionHeading, StatCard } from '../components/ui'

interface AssessmentBundle {
  assessments: Assessment[]
  skills: Skill[]
  projects: Project[]
  types: AssessmentType[]
}

export function Assessments() {
  const { success, error: toastError } = useToast()
  const [searchParams] = useSearchParams()
  const initialSkill = searchParams.get('skill_id') || ''
  const [formState, setFormState] = useState<{ open: boolean; editing: Assessment | null; skillId?: string }>({ open: false, editing: null })
  const [typeModal, setTypeModal] = useState(false)
  const [deleteTarget, setDeleteTarget] = useState<Assessment | null>(null)
  const [deleting, setDeleting] = useState(false)
  const [typeFilter, setTypeFilter] = useState('all')
  const [skillFilter, setSkillFilter] = useState(initialSkill || 'all')
  const [resultFilter, setResultFilter] = useState('all')
  const [search, setSearch] = useState('')

  const { data, loading, error, refetch } = useFetch<AssessmentBundle>(async () => {
    const [assessments, skills, projects, types] = await Promise.all([
      api.get<Assessment[]>('/assessments'),
      api.get<Skill[]>('/skills?include_archived=true'),
      api.get<Project[]>('/projects'),
      api.get<AssessmentType[]>('/assessment-types?include_archived=true'),
    ])
    return { assessments, skills, projects, types }
  }, [])

  const activeTypes = (data?.types || []).filter((t) => !t.archived)
  const fields: FieldDef[] = useMemo(() => {
    const typeOptions = activeTypes.map((t) => ({ label: t.name, value: t.name }))
    if (formState.editing && !typeOptions.some((o) => o.value === formState.editing?.assessment_type)) {
      typeOptions.push({ label: formState.editing.assessment_type, value: formState.editing.assessment_type })
    }
    return [
      { name: 'title', label: 'Assessment title', type: 'text', required: true, full: true, placeholder: 'e.g. OWASP injection lab' },
      { name: 'assessment_type', label: 'Assessment type', type: 'select', required: true, allowCustom: true, maxLength: 100, options: typeOptions, help: 'Pick a saved type or choose “Add your own…” — new types are saved for reuse.' },
      { name: 'assessment_date', label: 'Assessment date', type: 'date', required: true },
      { name: 'skill_id', label: 'Skill', type: 'select', allowEmpty: true, options: (data?.skills || []).map((s) => ({ label: `${s.track_name || 'No track'} · ${s.name}`, value: s.id })) },
      { name: 'project_id', label: 'Project', type: 'select', allowEmpty: true, options: (data?.projects || []).map((p) => ({ label: p.name, value: p.id })) },
      { name: 'max_marks', label: 'Maximum marks', type: 'number', required: true, min: 1, step: 0.5 },
      { name: 'score', label: 'Score', type: 'number', required: true, min: 0, step: 0.5 },
      { name: 'pass_mark', label: 'Pass mark', type: 'number', required: true, min: 0, step: 0.5 },
      { name: 'time_taken_minutes', label: 'Time taken (minutes)', type: 'number', required: true, min: 0, step: 1 },
      { name: 'mistakes', label: 'Mistakes', type: 'textarea', rows: 2, placeholder: 'What went wrong or was missing?' },
      { name: 'improvement_plan', label: 'Improvement plan', type: 'textarea', rows: 2, placeholder: 'What will you revise or practise next?' },
      { name: 'evidence', label: 'Evidence', type: 'textarea', rows: 2, placeholder: 'Lab report, test output, repository, screenshot link…' },
    ]
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data, formState.editing, typeModal])

  const assessments = data?.assessments || []
  const filtered = useMemo(() => {
    const query = search.trim().toLowerCase()
    return assessments.filter((item) => {
      if (typeFilter !== 'all' && item.assessment_type !== typeFilter) return false
      if (skillFilter !== 'all' && String(item.skill_id) !== skillFilter) return false
      if (resultFilter === 'passed' && !item.passed) return false
      if (resultFilter === 'failed' && item.passed) return false
      if (query && !`${item.title} ${item.assessment_type} ${item.skill_name || ''} ${item.mistakes}`.toLowerCase().includes(query)) return false
      return true
    })
  }, [assessments, typeFilter, skillFilter, resultFilter, search])

  const passed = assessments.filter((a) => a.passed).length
  const failed = assessments.length - passed
  const average = assessments.length ? assessments.reduce((sum, a) => sum + a.percentage, 0) / assessments.length : null
  const passRate = assessments.length ? (passed / assessments.length) * 100 : null

  const save = async (values: Record<string, unknown>) => {
    const typeName = String(values.assessment_type || '').trim()
    if (typeName && !(data?.types || []).some((type) => type.name.toLowerCase() === typeName.toLowerCase())) {
      try {
        await api.post('/assessment-types', { name: typeName })
      } catch {
        // If the type already exists or cannot be stored separately, the assessment still keeps its type name.
      }
    }
    if (formState.editing) {
      await api.put(`/assessments/${formState.editing.id}`, values)
      success('Assessment updated.')
    } else {
      await api.post('/assessments', values)
      success('Assessment recorded.')
    }
    setFormState({ open: false, editing: null })
    await refetch()
  }

  const confirmDelete = async () => {
    if (!deleteTarget) return
    setDeleting(true)
    try {
      await api.del(`/assessments/${deleteTarget.id}`)
      success('Assessment deleted.')
      setDeleteTarget(null)
      await refetch()
    } catch (err) {
      toastError(err instanceof Error ? err.message : 'Could not delete assessment.')
    } finally {
      setDeleting(false)
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Learn → Practise → Prove"
        title="Assessments"
        subtitle="Record theory tests, coding challenges, SQL exercises, API tests, networking and Linux exercises, cybersecurity labs and project assessments. Results are calculated automatically."
        actions={
          <>
            <Button variant="secondary" icon={<Settings2 size={15} />} onClick={() => setTypeModal(true)}>Assessment types</Button>
            <Button variant="primary" icon={<Plus size={16} />} onClick={() => setFormState({ open: true, editing: null, skillId: skillFilter !== 'all' ? skillFilter : undefined })}>Add assessment</Button>
          </>
        }
      />

      {loading && <LoadingState cards={4} rows={4} label="Loading assessments" />}
      {error && <ErrorState message={error} onRetry={refetch} />}

      {!loading && !error && data && (
        <>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <StatCard label="Assessments recorded" value={assessments.length} hint={`${activeTypes.length} active assessment types`} icon={<ClipboardCheck size={19} />} tone="accent" />
            <StatCard label="Average score" value={formatPercent(average, 1)} hint="Average percentage across all assessments" icon={<CheckCircle2 size={19} />} tone="teal" progress={average ?? 0} />
            <StatCard label="Pass rate" value={formatPercent(passRate)} hint={`${passed} passed · ${failed} failed`} icon={<CheckCircle2 size={19} />} tone="green" progress={passRate ?? 0} />
            <StatCard label="Failed assessments" value={failed} hint="Failed results stay visible. Add an improvement plan." icon={<XCircle size={19} />} tone={failed ? 'rose' : 'neutral'} />
          </div>

          <Card>
            <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-[1fr_200px_200px_180px_auto]">
              <div className="relative">
                <Search size={14} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[var(--faint)]" />
                <input className="input !pl-8" placeholder="Search title, skill or mistakes…" value={search} onChange={(event) => setSearch(event.target.value)} />
              </div>
              <select className="select" value={typeFilter} onChange={(event) => setTypeFilter(event.target.value)} aria-label="Filter by type">
                <option value="all">All types</option>
                {Array.from(new Set(assessments.map((a) => a.assessment_type))).map((type) => <option key={type} value={type}>{type}</option>)}
              </select>
              <select className="select" value={skillFilter} onChange={(event) => setSkillFilter(event.target.value)} aria-label="Filter by skill">
                <option value="all">All skills</option>
                {data.skills.map((skill) => <option key={skill.id} value={String(skill.id)}>{skill.track_name ? `${skill.track_name} · ` : ''}{skill.name}</option>)}
              </select>
              <select className="select" value={resultFilter} onChange={(event) => setResultFilter(event.target.value)} aria-label="Filter by result">
                <option value="all">All results</option>
                <option value="passed">Passed only</option>
                <option value="failed">Failed only</option>
              </select>
              {skillFilter !== 'all' && <Button variant="ghost" size="sm" onClick={() => setSkillFilter('all')}>Clear skill filter</Button>}
            </div>
          </Card>

          {filtered.length === 0 ? (
            <EmptyState
              icon={<ClipboardCheck size={22} />}
              title={assessments.length ? 'No assessments match these filters' : 'No assessments recorded yet'}
              description="Every practical exercise should produce evidence. Add your first test or lab to see pass/fail results calculated automatically."
              action={<Button variant="primary" icon={<Plus size={15} />} onClick={() => setFormState({ open: true, editing: null, skillId: skillFilter !== 'all' ? skillFilter : undefined })}>Add assessment</Button>}
            />
          ) : (
            <div className="table-wrap">
              <table className="table">
                <thead>
                  <tr>
                    <th>Assessment</th>
                    <th>Skill / project</th>
                    <th>Date</th>
                    <th>Score</th>
                    <th>Result</th>
                    <th>Time</th>
                    <th>Notes</th>
                    <th className="text-right">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {filtered.map((item) => (
                    <tr key={item.id}>
                      <td className="min-w-[190px]">
                        <p className="font-semibold text-soft">{item.title}</p>
                        <p className="mt-0.5 text-[11px] muted">{item.assessment_type}</p>
                      </td>
                      <td className="min-w-[130px] text-xs">{item.skill_name || '—'}{item.project_name ? <><br /><span className="text-[11px] muted">{item.project_name}</span></> : null}</td>
                      <td className="whitespace-nowrap text-xs">{formatDate(item.assessment_date)}</td>
                      <td className="whitespace-nowrap font-semibold text-soft">{item.score} / {item.max_marks}</td>
                      <td><Badge tone={item.passed ? 'green' : 'rose'}>{formatPercent(item.percentage)} · {item.passed ? 'Passed' : 'Failed'}</Badge><p className="mt-1 text-[10.5px] muted">Pass mark {item.pass_mark}</p></td>
                      <td className="whitespace-nowrap text-xs">{formatMinutes(item.time_taken_minutes)}</td>
                      <td className="max-w-[260px] text-xs">
                        {item.mistakes && <p><span className="text-rose-300/80">Mistakes:</span> {item.mistakes}</p>}
                        {item.improvement_plan && <p className="mt-1"><span className="text-[#b8c0ff]">Plan:</span> {item.improvement_plan}</p>}
                        {item.evidence && <p className="mt-1 text-[11px] muted">Evidence: {item.evidence}</p>}
                        {!item.mistakes && !item.improvement_plan && !item.evidence && <span className="muted">—</span>}
                      </td>
                      <td>
                        <div className="flex justify-end gap-1">
                          <Button size="sm" variant="ghost" icon={<Edit3 size={13} />} onClick={() => setFormState({ open: true, editing: item })}>Edit</Button>
                          <Button size="sm" variant="ghost" icon={<Trash2 size={13} />} onClick={() => setDeleteTarget(item)}>Delete</Button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}

      <EntityForm
        open={formState.open}
        title={formState.editing ? 'Edit assessment' : 'Add assessment'}
        subtitle="Marks, percentage and pass/fail are calculated automatically from the maximum marks, score and pass mark."
        fields={fields}
        initial={
          formState.editing
            ? { ...formState.editing }
            : {
                title: '',
                assessment_type: activeTypes[0]?.name || 'Theory test',
                assessment_date: todayISO(),
                skill_id: formState.skillId || '',
                project_id: '',
                max_marks: 100,
                score: 0,
                pass_mark: 50,
                time_taken_minutes: 60,
                mistakes: '',
                improvement_plan: '',
                evidence: '',
              }
        }
        onClose={() => setFormState({ open: false, editing: null })}
        submitLabel={formState.editing ? 'Save assessment' : 'Record assessment'}
        onSubmit={save}
        wide
      />

      {typeModal && data && (
        <AssessmentTypesModal
          types={data.types}
          onClose={() => setTypeModal(false)}
          onChanged={refetch}
        />
      )}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete assessment?"
        message={`This will permanently remove “${deleteTarget?.title}”. The result will no longer count towards pass rate or average score.`}
        onConfirm={confirmDelete}
        onCancel={() => setDeleteTarget(null)}
        loading={deleting}
      />
    </div>
  )
}

function AssessmentTypesModal({ types, onClose, onChanged }: { types: AssessmentType[]; onClose: () => void; onChanged: () => Promise<void> }) {
  const { success, error: toastError } = useToast()
  const [name, setName] = useState('')
  const [busy, setBusy] = useState(false)

  const run = async (action: () => Promise<unknown>, message: string) => {
    setBusy(true)
    try {
      await action()
      success(message)
      await onChanged()
    } catch (err) {
      toastError(err instanceof Error ? err.message : 'Could not update assessment type.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal open title="Assessment types" subtitle="Add your own types, or archive and delete types you no longer use." onClose={onClose} footer={<Button variant="ghost" onClick={onClose}>Close</Button>}>
      <div className="space-y-4">
        <form
          className="flex gap-2"
          onSubmit={async (event) => {
            event.preventDefault()
            if (!name.trim()) return
            await run(() => api.post('/assessment-types', { name: name.trim() }), 'Assessment type added.')
            setName('')
          }}
        >
          <input className="input" value={name} onChange={(event) => setName(event.target.value)} placeholder="New assessment type, e.g. Bug bounty report" />
          <Button type="submit" variant="primary" loading={busy} icon={<Plus size={15} />}>Add</Button>
        </form>
        <div className="max-h-[55vh] space-y-2 overflow-y-auto pr-1">
          {types.length === 0 && <p className="text-xs muted">No assessment types yet.</p>}
          {types.map((type) => (
            <div key={type.id} className={`flex items-center justify-between gap-3 rounded-xl border border-[var(--border)] bg-black/20 px-3.5 py-2.5 ${type.archived ? 'opacity-60' : ''}`}>
              <div className="flex items-center gap-2">
                <span className="text-[13px] font-medium">{type.name}</span>
                {type.archived && <Badge tone="amber">Archived</Badge>}
              </div>
              <div className="flex gap-1">
                <Button size="sm" variant="ghost" icon={type.archived ? <RotateCcw size={13} /> : <Archive size={13} />} onClick={() => run(() => api.put(`/assessment-types/${type.id}`, { archived: !type.archived }), type.archived ? 'Type restored.' : 'Type archived.')}>{type.archived ? 'Restore' : 'Archive'}</Button>
                <Button size="sm" variant="ghost" icon={<Trash2 size={13} />} onClick={() => run(() => api.del(`/assessment-types/${type.id}`), 'Type deleted.')}>Delete</Button>
              </div>
            </div>
          ))}
        </div>
      </div>
    </Modal>
  )
}
