import { useEffect, useState, type FormEvent } from 'react'
import { Save } from 'lucide-react'

import { api } from '../lib/api'
import { useToast } from '../lib/toast'
import type { Review } from '../lib/types'
import { Button, Card } from './ui'

const emptyForm = {
  title: '',
  wins: '',
  challenges: '',
  lessons: '',
  next_priorities: '',
  corrective_actions: '',
  missed_target_reasons: '',
  rating: '3',
  notes: '',
}

export function ReviewForm({
  reviewType,
  periodStart,
  periodEnd,
  existing,
  onSaved,
  title,
}: {
  reviewType: 'weekly' | 'monthly'
  periodStart: string
  periodEnd: string
  existing?: Review | null
  onSaved: () => Promise<void>
  title?: string
}) {
  const { success, error: toastError } = useToast()
  const [form, setForm] = useState(emptyForm)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (existing) {
      setForm({
        title: existing.title || '',
        wins: existing.wins || '',
        challenges: existing.challenges || '',
        lessons: existing.lessons || '',
        next_priorities: existing.next_priorities || '',
        corrective_actions: existing.corrective_actions || '',
        missed_target_reasons: existing.missed_target_reasons || '',
        rating: String(existing.rating || 3),
        notes: existing.notes || '',
      })
    } else {
      setForm(emptyForm)
    }
    setError(null)
  }, [existing, periodStart, periodEnd, reviewType])

  const set = (key: keyof typeof emptyForm, value: string) => setForm((current) => ({ ...current, [key]: value }))

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    setError(null)
    setSaving(true)
    try {
      await api.post('/reviews', {
        review_type: reviewType,
        period_start: periodStart,
        period_end: periodEnd,
        title: form.title.trim() || `${reviewType === 'weekly' ? 'Weekly' : 'Monthly'} review`,
        wins: form.wins.trim(),
        challenges: form.challenges.trim(),
        lessons: form.lessons.trim(),
        next_priorities: form.next_priorities.trim(),
        corrective_actions: form.corrective_actions.trim(),
        missed_target_reasons: form.missed_target_reasons.trim(),
        rating: Number(form.rating),
        notes: form.notes.trim(),
      })
      success(existing ? 'Review updated.' : 'Review saved.')
      await onSaved()
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Could not save review.'
      setError(message)
      toastError(message)
    } finally {
      setSaving(false)
    }
  }

  return (
    <Card>
      <div className="mb-4 flex flex-wrap items-start justify-between gap-2">
        <div>
          <h3 className="section-title">{title || (existing ? 'Edit review' : 'Write a review')}</h3>
          <p className="mt-1 text-xs muted">
            {reviewType === 'weekly' ? 'Weekly' : 'Monthly'} review · {periodStart} → {periodEnd}
          </p>
        </div>
        {existing && <span className="badge badge-green">Saved</span>}
      </div>
      <form onSubmit={submit} className="space-y-4">
        {error && <div className="rounded-xl border border-rose-400/30 bg-rose-400/10 px-3.5 py-2.5 text-xs text-rose-200">{error}</div>}
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <label className="label" htmlFor="review-title">Review title</label>
            <input id="review-title" className="input" value={form.title} onChange={(event) => set('title', event.target.value)} placeholder={`${reviewType === 'weekly' ? 'Week' : 'Month'} in one line`} />
          </div>
          <div>
            <label className="label" htmlFor="review-wins">Wins and achievements</label>
            <textarea id="review-wins" className="textarea" rows={3} value={form.wins} onChange={(event) => set('wins', event.target.value)} placeholder="What actually got done?" />
          </div>
          <div>
            <label className="label" htmlFor="review-challenges">Challenges</label>
            <textarea id="review-challenges" className="textarea" rows={3} value={form.challenges} onChange={(event) => set('challenges', event.target.value)} placeholder="What made progress hard?" />
          </div>
          <div>
            <label className="label" htmlFor="review-lessons">Lessons learned</label>
            <textarea id="review-lessons" className="textarea" rows={3} value={form.lessons} onChange={(event) => set('lessons', event.target.value)} placeholder="What will you do differently?" />
          </div>
          <div>
            <label className="label" htmlFor="review-missed">Reasons for missed targets</label>
            <textarea id="review-missed" className="textarea" rows={3} value={form.missed_target_reasons} onChange={(event) => set('missed_target_reasons', event.target.value)} placeholder="Be specific and honest." />
          </div>
          <div>
            <label className="label" htmlFor="review-corrective">Corrective actions</label>
            <textarea id="review-corrective" className="textarea" rows={3} value={form.corrective_actions} onChange={(event) => set('corrective_actions', event.target.value)} placeholder="One testable change for next time." />
          </div>
          <div>
            <label className="label" htmlFor="review-next">Next week's / month's priorities</label>
            <textarea id="review-next" className="textarea" rows={3} value={form.next_priorities} onChange={(event) => set('next_priorities', event.target.value)} placeholder="The few things that matter most." />
          </div>
          <div>
            <label className="label" htmlFor="review-rating">Self-rating</label>
            <select id="review-rating" className="select" value={form.rating} onChange={(event) => set('rating', event.target.value)}>
              {[1, 2, 3, 4, 5].map((n) => (
                <option key={n} value={String(n)}>{n} / 5 {n === 1 ? '— difficult' : n === 5 ? '— excellent' : ''}</option>
              ))}
            </select>
          </div>
          <div className="sm:col-span-2">
            <label className="label" htmlFor="review-notes">Other notes</label>
            <textarea id="review-notes" className="textarea" rows={2} value={form.notes} onChange={(event) => set('notes', event.target.value)} />
          </div>
        </div>
        <div className="flex justify-end">
          <Button type="submit" variant="primary" loading={saving} icon={<Save size={15} />}>{existing ? 'Update review' : 'Save review'}</Button>
        </div>
      </form>
    </Card>
  )
}
