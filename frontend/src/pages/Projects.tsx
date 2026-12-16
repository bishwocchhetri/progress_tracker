import { useState, type FormEvent } from 'react'
import { Check, Edit3, ExternalLink, FolderKanban, GitBranch, ListChecks, Plus, Rocket, Trash2 } from 'lucide-react'

import { api } from '../lib/api'
import { useToast } from '../lib/toast'
import { formatDate, formatPercent, statusLabel, statusTone, todayISO } from '../lib/format'
import { useFetch } from '../lib/hooks'
import type { Milestone, Project, ProjectTask, Skill } from '../lib/types'
import { EntityForm, type FieldDef } from '../components/EntityForm'
import { Badge, Button, Card, ConfirmDialog, EmptyState, ErrorState, LoadingState, PageHeader, ProgressBar, SectionHeading, StatCard } from '../components/ui'

interface ProjectBundle {
  projects: Project[]
  skills: Skill[]
}

export function Projects() {
  const { success, error: toastError } = useToast()
  const [formState, setFormState] = useState<{ open: boolean; editing: Project | null }>({ open: false, editing: null })
  const [deleteTarget, setDeleteTarget] = useState<Project | null>(null)
  const [deleting, setDeleting] = useState(false)
  const [statusFilter, setStatusFilter] = useState('all')

  const { data, loading, error, refetch } = useFetch<ProjectBundle>(async () => {
    const [projects, skills] = await Promise.all([api.get<Project[]>('/projects'), api.get<Skill[]>('/skills')])
    return { projects, skills }
  }, [])

  const fields: FieldDef[] = [
    { name: 'name', label: 'Project name', type: 'text', required: true, full: true, placeholder: 'e.g. Personal Progress OS API' },
    { name: 'description', label: 'Description', type: 'textarea', rows: 2 },
    { name: 'category', label: 'Category', type: 'text', required: true, placeholder: 'Backend, Cybersecurity, Data…' },
    { name: 'technologies', label: 'Technologies', type: 'tags', placeholder: 'Python, FastAPI, PostgreSQL, Docker', help: 'Separate technologies with commas.' },
    { name: 'start_date', label: 'Start date', type: 'date', required: true },
    { name: 'deadline', label: 'Deadline', type: 'date' },
    { name: 'status', label: 'Status', type: 'select', options: ['planned', 'in_progress', 'on_hold', 'completed', 'archived'].map((s) => ({ label: statusLabel(s), value: s })) },
    { name: 'github_url', label: 'GitHub URL', type: 'text', placeholder: 'https://github.com/…' },
    { name: 'documentation', label: 'Documentation', type: 'textarea', rows: 2, placeholder: 'Docs link or notes' },
    { name: 'manual_completion', label: 'Manual completion fallback (%)', type: 'number', min: 0, max: 100, step: 1, help: 'Used only when the project has no milestones and no project tasks. Add milestones for real measurement.' },
    { name: 'skill_ids', label: 'Related skills', type: 'multiselect', full: true, options: (data?.skills || []).map((s) => ({ label: `${s.track_name || 'No track'} · ${s.name}`, value: s.id })) },
  ]

  const projects = data?.projects || []
  const filtered = statusFilter === 'all' ? projects : projects.filter((p) => p.effective_status === statusFilter || p.status === statusFilter)

  const save = async (values: Record<string, unknown>) => {
    if (formState.editing) {
      await api.put(`/projects/${formState.editing.id}`, values)
      success('Project updated.')
    } else {
      await api.post('/projects', values)
      success('Project created.')
    }
    setFormState({ open: false, editing: null })
    await refetch()
  }

  const confirmDelete = async () => {
    if (!deleteTarget) return
    setDeleting(true)
    try {
      await api.del(`/projects/${deleteTarget.id}`)
      success('Project deleted.')
      setDeleteTarget(null)
      await refetch()
    } catch (err) {
      toastError(err instanceof Error ? err.message : 'Could not delete project.')
    } finally {
      setDeleting(false)
    }
  }

  const active = projects.filter((p) => ['planned', 'in_progress', 'on_hold'].includes(p.effective_status)).length
  const completed = projects.filter((p) => p.effective_status === 'completed').length
  const overdue = projects.filter((p) => p.effective_status === 'overdue').length
  const average = projects.length ? projects.reduce((sum, p) => sum + p.completion_percentage, 0) / projects.length : 0

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Build → Prove"
        title="Projects"
        subtitle="Track several projects at the same time. Completion comes from milestones (preferred) or project tasks, so a project is never marked complete before the work is done."
        actions={<Button variant="primary" icon={<Plus size={16} />} onClick={() => setFormState({ open: true, editing: null })}>Add project</Button>}
      />

      {loading && <LoadingState cards={4} rows={4} label="Loading projects" />}
      {error && <ErrorState message={error} onRetry={refetch} />}

      {!loading && !error && data && (
        <>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <StatCard label="Active projects" value={active} hint={`${projects.length} projects in total`} icon={<FolderKanban size={19} />} tone="accent" />
            <StatCard label="Delivered projects" value={completed} hint="100% of milestones or project tasks done" icon={<Rocket size={19} />} tone="green" />
            <StatCard label="Overdue projects" value={overdue} hint="Past deadline and not complete" icon={<ListChecks size={19} />} tone={overdue ? 'rose' : 'neutral'} />
            <StatCard label="Average completion" value={formatPercent(average)} hint="Average across all projects" icon={<GitBranch size={19} />} tone="teal" progress={average} />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap gap-1.5">
              {['all', 'planned', 'in_progress', 'on_hold', 'completed', 'overdue', 'archived'].map((status) => (
                <button key={status} className={`tab-btn ${statusFilter === status ? 'active' : ''}`} onClick={() => setStatusFilter(status)}>
                  {status === 'all' ? 'All' : statusLabel(status)}
                </button>
              ))}
            </div>
            <Button variant="primary" size="sm" icon={<Plus size={14} />} onClick={() => setFormState({ open: true, editing: null })}>Add project</Button>
          </div>

          {filtered.length === 0 ? (
            <EmptyState
              icon={<FolderKanban size={22} />}
              title={projects.length ? 'No projects match this status' : 'No projects yet'}
              description="Add a project, then add milestones or project tasks. Completion is calculated from the work you finish."
              action={<Button variant="primary" icon={<Plus size={15} />} onClick={() => setFormState({ open: true, editing: null })}>Add project</Button>}
            />
          ) : (
            <div className="space-y-4">
              {filtered.map((project) => (
                <ProjectCard
                  key={project.id}
                  project={project}
                  onEdit={() => setFormState({ open: true, editing: project })}
                  onDelete={() => setDeleteTarget(project)}
                  onChanged={refetch}
                />
              ))}
            </div>
          )}
        </>
      )}

      <EntityForm
        open={formState.open}
        title={formState.editing ? 'Edit project' : 'Add project'}
        subtitle="Add milestones or project tasks after saving. A project with open milestones stays in progress even if you set its status to completed."
        fields={fields}
        initial={
          formState.editing
            ? { ...formState.editing }
            : { name: '', description: '', category: 'General', technologies: [], start_date: todayISO(), deadline: '', status: 'planned', github_url: '', documentation: '', manual_completion: 0, skill_ids: [] }
        }
        onClose={() => setFormState({ open: false, editing: null })}
        submitLabel={formState.editing ? 'Save project' : 'Create project'}
        onSubmit={save}
        wide
      />

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete project?"
        message={`This will permanently remove “${deleteTarget?.name}” with its milestones and project tasks. Linked assessments stay, but lose their project link.`}
        onConfirm={confirmDelete}
        onCancel={() => setDeleteTarget(null)}
        loading={deleting}
      />
    </div>
  )
}

