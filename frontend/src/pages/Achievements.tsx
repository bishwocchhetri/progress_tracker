import { useMemo, useState } from 'react'
import { Award, CheckCircle2, Edit3, Flame, Medal, Plus, ShieldCheck, Sparkles, Star, Target, Trash2, Trophy } from 'lucide-react'

import { api } from '../lib/api'
import { useAuth } from '../lib/auth'
import { useToast } from '../lib/toast'
import { formatDate, formatPercent, todayISO } from '../lib/format'
import { useFetch } from '../lib/hooks'
import type { Achievement, AchievementSummary } from '../lib/types'
import { EntityForm, type FieldDef } from '../components/EntityForm'
import { Badge, Button, Card, ConfirmDialog, EmptyState, ErrorState, LoadingState, Notice, PageHeader, ProgressBar, SectionHeading, StatCard } from '../components/ui'

const categories = [
  'Learning milestones',
  'Coding achievements',
  'Cybersecurity labs',
  'Projects',
  'Certifications',
  'Academic performance',
  'Personal development',
  'Financial milestones',
]

const badgeOptions = ['star', 'trophy', 'medal', 'award', 'flame', 'target', 'rocket', 'shield-check', 'database', 'wallet', 'book-open', 'check-check'].map((badge) => ({ label: badge, value: badge }))

function BadgeIcon({ badge }: { badge: string }) {
  if (badge === 'trophy') return <Trophy size={18} />
  if (badge === 'medal') return <Medal size={18} />
  if (badge === 'flame') return <Flame size={18} />
  if (badge === 'shield-check') return <ShieldCheck size={18} />
  if (badge === 'target') return <Target size={18} />
  if (badge === 'rocket') return <Sparkles size={18} />
  if (badge === 'award') return <Award size={18} />
  return <Star size={18} />
}

interface AchievementBundle {
  achievements: Achievement[]
  summary: AchievementSummary
}

