import { useMemo, useState, type FormEvent } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Archive, BookOpen, Edit3, FolderKanban, Plus, RotateCcw, Search, Shield, Trash2, Layers } from 'lucide-react'

import { api } from '../lib/api'
import { useToast } from '../lib/toast'
import { formatMinutes, formatPercent, statusLabel } from '../lib/format'
import { useFetch } from '../lib/hooks'
import type { Skill, Track } from '../lib/types'
import { EntityForm, type FieldDef } from '../components/EntityForm'
import { SkillDetailModal } from '../components/SkillDetail'
import { SkillFormModal } from '../components/SkillForm'
import { Badge, Button, Card, ConfirmDialog, EmptyState, ErrorState, LoadingState, PageHeader, ProgressBar, SectionHeading } from '../components/ui'

const colorOptions = [
  { label: 'Indigo', value: '#6366f1' },
  { label: 'Teal', value: '#14b8a6' },
  { label: 'Amber', value: '#f59e0b' },
  { label: 'Rose', value: '#fb7185' },
  { label: 'Violet', value: '#a78bfa' },
  { label: 'Sky', value: '#38bdf8' },
  { label: 'Green', value: '#34d399' },
]

const iconOptions = ['server', 'shield', 'cloud', 'code', 'database', 'terminal', 'network', 'book-open'].map((icon) => ({ label: icon, value: icon }))

const subjectIdeas = ['Data Structures', 'Machine Learning', 'Cloud Engineering', 'Mathematics', 'Ethical Hacking', 'Backend Engineering', 'English', 'Finance']

const trackFields: FieldDef[] = [
  { name: 'name', label: 'Track name', type: 'text', required: true, full: true, placeholder: 'e.g. Cloud Engineering' },
  { name: 'description', label: 'Description', type: 'textarea', rows: 2, placeholder: 'What is this track for?' },
  { name: 'color', label: 'Color', type: 'select', options: colorOptions },
  { name: 'icon', label: 'Icon', type: 'select', options: iconOptions },
  { name: 'priority', label: 'Priority (1 = equal top priority)', type: 'number', required: true, min: 1, max: 5, step: 1 },
  { name: 'archived', label: 'Archive this track', type: 'checkbox', full: true },
]

interface LearningBundle {
  tracks: Track[]
  skills: Skill[]
}

