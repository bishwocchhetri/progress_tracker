import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { BookOpen, Check, Edit3, HeartPulse, Plus, Settings2, Sparkles, Target, Trash2 } from 'lucide-react'

import { api } from '../lib/api'
import { useAuth } from '../lib/auth'
import { useToast } from '../lib/toast'
import { addDaysISO, formatDate, todayISO } from '../lib/format'
import { useFetch } from '../lib/hooks'
import type { Book, Habit, PersonalMilestone } from '../lib/types'
import { EntityForm, type FieldDef } from '../components/EntityForm'
import { Badge, Button, Card, ConfirmDialog, EmptyState, ErrorState, LoadingState, PageHeader, ProgressBar, SectionHeading, StatCard, Tabs } from '../components/ui'

type PersonalTab = 'reading' | 'habits' | 'milestones'

const moduleLabels: Record<string, string> = {
  reading: 'Reading tracker',
  english: 'English communication',
  fitness: 'Fitness',
  football: 'Football',
  chess: 'Chess',
  habits: 'Daily habits',
  milestones: 'Personal milestones',
}

const habitCategories = [
  { label: 'Personal / daily habit', value: 'personal', module: 'habits' },
  { label: 'Reading', value: 'reading', module: 'reading' },
  { label: 'English communication', value: 'english', module: 'english' },
  { label: 'Fitness', value: 'fitness', module: 'fitness' },
  { label: 'Football', value: 'football', module: 'football' },
  { label: 'Chess', value: 'chess', module: 'chess' },
]

interface PersonalBundle {
  books: Book[]
  habits: Habit[]
  milestones: PersonalMilestone[]
}