function ProjectCard({ project, onEdit, onDelete, onChanged }: { project: Project; onEdit: () => void; onDelete: () => void; onChanged: () => Promise<void> }) {
  const { success, error: toastError } = useToast()
  const [milestoneTitle, setMilestoneTitle] = useState('')
  const [milestoneDue, setMilestoneDue] = useState('')
  const [taskTitle, setTaskTitle] = useState('')
  const [taskDue, setTaskDue] = useState('')
  const [busy, setBusy] = useState(false)

  const run = async (action: () => Promise<unknown>, message: string) => {
    setBusy(true)
    try {
      await action()
      success(message)
      await onChanged()
    } catch (err) {
      toastError(err instanceof Error ? err.message : 'Could not update project.')
    } finally {
      setBusy(false)
    }
  }

  const addMilestone = async (event: FormEvent) => {
    event.preventDefault()
    if (!milestoneTitle.trim()) return
    await run(() => api.post(`/projects/${project.id}/milestones`, { title: milestoneTitle.trim(), due_date: milestoneDue || null }), 'Milestone added.')
    setMilestoneTitle('')
    setMilestoneDue('')
  }

  const addTask = async (event: FormEvent) => {
    event.preventDefault()
    if (!taskTitle.trim()) return
    await run(() => api.post(`/projects/${project.id}/tasks`, { title: taskTitle.trim(), due_date: taskDue || null, status: 'pending' }), 'Project task added.')
    setTaskTitle('')
    setTaskDue('')
  }

  const toggleMilestone = (milestone: Milestone) => run(() => api.put(`/milestones/${milestone.id}`, { completed: !milestone.completed }), milestone.completed ? 'Milestone reopened.' : 'Milestone completed.')
  const deleteMilestone = (milestone: Milestone) => run(() => api.del(`/milestones/${milestone.id}`), 'Milestone deleted.')
  const updateTaskStatus = (task: ProjectTask, status: string) => run(() => api.put(`/project-tasks/${task.id}`, { status }), 'Project task updated.')
  const deleteTask = (task: ProjectTask) => run(() => api.del(`/project-tasks/${task.id}`), 'Project task deleted.')

  return (
    <Card className="card-hover">
      <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-base font-bold tracking-tight">{project.name}</h3>
            <Badge tone={statusTone(project.effective_status)}>{statusLabel(project.effective_status)}</Badge>
            <Badge tone="neutral">{project.category}</Badge>
          </div>
          {project.description && <p className="mt-2 max-w-3xl text-xs leading-relaxed muted">{project.description}</p>}
          <div className="mt-2.5 flex flex-wrap items-center gap-2">
            {project.technologies.map((tech) => <span key={tech} className="chip">{tech}</span>)}
            {project.skills.map((skill) => <span key={skill.id} className="chip !border-indigo-400/20 !bg-indigo-400/[0.07]">{skill.name}</span>)}
          </div>
          <p className="mt-2.5 text-[11.5px] muted">
            {formatDate(project.start_date, { day: 'numeric', month: 'short', year: 'numeric' })} → {project.deadline ? formatDate(project.deadline, { day: 'numeric', month: 'short', year: 'numeric' }) : 'No deadline'}
            {project.github_url ? ' · GitHub link attached' : ''}
          </p>
          {project.github_url && (
            <a className="link mt-2 inline-flex items-center gap-1.5 text-xs" href={project.github_url} target="_blank" rel="noreferrer">
              <ExternalLink size={13} /> Open GitHub repository
            </a>
          )}
          {project.documentation && <p className="mt-2 rounded-xl border border-[var(--border)] bg-black/20 p-3 text-xs leading-relaxed text-soft">Documentation: {project.documentation}</p>}
        </div>
        <div className="shrink-0 lg:w-56">
          <div className="flex items-end justify-between gap-2">
            <div>
              <p className="eyebrow">Completion</p>
              <p className="mt-1 text-3xl font-extrabold tracking-tight">{formatPercent(project.completion_percentage)}</p>
            </div>
            <div className="flex gap-1">
              <Button size="sm" variant="ghost" icon={<Edit3 size={13} />} onClick={onEdit}>Edit</Button>
              <Button size="sm" variant="ghost" icon={<Trash2 size={13} />} onClick={onDelete}>Delete</Button>
            </div>
          </div>
          <ProgressBar value={project.completion_percentage} tone={project.effective_status === 'completed' ? 'green' : project.effective_status === 'overdue' ? 'rose' : ''} className="mt-2" />
          <p className="mt-2 text-[11px] leading-snug muted">
            {project.milestones.length ? `Measured from ${project.milestones.length} milestone(s)` : project.tasks.length ? `Measured from ${project.tasks.length} project task(s)` : 'No milestones or tasks yet. Add one for measurable progress.'}
          </p>
        </div>
      </div>

      <div className="mt-5 grid gap-5 border-t border-[var(--border)] pt-5 lg:grid-cols-2">
        <div>
          <SectionHeading title="Milestones" subtitle={`${project.milestones.filter((m) => m.completed).length}/${project.milestones.length} complete`} />
          {project.milestones.length === 0 ? (
            <p className="mb-3 rounded-xl border border-dashed border-[var(--border-strong)] p-3 text-xs muted">No milestones yet. Milestones are the preferred way to measure completion.</p>
          ) : (
            <div className="mb-3 space-y-2">
              {project.milestones.map((milestone) => (
                <div key={milestone.id} className="flex items-center gap-2.5 rounded-xl border border-[var(--border)] bg-black/20 px-3 py-2.5">
                  <button className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-md border transition ${milestone.completed ? 'border-emerald-400/50 bg-emerald-400/20 text-emerald-300' : 'border-[var(--border-strong)] text-transparent hover:border-[var(--accent)]'}`} onClick={() => toggleMilestone(milestone)} aria-label="Toggle milestone">
                    <Check size={13} />
                  </button>
                  <div className="min-w-0 flex-1">
                    <p className={`text-[12.5px] ${milestone.completed ? 'text-[var(--muted)] line-through decoration-white/20' : 'font-medium'}`}>{milestone.title}</p>
                    {milestone.due_date && <p className="mt-0.5 text-[10.5px] muted">Due {formatDate(milestone.due_date, { day: 'numeric', month: 'short' })}</p>}
                  </div>
                  <button className="btn btn-ghost btn-icon !h-7 !w-7" onClick={() => deleteMilestone(milestone)} aria-label="Delete milestone"><Trash2 size={13} /></button>
                </div>
              ))}
            </div>
          )}
          <form onSubmit={addMilestone} className="grid gap-2 sm:grid-cols-[1fr_130px_auto]">
            <input className="input !min-h-9" value={milestoneTitle} onChange={(event) => setMilestoneTitle(event.target.value)} placeholder="New milestone" />
            <input className="input !min-h-9" type="date" value={milestoneDue} onChange={(event) => setMilestoneDue(event.target.value)} aria-label="Milestone due date" />
            <Button type="submit" size="sm" variant="secondary" loading={busy} icon={<Plus size={13} />}>Add</Button>
          </form>
        </div>

        <div>
          <SectionHeading title="Project tasks" subtitle={`${project.tasks.filter((t) => t.status === 'completed').length}/${project.tasks.length} complete`} />
          {project.tasks.length === 0 ? (
            <p className="mb-3 rounded-xl border border-dashed border-[var(--border-strong)] p-3 text-xs muted">No project tasks yet. Use tasks when the work is not split into milestones.</p>
          ) : (
            <div className="mb-3 space-y-2">
              {project.tasks.map((task) => (
                <div key={task.id} className="flex items-center gap-2.5 rounded-xl border border-[var(--border)] bg-black/20 px-3 py-2.5">
                  <div className="min-w-0 flex-1">
                    <p className={`text-[12.5px] ${task.status === 'completed' ? 'text-[var(--muted)] line-through decoration-white/20' : 'font-medium'}`}>{task.title}</p>
                    {task.due_date && <p className="mt-0.5 text-[10.5px] muted">Due {formatDate(task.due_date, { day: 'numeric', month: 'short' })}</p>}
                  </div>
                  <select className="select !min-h-8 !w-auto !py-1 text-xs" value={task.status} onChange={(event) => updateTaskStatus(task, event.target.value)} aria-label="Task status">
                    <option value="pending">Pending</option>
                    <option value="in_progress">In progress</option>
                    <option value="completed">Completed</option>
                  </select>
                  <button className="btn btn-ghost btn-icon !h-7 !w-7" onClick={() => deleteTask(task)} aria-label="Delete project task"><Trash2 size={13} /></button>
                </div>
              ))}
            </div>
          )}
          <form onSubmit={addTask} className="grid gap-2 sm:grid-cols-[1fr_130px_auto]">
            <input className="input !min-h-9" value={taskTitle} onChange={(event) => setTaskTitle(event.target.value)} placeholder="New project task" />
            <input className="input !min-h-9" type="date" value={taskDue} onChange={(event) => setTaskDue(event.target.value)} aria-label="Task due date" />
            <Button type="submit" size="sm" variant="secondary" loading={busy} icon={<Plus size={13} />}>Add</Button>
          </form>
        </div>
      </div>
    </Card>
  )
}
