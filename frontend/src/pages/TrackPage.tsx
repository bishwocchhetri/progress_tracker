import { useMemo, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { ArrowLeft, ArrowRight, BookOpen, ClipboardCheck, Plus, Shield, Target, Timer } from 'lucide-react'

import { api } from '../lib/api'
import { addDaysISO, formatDate, formatMinutes, formatPercent, formatShortDate, statusLabel, statusTone, todayISO } from '../lib/format'
import { useFetch } from '../lib/hooks'
import type { Assessment, Goal, Skill, StudySession, Track } from '../lib/types'
import { BarSeriesChart, ChartFrame } from '../components/Charts'
import { SkillFormModal } from '../components/SkillForm'
import { Badge, Button, Card, EmptyState, ErrorState, LoadingState, PageHeader, ProgressBar, SectionHeading, StatCard } from '../components/ui'

interface TrackBundle {
  tracks: Track[]
  skills: Skill[]
  goals: Goal[]
  assessments: Assessment[]
  sessions: StudySession[]
}

export function TrackPage() {
  const { trackId } = useParams()
  const navigate = useNavigate()
  const id = Number(trackId)
  const [skillModal, setSkillModal] = useState(false)

  const { data, loading, error, refetch } = useFetch<TrackBundle>(async () => {
    const today = todayISO()
    const [tracks, skills, goals, assessments, sessions] = await Promise.all([
      api.get<Track[]>('/tracks?include_archived=true'),
      api.get<Skill[]>(`/skills?track_id=${id}&include_archived=true`),
      api.get<Goal[]>(`/goals?track_id=${id}`),
      api.get<Assessment[]>('/assessments'),
      api.get<StudySession[]>(`/sessions?track_id=${id}&date_from=${addDaysISO(today, -59)}&date_to=${today}`),
    ])
    return { tracks, skills, goals, assessments, sessions }
  }, [id])

  const track = data?.tracks.find((item) => item.id === id)
  const skills = data?.skills || []
  const activeSkills = skills.filter((skill) => !skill.archived)

  const skillIds = useMemo(() => new Set(skills.map((skill) => skill.id)), [skills])
  const assessments = (data?.assessments || []).filter((item) => item.skill_id && skillIds.has(item.skill_id))
  const sessions = data?.sessions || []

  const skillMinutes = useMemo(() => {
    const map = new Map<string, number>()
    for (const session of sessions) {
      const key = session.skill_name || 'Unassigned skill'
      map.set(key, (map.get(key) || 0) + session.actual_minutes)
    }
    return Array.from(map.entries()).map(([name, minutes]) => ({ name, minutes })).sort((a, b) => b.minutes - a.minutes).slice(0, 8)
  }, [sessions])

  if (loading) return <LoadingState cards={4} rows={4} label="Loading track" />
  if (error) return <ErrorState message={error} onRetry={refetch} />
  if (!track) {
    return (
      <EmptyState
        icon={<BookOpen size={22} />}
        title="Track not found"
        description="This learning track may have been deleted. Open Learning Tracker to see your current tracks."
        action={<Button variant="primary" onClick={() => navigate('/learning')}>Open Learning Tracker</Button>}
      />
    )
  }

  const progress = track.progress
  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Learning track"
        title={track.name}
        subtitle={track.description || 'A technical learning track measured by theory mastery and practical mastery, with the same formula as every other track.'}
        actions={
          <>
            <Button variant="ghost" icon={<ArrowLeft size={15} />} onClick={() => navigate('/learning')}>All tracks</Button>
            <Button variant="primary" icon={<Plus size={15} />} onClick={() => setSkillModal(true)}>Add skill</Button>
          </>
        }
      />

      <Card className="hero-panel border-0">
        <div className="flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex items-start gap-4">
            <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl" style={{ background: `${track.color}25`, color: track.color }}>
              {track.icon === 'shield' ? <Shield size={26} /> : <BookOpen size={26} />}
            </span>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-xl font-extrabold tracking-tight">{track.name}</h2>
                <Badge tone="accent">Priority {track.priority}</Badge>
                {track.archived && <Badge tone="amber">Archived</Badge>}
              </div>
              <p className="mt-2 max-w-2xl text-sm leading-relaxed muted">{track.description || 'No description yet. Edit this track in Learning Tracker.'}</p>
              <div className="mt-3 flex flex-wrap gap-2">
                <span className="chip">{progress?.skill_count ?? activeSkills.length} active skills</span>
                <span className="chip">{formatMinutes(progress?.study_minutes || 0)} studied all time</span>
                <span className="chip">Theory {formatPercent(progress?.theory_mastery)}</span>
                <span className="chip">Practical {formatPercent(progress?.practical_mastery)}</span>
              </div>
            </div>
          </div>
          <div className="flex items-center gap-5 lg:flex-col lg:items-end">
            <div className="text-left lg:text-right">
              <p className="eyebrow">Overall progress</p>
              <p className="mt-1 text-4xl font-extrabold tracking-tight">{formatPercent(progress?.overall_progress)}</p>
            </div>
            <ProgressBar value={progress?.overall_progress || 0} className="w-48" />
          </div>
        </div>
      </Card>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Theory mastery" value={formatPercent(progress?.theory_mastery)} hint="Can I explain the concept?" icon={<BookOpen size={19} />} tone="accent" progress={progress?.theory_mastery || 0} />
        <StatCard label="Practical mastery" value={formatPercent(progress?.practical_mastery)} hint="Can I independently apply it?" icon={<Target size={19} />} tone="green" progress={progress?.practical_mastery || 0} />
        <StatCard label="Study time (all time)" value={formatMinutes(progress?.study_minutes || 0)} hint={`${sessions.length} sessions in the last 60 days`} icon={<Timer size={19} />} tone="teal" />
        <StatCard label="Assessments" value={assessments.length} hint={`${assessments.filter((a) => a.passed).length} passed · ${formatPercent(assessments.length ? (assessments.filter((a) => a.passed).length / assessments.length) * 100 : null)} pass rate`} icon={<ClipboardCheck size={19} />} tone="violet" />
      </div>

      <div className="grid gap-5 xl:grid-cols-[1.35fr_0.65fr]">
        <div className="space-y-5">
          <section>
            <SectionHeading title="Skills in this track" subtitle="Open a skill in Learning Tracker to manage topics, resources, revisions and assessments." action={<Button size="sm" variant="secondary" icon={<Plus size={14} />} onClick={() => setSkillModal(true)}>Add skill</Button>} />
            {activeSkills.length === 0 ? (
              <EmptyState icon={<BookOpen size={22} />} title="No active skills in this track" description="Add a skill to start measuring theory and practical mastery." action={<Button variant="primary" icon={<Plus size={15} />} onClick={() => setSkillModal(true)}>Add skill</Button>} />
            ) : (
              <div className="grid gap-4 md:grid-cols-2">
                {activeSkills.map((skill) => (
                  <Card key={skill.id} className="card-hover">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <h3 className="truncate text-[14px] font-semibold">{skill.name}</h3>
                        <p className="mt-1 text-[11px] muted">Level {skill.current_level} → {skill.target_level} · Confidence {skill.confidence}/5</p>
                      </div>
                      <span className="shrink-0 text-lg font-extrabold">{formatPercent(skill.overall_mastery)}</span>
                    </div>
                    {skill.description && <p className="mt-2 text-xs leading-relaxed muted">{skill.description}</p>}
                    <div className="mt-3 grid gap-2.5">
                      <div><div className="mb-1 flex justify-between text-[11px]"><span className="muted">Theory</span><span>{skill.theory_mastery}%</span></div><ProgressBar value={skill.theory_mastery} /></div>
                      <div><div className="mb-1 flex justify-between text-[11px]"><span className="muted">Practical</span><span>{skill.practical_mastery}%</span></div><ProgressBar value={skill.practical_mastery} tone="green" /></div>
                    </div>
                    <div className="mt-3 flex items-center justify-between gap-2">
                      <span className="text-[11px] muted">{skill.topics_completed || 0}/{skill.topics_total || 0} topics</span>
                      <Link to={`/learning?skill=${skill.id}`} className="btn btn-secondary btn-sm">Open skill <ArrowRight size={13} /></Link>
                    </div>
                  </Card>
                ))}
              </div>
            )}
          </section>

          <ChartFrame title="Study minutes by skill — last 60 days" subtitle="Actual minutes from tasks and manual sessions in this track.">
            {skillMinutes.length ? (
              <BarSeriesChart data={skillMinutes} xKey="name" series={[{ key: 'minutes', name: 'Minutes', color: track.color }]} horizontal height={Math.max(200, skillMinutes.length * 40)} />
            ) : (
              <EmptyState icon={<Timer size={20} />} title="No study sessions in this track yet" description="Complete a task or log a manual study session in the planner." />
            )}
          </ChartFrame>

          <section>
            <SectionHeading title="Goals for this track" subtitle="Yearly, monthly and weekly goals linked to this track." />
            {!data?.goals.length ? (
              <EmptyState icon={<Target size={20} />} title="No goals linked to this track" description="Create a goal and choose this track to see it here." action={<Button variant="secondary" onClick={() => navigate('/weekly')}>Open goals</Button>} />
            ) : (
              <div className="grid gap-3 md:grid-cols-2">
                {data.goals.map((goal) => (
                  <Card key={goal.id} className="card-hover">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="truncate text-[13px] font-semibold">{goal.title}</p>
                        <p className="mt-0.5 text-[11px] muted">{statusLabel(goal.level)} goal · due {formatDate(goal.deadline)}</p>
                      </div>
                      <Badge tone={statusTone(goal.effective_status)}>{statusLabel(goal.effective_status)}</Badge>
                    </div>
                    <ProgressBar value={goal.completion_percentage} className="mt-3" />
                    <p className="mt-1.5 text-[11px] muted">{formatPercent(goal.completion_percentage)} · {goal.target_value !== null ? `${goal.actual_value}/${goal.target_value} ${goal.target_unit}` : 'No numeric target'}</p>
                  </Card>
                ))}
              </div>
            )}
          </section>
        </div>

        <div className="space-y-5">
          <Card>
            <SectionHeading title="Track assessments" subtitle="Recorded assessments linked to skills in this track." action={<Button size="sm" variant="ghost" onClick={() => navigate('/assessments')}>All <ArrowRight size={13} /></Button>} />
            {assessments.length === 0 ? (
              <p className="rounded-xl border border-dashed border-[var(--border-strong)] p-4 text-xs muted">No assessments for this track yet.</p>
            ) : (
              <div className="space-y-2.5">
                {assessments.slice(0, 8).map((item) => (
                  <div key={item.id} className="flex items-start justify-between gap-3 rounded-xl border border-[var(--border)] bg-black/20 p-3">
                    <div className="min-w-0">
                      <p className="truncate text-[12.5px] font-semibold">{item.title}</p>
                      <p className="mt-0.5 text-[11px] muted">{item.assessment_type} · {formatShortDate(item.assessment_date)}</p>
                    </div>
                    <Badge tone={item.passed ? 'green' : 'rose'}>{formatPercent(item.percentage)}</Badge>
                  </div>
                ))}
              </div>
            )}
          </Card>

          <Card>
            <SectionHeading title="Recent study sessions" subtitle="Last 60 days in this track." />
            {sessions.length === 0 ? (
              <p className="rounded-xl border border-dashed border-[var(--border-strong)] p-4 text-xs muted">No study sessions recorded yet.</p>
            ) : (
              <div className="space-y-2">
                {sessions.slice(0, 8).map((session) => (
                  <div key={session.id} className="flex items-center justify-between gap-3 rounded-xl border border-[var(--border)] bg-black/20 px-3 py-2.5">
                    <div className="min-w-0">
                      <p className="truncate text-[12px] font-semibold">{session.skill_name || 'Unassigned skill'}</p>
                      <p className="mt-0.5 text-[10.5px] muted">{formatShortDate(session.session_date)} · {session.source === 'task' ? 'Task' : 'Manual session'}</p>
                    </div>
                    <span className="shrink-0 text-xs font-semibold">{formatMinutes(session.actual_minutes)}</span>
                  </div>
                ))}
              </div>
            )}
          </Card>

          <Card>
            <SectionHeading title="Keep the two tracks balanced" />
            <p className="text-xs leading-relaxed muted">
              Backend Engineering and Ethical Hacking both start with priority 1. Progress is measured the same way for each: average theory mastery and practical mastery across active skills. Add practical labs and coding tasks to both tracks so watching tutorials never counts as mastery.
            </p>
            <div className="mt-3 flex flex-wrap gap-2">
              <Button size="sm" variant="secondary" onClick={() => navigate('/planner')}>Plan a task</Button>
              <Button size="sm" variant="secondary" onClick={() => navigate('/assessments')}>Log an assessment</Button>
            </div>
          </Card>
        </div>
      </div>

      <SkillFormModal open={skillModal} editing={null} tracks={data?.tracks || [track]} defaultTrackId={track.id} onClose={() => setSkillModal(false)} onSaved={refetch} />
    </div>
  )
}