export function Personal() {
  const { user } = useAuth()
  const navigate = useNavigate()
  const { success, error: toastError } = useToast()
  const modules = user?.modules || {}
  const [tab, setTab] = useState<PersonalTab>('reading')
  const [bookModal, setBookModal] = useState<{ open: boolean; editing: Book | null }>({ open: false, editing: null })
  const [habitModal, setHabitModal] = useState<{ open: boolean; editing: Habit | null }>({ open: false, editing: null })
  const [milestoneModal, setMilestoneModal] = useState<{ open: boolean; editing: PersonalMilestone | null }>({ open: false, editing: null })
  const [deleteState, setDeleteState] = useState<{ type: 'book' | 'habit' | 'milestone'; id: number; title: string } | null>(null)
  const [deleting, setDeleting] = useState(false)

  const { data, loading, error, refetch } = useFetch<PersonalBundle>(async () => {
    const [books, habits, milestones] = await Promise.all([
      api.get<Book[]>('/books'),
      api.get<Habit[]>('/habits'),
      api.get<PersonalMilestone[]>('/personal-milestones'),
    ])
    return { books, habits, milestones }
  }, [])

  const books = data?.books || []
  const habits = data?.habits || []
  const milestones = data?.milestones || []
  const today = todayISO()

  const enabledCategories = useMemo(
    () => habitCategories.filter((category) => modules[category.module] !== false),
    [modules],
  )
  const visibleHabits = useMemo(
    () => habits.filter((habit) => modules[habitCategories.find((c) => c.value === habit.category)?.module || 'habits'] !== false),
    [habits, modules],
  )
  const hiddenHabitCount = habits.length - visibleHabits.length

  const bookFields: FieldDef[] = [
    { name: 'title', label: 'Book title', type: 'text', required: true, full: true },
    { name: 'author', label: 'Author', type: 'text' },
    { name: 'status', label: 'Status', type: 'select', options: [{ label: 'Want to read', value: 'want_to_read' }, { label: 'Reading', value: 'reading' }, { label: 'Completed', value: 'completed' }] },
    { name: 'total_pages', label: 'Total pages', type: 'number', min: 0, step: 1 },
    { name: 'pages_read', label: 'Pages read', type: 'number', min: 0, step: 1 },
    { name: 'started_on', label: 'Started on', type: 'date' },
    { name: 'completed_on', label: 'Completed on', type: 'date' },
    { name: 'rating', label: 'Rating (1–5)', type: 'number', min: 1, max: 5, step: 1 },
    { name: 'notes', label: 'Notes', type: 'textarea', rows: 2 },
  ]

  const customHabitCategories = Array.from(new Set(habits.map((habit) => habit.category))).filter(
    (value) => value && !habitCategories.some((category) => category.value === value),
  )
  const habitCategoryOptions = [
    ...habitCategories.map((c) => ({ label: `${c.label}${modules[c.module] === false ? ' (module disabled)' : ''}`, value: c.value })),
    ...customHabitCategories.map((value) => ({ label: value, value })),
  ]
  const customMilestoneCategories = Array.from(new Set(milestones.map((milestone) => milestone.category))).filter(
    (value) => value && !habitCategories.some((category) => category.value === value),
  )
  const milestoneCategoryOptions = [
    ...habitCategories.map((c) => ({ label: c.label, value: c.value })),
    ...customMilestoneCategories.map((value) => ({ label: value, value })),
  ]

  const habitFields: FieldDef[] = [
    { name: 'name', label: 'Habit name', type: 'text', required: true, full: true, placeholder: 'e.g. Solve 5 chess puzzles' },
    { name: 'description', label: 'Description', type: 'textarea', rows: 2 },
    { name: 'category', label: 'Category', type: 'select', required: true, allowCustom: true, maxLength: 60, options: habitCategoryOptions, help: 'Choose a module category or “Add your own…” for a custom focus. Custom categories follow the Daily habits module.' },
    { name: 'frequency_per_week', label: 'Target days per week', type: 'number', required: true, min: 1, max: 7, step: 1 },
    { name: 'active', label: 'Active habit', type: 'checkbox', full: true },
  ]

  const milestoneFields: FieldDef[] = [
    { name: 'title', label: 'Milestone title', type: 'text', required: true, full: true, placeholder: 'e.g. Give a 5-minute English talk' },
    { name: 'description', label: 'Description', type: 'textarea', rows: 2 },
    { name: 'category', label: 'Category', type: 'select', required: true, allowCustom: true, maxLength: 60, options: milestoneCategoryOptions, help: 'Pick a category or choose “Add your own…” to type a custom one.' },
    { name: 'target_date', label: 'Target date', type: 'date' },
    { name: 'achieved_on', label: 'Achieved on', type: 'date' },
    { name: 'achieved', label: 'Achieved', type: 'checkbox', full: true },
    { name: 'evidence', label: 'Evidence', type: 'textarea', rows: 2, placeholder: 'What proves it?' },
  ]

  const confirmDelete = async () => {
    if (!deleteState) return
    setDeleting(true)
    try {
      if (deleteState.type === 'book') await api.del(`/books/${deleteState.id}`)
      else if (deleteState.type === 'habit') await api.del(`/habits/${deleteState.id}`)
      else await api.del(`/personal-milestones/${deleteState.id}`)
      success(`${deleteState.type === 'milestone' ? 'Personal milestone' : deleteState.type} deleted.`)
      setDeleteState(null)
      await refetch()
    } catch (err) {
      toastError(err instanceof Error ? err.message : 'Could not delete record.')
    } finally {
      setDeleting(false)
    }
  }

  const toggleToday = async (habit: Habit) => {
    const log = habit.logs.find((item) => item.log_date === today && item.completed)
    try {
      if (log) {
        await api.del(`/habit-logs/${log.id}`)
        success('Today’s check-in removed.')
      } else {
        await api.post(`/habits/${habit.id}/logs`, { log_date: today, completed: true, value: 1 })
        success('Habit marked done for today.')
      }
      await refetch()
    } catch (err) {
      toastError(err instanceof Error ? err.message : 'Could not update habit log.')
    }
  }

  const toggleMilestone = async (milestone: PersonalMilestone) => {
    try {
      await api.put(`/personal-milestones/${milestone.id}`, {
        achieved: !milestone.achieved,
        achieved_on: milestone.achieved ? null : today,
      })
      success(milestone.achieved ? 'Milestone reopened.' : 'Milestone achieved.')
      await refetch()
    } catch (err) {
      toastError(err instanceof Error ? err.message : 'Could not update milestone.')
    }
  }

  const allModules = Object.keys(moduleLabels)
  const enabledCount = allModules.filter((key) => modules[key] !== false).length

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Life → Personal growth"
        title="Personal Development"
        subtitle="Optional modules for reading, English communication, fitness, football, chess, daily habits and personal milestones. Enable or disable any module in Settings."
        actions={<Button variant="secondary" icon={<Settings2 size={15} />} onClick={() => navigate('/settings')}>Module settings</Button>}
      />

      <Card>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-sm font-semibold">Modules</p>
            <p className="mt-1 text-xs muted">{enabledCount} of {allModules.length} personal-development modules are enabled.</p>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {allModules.map((key) => (
              <Badge key={key} tone={modules[key] !== false ? 'teal' : 'neutral'}>{moduleLabels[key]}: {modules[key] !== false ? 'On' : 'Off'}</Badge>
            ))}
          </div>
        </div>
      </Card>

      <Tabs<PersonalTab>
        active={tab}
        onChange={setTab}
        tabs={[
          { key: 'reading', label: 'Reading tracker', count: books.length },
          { key: 'habits', label: 'Habits & practices', count: visibleHabits.length },
          { key: 'milestones', label: 'Personal milestones', count: milestones.length },
        ]}
      />

      {loading && <LoadingState cards={4} rows={4} label="Loading personal development" />}
      {error && <ErrorState message={error} onRetry={refetch} />}

      {!loading && !error && data && (
        <>
          {tab === 'reading' && (
            modules.reading === false ? (
              <EmptyState icon={<BookOpen size={22} />} title="Reading tracker is disabled" description="Enable the Reading tracker module in Settings to use books and reading progress." action={<Button variant="primary" onClick={() => navigate('/settings')}>Open Settings</Button>} />
            ) : (
              <div className="space-y-5">
                <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
                  <StatCard label="Books completed" value={books.filter((b) => b.status === 'completed').length} hint={`${books.length} books in the tracker`} icon={<BookOpen size={19} />} tone="green" />
                  <StatCard label="Currently reading" value={books.filter((b) => b.status === 'reading').length} hint="Books in progress" icon={<Sparkles size={19} />} tone="accent" />
                  <StatCard label="Want to read" value={books.filter((b) => b.status === 'want_to_read').length} hint="Reading list" icon={<Target size={19} />} tone="violet" />
                  <StatCard label="Pages read" value={books.reduce((sum, b) => sum + b.pages_read, 0)} hint="Across all books" icon={<Check size={19} />} tone="teal" />
                </div>
                <SectionHeading title="Books" subtitle="Track progress, completion dates and ratings." action={<Button variant="primary" size="sm" icon={<Plus size={14} />} onClick={() => setBookModal({ open: true, editing: null })}>Add book</Button>} />
                {books.length === 0 ? (
                  <EmptyState icon={<BookOpen size={22} />} title="No books yet" description="Add a book you are reading or want to read." action={<Button variant="primary" icon={<Plus size={15} />} onClick={() => setBookModal({ open: true, editing: null })}>Add book</Button>} />
                ) : (
                  <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
                    {books.map((book) => {
                      const pct = book.total_pages > 0 ? Math.min(100, (book.pages_read / book.total_pages) * 100) : book.status === 'completed' ? 100 : 0
                      return (
                        <Card key={book.id} className="card-hover">
                          <div className="flex items-start justify-between gap-3">
                            <div className="min-w-0">
                              <h3 className="text-[14px] font-bold">{book.title}</h3>
                              <p className="mt-0.5 text-[11px] muted">{book.author || 'Unknown author'}</p>
                            </div>
                            <Badge tone={book.status === 'completed' ? 'green' : book.status === 'reading' ? 'accent' : 'neutral'}>{book.status === 'completed' ? 'Completed' : book.status === 'reading' ? 'Reading' : 'Want to read'}</Badge>
                          </div>
                          {book.total_pages > 0 && <><ProgressBar value={pct} tone={book.status === 'completed' ? 'green' : ''} className="mt-3" /><p className="mt-1.5 text-[11px] muted">{book.pages_read}/{book.total_pages} pages · {Math.round(pct)}%</p></>}
                          {book.completed_on && <p className="mt-1.5 text-[11px] muted">Completed {formatDate(book.completed_on)}{book.rating ? ` · Rated ${book.rating}/5` : ''}</p>}
                          {book.notes && <p className="mt-2 text-[11.5px] leading-relaxed muted">{book.notes}</p>}
                          <div className="mt-3.5 flex gap-1.5 border-t border-[var(--border)] pt-3">
                            <Button size="sm" variant="ghost" icon={<Edit3 size={13} />} onClick={() => setBookModal({ open: true, editing: book })}>Edit</Button>
                            <span className="flex-1" />
                            <Button size="sm" variant="ghost" icon={<Trash2 size={13} />} onClick={() => setDeleteState({ type: 'book', id: book.id, title: book.title })}>Delete</Button>
                          </div>
                        </Card>
                      )
                    })}
                  </div>
                )}
              </div>
            )
          )}

          {tab === 'habits' && (
            modules.habits === false && modules.reading === false && modules.english === false && modules.fitness === false && modules.football === false && modules.chess === false ? (
              <EmptyState icon={<HeartPulse size={22} />} title="All habit modules are disabled" description="Enable daily habits or one of the personal modules in Settings." action={<Button variant="primary" onClick={() => navigate('/settings')}>Open Settings</Button>} />
            ) : (
              <div className="space-y-5">
                <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
                  <StatCard label="Active habits" value={visibleHabits.filter((h) => h.active).length} hint={`${visibleHabits.length} visible habits`} icon={<HeartPulse size={19} />} tone="accent" />
                  <StatCard label="Done today" value={visibleHabits.filter((h) => h.logs.some((l) => l.log_date === today && l.completed)).length} hint={`${visibleHabits.length} habits to check in`} icon={<Check size={19} />} tone="green" />
                  <StatCard label="Best current streak" value={`${Math.max(0, ...visibleHabits.map((h) => h.current_streak))} days`} hint="Consecutive check-in days" icon={<Sparkles size={19} />} tone="amber" />
                  <StatCard label="Hidden by modules" value={hiddenHabitCount} hint="Habits in disabled categories stay saved but hidden" icon={<Settings2 size={19} />} tone="neutral" />
                </div>
                {hiddenHabitCount > 0 && (
                  <div className="rounded-xl border border-amber-400/25 bg-amber-400/[0.07] px-4 py-3 text-xs text-amber-200">
                    {hiddenHabitCount} habit(s) are hidden because their module is disabled in Settings. They are not deleted.
                  </div>
                )}
                <SectionHeading title="Daily habits and practices" subtitle="Check in once per day. Streaks use consecutive completed days ending today or yesterday." action={<Button variant="primary" size="sm" icon={<Plus size={14} />} onClick={() => setHabitModal({ open: true, editing: null })}>Add habit</Button>} />
                {visibleHabits.length === 0 ? (
                  <EmptyState icon={<HeartPulse size={22} />} title="No habits yet" description="Add a daily habit or a practice for English, fitness, football or chess." action={<Button variant="primary" icon={<Plus size={15} />} onClick={() => setHabitModal({ open: true, editing: null })}>Add habit</Button>} />
                ) : (
                  <div className="grid gap-4 md:grid-cols-2">
                    {visibleHabits.map((habit) => {
                      const doneToday = habit.logs.some((log) => log.log_date === today && log.completed)
                      const days = Array.from({ length: 7 }, (_, index) => addDaysISO(today, -6 + index))
                      return (
                        <Card key={habit.id} className={`card-hover ${habit.active ? '' : 'opacity-65'}`}>
                          <div className="flex items-start justify-between gap-3">
                            <div className="min-w-0">
                              <div className="flex flex-wrap items-center gap-2">
                                <h3 className="text-[14px] font-semibold">{habit.name}</h3>
                                <Badge tone="neutral">{habitCategories.find((c) => c.value === habit.category)?.label || habit.category}</Badge>
                                {!habit.active && <Badge tone="amber">Paused</Badge>}
                              </div>
                              <p className="mt-1 text-[11px] muted">{habit.frequency_per_week} days per week · current streak {habit.current_streak} day(s)</p>
                            </div>
                            <div className="flex gap-1">
                              <Button size="sm" variant="ghost" icon={<Edit3 size={13} />} onClick={() => setHabitModal({ open: true, editing: habit })}>Edit</Button>
                              <Button size="sm" variant="ghost" icon={<Trash2 size={13} />} onClick={() => setDeleteState({ type: 'habit', id: habit.id, title: habit.name })}>Delete</Button>
                            </div>
                          </div>
                          {habit.description && <p className="mt-2 text-xs leading-relaxed muted">{habit.description}</p>}
                          <div className="mt-3.5 flex items-center justify-between gap-3">
                            <div className="flex items-center gap-1.5">
                              {days.map((day) => {
                                const done = habit.logs.some((log) => log.log_date === day && log.completed)
                                return (
                                  <div key={day} className={`flex h-8 w-8 flex-col items-center justify-center rounded-lg border text-[9px] font-semibold ${done ? 'border-emerald-400/40 bg-emerald-400/15 text-emerald-200' : 'border-[var(--border)] bg-black/20 text-[var(--faint)]'}`} title={day}>
                                    {new Date(`${day}T00:00:00`).toLocaleDateString('en-IN', { weekday: 'narrow' })}
                                    <span className="text-[8px] opacity-70">{day.slice(8)}</span>
                                  </div>
                                )
                              })}
                            </div>
                            <Button size="sm" variant={doneToday ? 'secondary' : 'primary'} icon={doneToday ? undefined : <Check size={13} />} onClick={() => toggleToday(habit)}>
                              {doneToday ? 'Undo today' : 'Mark done today'}
                            </Button>
                          </div>
                        </Card>
                      )
                    })}
                  </div>
                )}
              </div>
            )
          )}

          {tab === 'milestones' && (
            modules.milestones === false ? (
              <EmptyState icon={<Target size={22} />} title="Personal milestones module is disabled" description="Enable Personal milestones in Settings to track non-technical goals." action={<Button variant="primary" onClick={() => navigate('/settings')}>Open Settings</Button>} />
            ) : (
              <div className="space-y-5">
                <SectionHeading title="Personal milestones" subtitle="Non-technical outcomes with dates and evidence." action={<Button variant="primary" size="sm" icon={<Plus size={14} />} onClick={() => setMilestoneModal({ open: true, editing: null })}>Add milestone</Button>} />
                {milestones.length === 0 ? (
                  <EmptyState icon={<Target size={22} />} title="No personal milestones yet" description="Add a milestone such as giving an English talk, finishing a fitness challenge or entering a chess tournament." action={<Button variant="primary" icon={<Plus size={15} />} onClick={() => setMilestoneModal({ open: true, editing: null })}>Add milestone</Button>} />
                ) : (
                  <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
                    {milestones.map((milestone) => (
                      <Card key={milestone.id} className="card-hover">
                        <div className="flex items-start justify-between gap-3">
                          <div>
                            <h3 className="text-[14px] font-semibold">{milestone.title}</h3>
                            <div className="mt-1 flex flex-wrap gap-1.5">
                              <Badge tone="neutral">{milestoneCategories(milestone.category)}</Badge>
                              <Badge tone={milestone.achieved ? 'green' : 'amber'}>{milestone.achieved ? 'Achieved' : 'Open'}</Badge>
                            </div>
                          </div>
                          <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${milestone.achieved ? 'bg-emerald-400/15 text-emerald-300' : 'bg-white/5 text-[var(--muted)]'}`}><Target size={17} /></span>
                        </div>
                        {milestone.description && <p className="mt-2 text-xs leading-relaxed muted">{milestone.description}</p>}
                        <p className="mt-2 text-[11px] muted">{milestone.target_date ? `Target ${formatDate(milestone.target_date)}` : 'No target date'}{milestone.achieved_on ? ` · Achieved ${formatDate(milestone.achieved_on)}` : ''}</p>
                        {milestone.evidence && <p className="mt-1.5 text-[11.5px] muted">Evidence: {milestone.evidence}</p>}
                        <div className="mt-3.5 flex flex-wrap gap-1.5 border-t border-[var(--border)] pt-3">
                          <Button size="sm" variant={milestone.achieved ? 'ghost' : 'secondary'} icon={<Check size={13} />} onClick={() => toggleMilestone(milestone)}>{milestone.achieved ? 'Reopen' : 'Mark achieved'}</Button>
                          <Button size="sm" variant="ghost" icon={<Edit3 size={13} />} onClick={() => setMilestoneModal({ open: true, editing: milestone })}>Edit</Button>
                          <span className="flex-1" />
                          <Button size="sm" variant="ghost" icon={<Trash2 size={13} />} onClick={() => setDeleteState({ type: 'milestone', id: milestone.id, title: milestone.title })}>Delete</Button>
                        </div>
                      </Card>
                    ))}
                  </div>
                )}
              </div>
            )
          )}
        </>
      )}

      <EntityForm
        open={bookModal.open}
        title={bookModal.editing ? 'Edit book' : 'Add book'}
        fields={bookFields}
        initial={bookModal.editing ? { ...bookModal.editing } : { title: '', author: '', status: 'want_to_read', total_pages: 0, pages_read: 0, started_on: '', completed_on: '', rating: '', notes: '' }}
        onClose={() => setBookModal({ open: false, editing: null })}
        submitLabel={bookModal.editing ? 'Save book' : 'Add book'}
        onSubmit={async (values) => {
          if (bookModal.editing) { await api.put(`/books/${bookModal.editing.id}`, values); success('Book updated.') }
          else { await api.post('/books', values); success('Book added.') }
          setBookModal({ open: false, editing: null })
          await refetch()
        }}
      />

      <EntityForm
        open={habitModal.open}
        title={habitModal.editing ? 'Edit habit' : 'Add habit'}
        fields={habitFields}
        initial={habitModal.editing ? { ...habitModal.editing } : { name: '', description: '', category: enabledCategories[0]?.value || 'personal', frequency_per_week: 7, active: true }}
        onClose={() => setHabitModal({ open: false, editing: null })}
        submitLabel={habitModal.editing ? 'Save habit' : 'Add habit'}
        onSubmit={async (values) => {
          if (habitModal.editing) { await api.put(`/habits/${habitModal.editing.id}`, values); success('Habit updated.') }
          else { await api.post('/habits', values); success('Habit added.') }
          setHabitModal({ open: false, editing: null })
          await refetch()
        }}
      />

      <EntityForm
        open={milestoneModal.open}
        title={milestoneModal.editing ? 'Edit personal milestone' : 'Add personal milestone'}
        fields={milestoneFields}
        initial={milestoneModal.editing ? { ...milestoneModal.editing } : { title: '', description: '', category: 'personal', target_date: '', achieved_on: '', achieved: false, evidence: '' }}
        onClose={() => setMilestoneModal({ open: false, editing: null })}
        submitLabel={milestoneModal.editing ? 'Save milestone' : 'Add milestone'}
        onSubmit={async (values) => {
          if (milestoneModal.editing) { await api.put(`/personal-milestones/${milestoneModal.editing.id}`, values); success('Milestone updated.') }
          else { await api.post('/personal-milestones', values); success('Milestone added.') }
          setMilestoneModal({ open: false, editing: null })
          await refetch()
        }}
      />

      <ConfirmDialog
        open={Boolean(deleteState)}
        title={`Delete ${deleteState?.type === 'milestone' ? 'personal milestone' : deleteState?.type || 'record'}?`}
        message={`This permanently removes “${deleteState?.title}”.`}
        onConfirm={confirmDelete}
        onCancel={() => setDeleteState(null)}
        loading={deleting}
      />
    </div>
  )
}

function milestoneCategories(category: string): string {
  return habitCategories.find((c) => c.value === category)?.label || category.replace(/_/g, ' ')
}