export function Achievements() {
  const { user } = useAuth()
  const { success, error: toastError } = useToast()
  const [formState, setFormState] = useState<{ open: boolean; editing: Achievement | null }>({ open: false, editing: null })
  const [categoryFilter, setCategoryFilter] = useState('all')
  const [verifiedFilter, setVerifiedFilter] = useState('all')
  const [deleteTarget, setDeleteTarget] = useState<Achievement | null>(null)
  const [deleting, setDeleting] = useState(false)

  const { data, loading, error, refetch } = useFetch<AchievementBundle>(async () => {
    const [achievements, summary] = await Promise.all([
      api.get<Achievement[]>('/achievements'),
      api.get<AchievementSummary>('/achievements/summary'),
    ])
    return { achievements, summary }
  }, [])

  const achievements = data?.achievements || []
  const summary = data?.summary
  const presentCategories = Array.from(new Set(achievements.map((a) => a.category)))
  const categoryOptions = Array.from(new Set([...categories, ...presentCategories])).map((category) => ({ label: category, value: category }))

  const fields: FieldDef[] = [
    { name: 'title', label: 'Achievement title', type: 'text', required: true, full: true, placeholder: 'e.g. Completed OWASP Top 10 labs' },
    { name: 'description', label: 'Description', type: 'textarea', rows: 2 },
    { name: 'category', label: 'Category', type: 'select', required: true, allowCustom: true, maxLength: 80, options: categoryOptions, help: 'Pick a category or choose “Add your own…” to create a custom one.' },
    { name: 'achieved_on', label: 'Achievement date', type: 'date', required: true },
    { name: 'badge', label: 'Badge icon', type: 'select', options: badgeOptions },
    { name: 'xp', label: 'XP value', type: 'number', required: true, min: 0, max: 10000, step: 1, help: 'XP is added only when the achievement is verified.' },
    { name: 'evidence', label: 'Evidence', type: 'textarea', rows: 2, placeholder: 'What proves this achievement? Link, report, screenshot, certificate number…' },
    { name: 'verified', label: 'Verified', type: 'checkbox', full: true, help: 'Only verified achievements add XP. Manual achievements start unverified until you check the evidence.' },
  ]

  const filtered = useMemo(
    () =>
      achievements.filter((item) => {
        if (categoryFilter !== 'all' && item.category !== categoryFilter) return false
        if (verifiedFilter === 'verified' && !item.verified) return false
        if (verifiedFilter === 'pending' && item.verified) return false
        return true
      }),
    [achievements, categoryFilter, verifiedFilter],
  )
  const gamification = user?.gamification_enabled && (summary?.gamification_enabled ?? true)

  const save = async (values: Record<string, unknown>) => {
    if (formState.editing) {
      await api.put(`/achievements/${formState.editing.id}`, values)
      success('Achievement updated.')
    } else {
      await api.post('/achievements', values)
      success('Achievement saved.')
    }
    setFormState({ open: false, editing: null })
    await refetch()
  }

  const toggleVerified = async (item: Achievement) => {
    try {
      await api.put(`/achievements/${item.id}`, { verified: !item.verified })
      success(item.verified ? 'Achievement unverified. XP removed.' : 'Achievement verified. XP added.')
      await refetch()
    } catch (err) {
      toastError(err instanceof Error ? err.message : 'Could not update achievement.')
    }
  }

  const confirmDelete = async () => {
    if (!deleteTarget) return
    setDeleting(true)
    try {
      await api.del(`/achievements/${deleteTarget.id}`)
      success('Achievement deleted.')
      setDeleteTarget(null)
      await refetch()
    } catch (err) {
      toastError(err instanceof Error ? err.message : 'Could not delete achievement.')
    } finally {
      setDeleting(false)
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Prove → Recognise"
        title="Achievements"
        subtitle="A real history of learning milestones, coding work, cybersecurity labs, projects, certifications, academic results, personal development and financial milestones."
        actions={<Button variant="primary" icon={<Plus size={16} />} onClick={() => setFormState({ open: true, editing: null })}>Add achievement</Button>}
      />

      {loading && <LoadingState cards={4} rows={4} label="Loading achievements" />}
      {error && <ErrorState message={error} onRetry={refetch} />}

      {!loading && !error && data && summary && (
        <>
          {!gamification && (
            <Notice tone="amber">
              Gamification is turned off in Settings. Achievements and evidence are still recorded. XP and level are hidden until you enable gamification.
            </Notice>
          )}

          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {gamification ? (
              <>
                <StatCard label="Level" value={summary.level} hint={`${summary.xp_total} verified XP · ${summary.xp_to_next_level} XP to level ${summary.level + 1}`} icon={<Trophy size={19} />} tone="amber" progress={summary.level_progress} />
                <StatCard label="Study streak" value={`${summary.streak_days} days`} hint="Consecutive days with a logged study session" icon={<Flame size={19} />} tone="rose" />
              </>
            ) : (
              <>
                <StatCard label="Achievements" value={summary.achievement_count} hint="All recorded achievements" icon={<Award size={19} />} tone="amber" />
                <StatCard label="Study streak" value={`${summary.streak_days} days`} hint="Consecutive days with a logged study session" icon={<Flame size={19} />} tone="rose" />
              </>
            )}
            <StatCard label="Verified" value={summary.verified_count} hint="Verified records can add XP when gamification is on" icon={<CheckCircle2 size={19} />} tone="green" />
            <StatCard label="Pending verification" value={summary.pending_verification} hint="Manual achievements waiting for evidence review" icon={<Star size={19} />} tone="violet" />
          </div>

          <Card>
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-semibold muted">Category:</span>
              <button className={`tab-btn ${categoryFilter === 'all' ? 'active' : ''}`} onClick={() => setCategoryFilter('all')}>All ({achievements.length})</button>
              {presentCategories.map((category) => (
                <button key={category} className={`tab-btn ${categoryFilter === category ? 'active' : ''}`} onClick={() => setCategoryFilter(category)}>
                  {category} ({summary.categories[category] || 0})
                </button>
              ))}
            </div>
            <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-[var(--border)] pt-3">
              <span className="text-xs font-semibold muted">Verification:</span>
              {[['all', 'All'], ['verified', 'Verified'], ['pending', 'Pending']].map(([key, label]) => (
                <button key={key} className={`tab-btn ${verifiedFilter === key ? 'active' : ''}`} onClick={() => setVerifiedFilter(key)}>{label}</button>
              ))}
            </div>
          </Card>

          {filtered.length === 0 ? (
            <EmptyState
              icon={<Award size={22} />}
              title={achievements.length ? 'No achievements match these filters' : 'No achievements yet'}
              description="Verified completed tasks, passed assessments and finished projects earn automatic achievements. You can also add one with real evidence."
              action={<Button variant="primary" icon={<Plus size={15} />} onClick={() => setFormState({ open: true, editing: null })}>Add achievement</Button>}
            />
          ) : (
            <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
              {filtered.map((item) => (
                <Card key={item.id} className="card-hover">
                  <div className="flex items-start gap-3">
                    <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-amber-400/10 text-amber-300"><BadgeIcon badge={item.badge} /></span>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <h3 className="text-[14px] font-bold leading-snug">{item.title}</h3>
                      </div>
                      <p className="mt-1 text-[11px] muted">{item.category} · {formatDate(item.achieved_on)}</p>
                    </div>
                  </div>
                  {item.description && <p className="mt-3 text-xs leading-relaxed muted">{item.description}</p>}
                  {item.evidence && <p className="mt-2 rounded-xl border border-[var(--border)] bg-black/20 p-2.5 text-[11.5px] leading-relaxed text-soft">Evidence: {item.evidence}</p>}
                  <div className="mt-3 flex flex-wrap items-center gap-1.5">
                    {item.auto_awarded && <Badge tone="teal">Auto-awarded</Badge>}
                    {item.verified ? <Badge tone="green"><CheckCircle2 size={11} /> Verified</Badge> : <Badge tone="amber">Pending verification</Badge>}
                    {gamification && item.verified && <Badge tone="violet">+{item.xp} XP</Badge>}
                  </div>
                  <div className="mt-4 flex flex-wrap gap-1.5 border-t border-[var(--border)] pt-3">
                    <Button size="sm" variant={item.verified ? 'ghost' : 'secondary'} icon={<ShieldCheck size={13} />} onClick={() => toggleVerified(item)}>{item.verified ? 'Unverify' : 'Verify'}</Button>
                    <Button size="sm" variant="ghost" icon={<Edit3 size={13} />} onClick={() => setFormState({ open: true, editing: item })}>Edit</Button>
                    <span className="flex-1" />
                    <Button size="sm" variant="ghost" icon={<Trash2 size={13} />} onClick={() => setDeleteTarget(item)}>Delete</Button>
                  </div>
                </Card>
              ))}
            </div>
          )}

          <Card>
            <SectionHeading title="How XP works" subtitle="XP must reward real, verified outcomes." />
            <p className="text-xs leading-relaxed muted">
              Automatic achievements are created only from database outcomes: completed tasks, measured goals, passed assessments, fully completed projects, study streaks and logged income. They are verified automatically and show auto-awarded. Manual achievements start unverified and add no XP until you verify the evidence. If gamification is disabled, XP and levels are hidden but the achievement history stays.
            </p>
          </Card>
        </>
      )}

      <EntityForm
        open={formState.open}
        title={formState.editing ? 'Edit achievement' : 'Add achievement'}
        subtitle="Use real evidence. Manual achievements start unverified so XP is never added for unproven claims."
        fields={fields}
        initial={
          formState.editing
            ? { ...formState.editing }
            : { title: '', description: '', category: 'Learning milestones', achieved_on: todayISO(), badge: 'star', xp: 25, evidence: '', verified: false }
        }
        onClose={() => setFormState({ open: false, editing: null })}
        submitLabel={formState.editing ? 'Save achievement' : 'Add achievement'}
        onSubmit={save}
        wide
      />

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete achievement?"
        message={`This will permanently remove “${deleteTarget?.title}” from your achievement history.`}
        onConfirm={confirmDelete}
        onCancel={() => setDeleteTarget(null)}
        loading={deleting}
      />
    </div>
  )
}