export function LearningTracker() {
  const { success, error: toastError } = useToast()
  const [searchParams, setSearchParams] = useSearchParams()
  const [trackFilter, setTrackFilter] = useState<string>('all')
  const [search, setSearch] = useState('')
  const [showArchived, setShowArchived] = useState(false)
  const [trackModal, setTrackModal] = useState<{ open: boolean; editing: Track | null }>({ open: false, editing: null })
  const [skillModal, setSkillModal] = useState<{ open: boolean; editing: Skill | null; defaultTrackId?: number }>({ open: false, editing: null })
  const [detailId, setDetailId] = useState<number | null>(() => {
    const value = Number(searchParams.get('skill'))
    return Number.isFinite(value) && value > 0 ? value : null
  })
  const [deleteTarget, setDeleteTarget] = useState<{ type: 'track' | 'skill'; id: number; title: string } | null>(null)
  const [deleting, setDeleting] = useState(false)
  const [quickName, setQuickName] = useState('')
  const [quickColor, setQuickColor] = useState('#6366f1')
  const [quickBusy, setQuickBusy] = useState(false)

  const { data, loading, error, refetch } = useFetch<LearningBundle>(async () => {
    const [tracks, skills] = await Promise.all([
      api.get<Track[]>('/tracks?include_archived=true'),
      api.get<Skill[]>('/skills?include_archived=true'),
    ])
    return { tracks, skills }
  }, [])

  const tracks = data?.tracks || []
  const activeTracks = tracks.filter((t) => !t.archived)
  const filteredSkills = useMemo(() => {
    const query = search.trim().toLowerCase()
    return (data?.skills || []).filter((skill) => {
      if (!showArchived && skill.archived) return false
      if (trackFilter !== 'all' && String(skill.track_id) !== trackFilter) return false
      if (query && !`${skill.name} ${skill.description} ${skill.track_name || ''}`.toLowerCase().includes(query)) return false
      return true
    })
  }, [data, trackFilter, search, showArchived])

  const closeDetail = () => {
    setDetailId(null)
    if (searchParams.get('skill')) setSearchParams({}, { replace: true })
  }

  const archiveTrack = async (track: Track) => {
    try {
      await api.put(`/tracks/${track.id}`, { archived: !track.archived })
      success(track.archived ? 'Track restored.' : 'Track archived.')
      await refetch()
    } catch (err) {
      toastError(err instanceof Error ? err.message : 'Could not update track.')
    }
  }

  const archiveSkill = async (skill: Skill) => {
    try {
      await api.put(`/skills/${skill.id}`, { archived: !skill.archived })
      success(skill.archived ? 'Skill restored.' : 'Skill archived.')
      await refetch()
    } catch (err) {
      toastError(err instanceof Error ? err.message : 'Could not update skill.')
    }
  }

  const confirmDelete = async () => {
    if (!deleteTarget) return
    setDeleting(true)
    try {
      if (deleteTarget.type === 'track') await api.del(`/tracks/${deleteTarget.id}`)
      else await api.del(`/skills/${deleteTarget.id}`)
      success(deleteTarget.type === 'track' ? 'Track deleted.' : 'Skill deleted.')
      setDeleteTarget(null)
      await refetch()
    } catch (err) {
      toastError(err instanceof Error ? err.message : 'Could not delete.')
    } finally {
      setDeleting(false)
    }
  }

  const createSubject = async (event: FormEvent) => {
    event.preventDefault()
    const name = quickName.trim()
    if (!name) return
    setQuickBusy(true)
    try {
      await api.post('/tracks', { name, description: '', color: quickColor, icon: 'book-open', priority: 1 })
      success(`“${name}” added. Open it to add skills and topics.`)
      setQuickName('')
      await refetch()
    } catch (err) {
      toastError(err instanceof Error ? err.message : 'Could not add the subject.')
    } finally {
      setQuickBusy(false)
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Learn → Skills"
        title="Learning Tracker"
        subtitle="Your own subjects, each with separate progress. Theory mastery asks “Can I explain it?”. Practical mastery asks “Can I apply it independently?”."
        actions={
          <>
            <Button variant="secondary" icon={<Layers size={15} />} onClick={() => setTrackModal({ open: true, editing: null })}>Add track</Button>
            <Button variant="primary" icon={<Plus size={16} />} disabled={activeTracks.length === 0} title={activeTracks.length === 0 ? 'Create a subject first' : undefined} onClick={() => setSkillModal({ open: true, editing: null, defaultTrackId: trackFilter !== 'all' ? Number(trackFilter) : activeTracks[0]?.id })}>Add skill</Button>
          </>
        }
      />

      {loading && <LoadingState cards={3} rows={4} label="Loading learning tracker" />}
      {error && <ErrorState message={error} onRetry={refetch} />}

      {!loading && !error && data && (
        <>
          <section>
            <SectionHeading title="Learning tracks" subtitle="Add, edit, archive or remove tracks. Skills are editable records, not a fixed list." />
            {tracks.length === 0 ? (
              <Card className="subject-start">
                <div className="flex items-start gap-3">
                  <span className="feature-icon flex h-10 w-10 shrink-0 items-center justify-center rounded-xl"><Layers size={19} /></span>
                  <div>
                    <h3 className="text-[15px] font-bold tracking-tight">Start with your own subject</h3>
                    <p className="mt-1 max-w-2xl text-xs leading-relaxed muted">
                      Nothing is predefined. Name any subject you want to learn, then add skills and topics under it at your own pace. Everything you add here is yours to edit or delete.
                    </p>
                  </div>
                </div>
                <form onSubmit={createSubject} className="mt-4 flex flex-col gap-2 sm:flex-row">
                  <input
                    className="input"
                    placeholder="e.g. Data Structures, Machine Learning, English…"
                    value={quickName}
                    onChange={(event) => setQuickName(event.target.value)}
                    aria-label="New subject name"
                  />
                  <Button type="submit" variant="primary" loading={quickBusy} icon={<Plus size={15} />} disabled={!quickName.trim()}>
                    Create subject
                  </Button>
                </form>
                <div className="mt-3 flex flex-wrap items-center gap-1.5">
                  <span className="mr-1 text-[10.5px] font-semibold uppercase tracking-wider text-[var(--faint)]">Ideas</span>
                  {subjectIdeas.map((idea) => (
                    <button key={idea} type="button" className="chip" onClick={() => setQuickName(idea)}>{idea}</button>
                  ))}
                </div>
                <div className="mt-3 flex flex-wrap items-center gap-2">
                  <span className="mr-1 text-[10.5px] font-semibold uppercase tracking-wider text-[var(--faint)]">Color</span>
                  {colorOptions.map((option) => (
                    <button
                      key={option.value}
                      type="button"
                      className={`h-6 w-6 rounded-full border border-white/20 transition ${quickColor === option.value ? 'scale-110 ring-2 ring-white/70' : 'opacity-70 hover:opacity-100'}`}
                      style={{ background: option.value }}
                      onClick={() => setQuickColor(option.value)}
                      aria-label={`Use ${option.label} for this subject`}
                      title={option.label}
                    />
                  ))}
                </div>
              </Card>
            ) : (
              <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
                {tracks.map((track) => {
                  const progress = track.progress
                  return (
                    <Card key={track.id} className={`card-hover ${track.archived ? 'opacity-60' : ''}`}>
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex items-center gap-3">
                          <span className="flex h-10 w-10 items-center justify-center rounded-xl" style={{ background: `${track.color}22`, color: track.color }}>
                            {track.icon === 'shield' ? <Shield size={19} /> : track.icon === 'server' ? <Layers size={19} /> : <BookOpen size={19} />}
                          </span>
                          <div>
                            <h3 className="text-[14px] font-bold">{track.name}</h3>
                            <div className="mt-0.5 flex items-center gap-1.5">
                              <Badge tone="neutral">Priority {track.priority}</Badge>
                              {track.archived && <Badge tone="amber">Archived</Badge>}
                            </div>
                          </div>
                        </div>
                        <span className="text-xl font-extrabold tracking-tight">{formatPercent(progress?.overall_progress)}</span>
                      </div>
                      {track.description && <p className="mt-2.5 text-xs leading-relaxed muted">{track.description}</p>}
                      <ProgressBar value={progress?.overall_progress || 0} className="mt-3" />
                      <div className="mt-3 grid grid-cols-2 gap-2 text-[11px]">
                        <div className="rounded-lg border border-[var(--border)] bg-black/20 p-2.5"><p className="text-[var(--faint)]">Theory</p><p className="mt-0.5 font-semibold">{formatPercent(progress?.theory_mastery)}</p></div>
                        <div className="rounded-lg border border-[var(--border)] bg-black/20 p-2.5"><p className="text-[var(--faint)]">Practical</p><p className="mt-0.5 font-semibold">{formatPercent(progress?.practical_mastery)}</p></div>
                      </div>
                      <p className="mt-2.5 text-[11px] muted">{progress?.skill_count ?? 0} active skills · {formatMinutes(progress?.study_minutes || 0)} studied</p>
                      <div className="mt-3.5 flex flex-wrap gap-1.5 border-t border-[var(--border)] pt-3">
                        <Button size="sm" variant="secondary" icon={<Plus size={13} />} onClick={() => setSkillModal({ open: true, editing: null, defaultTrackId: track.id })}>Add skill</Button>
                        <Button size="sm" variant="ghost" icon={<Edit3 size={13} />} onClick={() => setTrackModal({ open: true, editing: track })}>Edit</Button>
                        <Button size="sm" variant="ghost" icon={track.archived ? <RotateCcw size={13} /> : <Archive size={13} />} onClick={() => archiveTrack(track)}>{track.archived ? 'Restore' : 'Archive'}</Button>
                        <Button size="sm" variant="ghost" icon={<Trash2 size={13} />} onClick={() => setDeleteTarget({ type: 'track', id: track.id, title: track.name })}>Delete</Button>
                      </div>
                    </Card>
                  )
                })}
              </div>
            )}
          </section>

          <section>
            <SectionHeading
              title="Skills"
              subtitle="Open a skill to manage topics, resources, revisions and assessments."
              action={
                <div className="flex flex-wrap items-center gap-2">
                  <div className="relative">
                    <Search size={14} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[var(--faint)]" />
                    <input className="input !min-h-9 !w-48 !pl-8" placeholder="Search skills…" value={search} onChange={(event) => setSearch(event.target.value)} />
                  </div>
                  <select className="select !min-h-9 !w-auto" value={trackFilter} onChange={(event) => setTrackFilter(event.target.value)} aria-label="Filter by track">
                    <option value="all">All tracks</option>
                    {tracks.map((track) => <option key={track.id} value={String(track.id)}>{track.name}</option>)}
                  </select>
                  <label className="flex cursor-pointer items-center gap-1.5 text-xs muted"><input type="checkbox" className="checkbox" checked={showArchived} onChange={(event) => setShowArchived(event.target.checked)} />Archived</label>
                </div>
              }
            />
            {filteredSkills.length === 0 ? (
              <EmptyState
                icon={<BookOpen size={22} />}
                title={
                  activeTracks.length === 0
                    ? 'No subjects yet'
                    : (data?.skills.length ?? 0) === 0
                      ? 'No skills yet'
                      : 'No skills match these filters'
                }
                description={
                  activeTracks.length === 0
                    ? 'Create a subject above, then add skills and topics to it.'
                    : (data?.skills.length ?? 0) === 0
                      ? 'Add a skill under a subject to start tracking theory and practical mastery.'
                      : 'Clear the search or add a new skill under a subject.'
                }
                action={activeTracks.length > 0 ? <Button variant="primary" icon={<Plus size={15} />} onClick={() => setSkillModal({ open: true, editing: null, defaultTrackId: trackFilter !== 'all' ? Number(trackFilter) : undefined })}>Add skill</Button> : undefined}
              />
            ) : (
              <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
                {filteredSkills.map((skill) => (
                  <Card key={skill.id} className={`card-hover ${skill.archived ? 'opacity-60' : ''}`}>
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="truncate text-[14px] font-semibold">{skill.name}</h3>
                          {skill.archived && <Badge tone="amber">Archived</Badge>}
                        </div>
                        <p className="mt-1 text-[11px] muted">{skill.track_name || 'No track'} · Level {skill.current_level} → {skill.target_level} · Confidence {skill.confidence}/5</p>
                      </div>
                      <span className="shrink-0 text-lg font-extrabold">{formatPercent(skill.overall_mastery)}</span>
                    </div>
                    {skill.description && <p className="mt-2 text-xs leading-relaxed muted">{skill.description}</p>}
                    <div className="mt-3 grid gap-2.5">
                      <div>
                        <div className="mb-1 flex justify-between text-[11px]"><span className="muted">Theory mastery</span><span>{skill.theory_mastery}%</span></div>
                        <ProgressBar value={skill.theory_mastery} />
                      </div>
                      <div>
                        <div className="mb-1 flex justify-between text-[11px]"><span className="muted">Practical mastery</span><span>{skill.practical_mastery}%</span></div>
                        <ProgressBar value={skill.practical_mastery} tone="green" />
                      </div>
                    </div>
                    <p className="mt-2.5 text-[11px] muted">{skill.topics_completed || 0}/{skill.topics_total || 0} topics completed · {skill.topics_remaining || 0} remaining</p>
                    <div className="mt-3.5 flex flex-wrap gap-1.5 border-t border-[var(--border)] pt-3">
                      <Button size="sm" variant="primary" icon={<BookOpen size={13} />} onClick={() => setDetailId(skill.id)}>Open</Button>
                      <Button size="sm" variant="ghost" icon={<Edit3 size={13} />} onClick={() => setSkillModal({ open: true, editing: skill })}>Edit</Button>
                      <Button size="sm" variant="ghost" icon={skill.archived ? <RotateCcw size={13} /> : <Archive size={13} />} onClick={() => archiveSkill(skill)}>{skill.archived ? 'Restore' : 'Archive'}</Button>
                      <Button size="sm" variant="ghost" icon={<Trash2 size={13} />} onClick={() => setDeleteTarget({ type: 'skill', id: skill.id, title: skill.name })}>Delete</Button>
                    </div>
                  </Card>
                ))}
              </div>
            )}
          </section>
        </>
      )}

      <EntityForm
        open={trackModal.open}
        title={trackModal.editing ? 'Edit track' : 'Add learning track'}
        subtitle="Tracks are editable. Give each track a priority of 1 to keep them equal."
        fields={trackFields}
        initial={trackModal.editing ? { ...trackModal.editing } : { name: '', description: '', color: '#6366f1', icon: 'book-open', priority: 1, archived: false }}
        onClose={() => setTrackModal({ open: false, editing: null })}
        submitLabel={trackModal.editing ? 'Save track' : 'Add track'}
        onSubmit={async (values) => {
          if (trackModal.editing) {
            await api.put(`/tracks/${trackModal.editing.id}`, values)
            success('Track updated.')
          } else {
            await api.post('/tracks', values)
            success('Track added.')
          }
          setTrackModal({ open: false, editing: null })
          await refetch()
        }}
      />

      <SkillFormModal
        open={skillModal.open}
        editing={skillModal.editing}
        tracks={tracks}
        defaultTrackId={skillModal.defaultTrackId}
        onClose={() => setSkillModal({ open: false, editing: null })}
        onSaved={refetch}
      />

      <SkillDetailModal
        skillId={detailId}
        onClose={closeDetail}
        onEdit={(skill) => {
          closeDetail()
          setSkillModal({ open: true, editing: skill })
        }}
        onChanged={refetch}
      />

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title={deleteTarget?.type === 'track' ? 'Delete track?' : 'Delete skill?'}
        message={
          deleteTarget?.type === 'track'
            ? `“${deleteTarget.title}” can only be deleted when it has no skills. Archive it instead to keep its history. Continue?`
            : `This will permanently remove “${deleteTarget?.title}” with its topics, resources and revisions. Assessments keep their history without the skill link.`
        }
        onConfirm={confirmDelete}
        onCancel={() => setDeleteTarget(null)}
        loading={deleting}
      />
    </div>
  )
}
