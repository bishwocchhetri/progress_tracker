import { useMemo } from 'react'
import { api } from '../lib/api'
import { useToast } from '../lib/toast'
import type { Skill, Track } from '../lib/types'
import { EntityForm, type FieldDef } from './EntityForm'

export function buildSkillFields(tracks: Track[]): FieldDef[] {
  return [
    { name: 'name', label: 'Skill name', type: 'text', required: true, full: true, placeholder: 'e.g. GraphQL, Kubernetes, Burp Suite' },
    { name: 'track_id', label: 'Learning track', type: 'select', required: true, options: tracks.map((t) => ({ label: t.name, value: t.id })) },
    { name: 'description', label: 'Description', type: 'textarea', rows: 2, placeholder: 'What does this skill cover?' },
    { name: 'current_level', label: 'Current level (1–5)', type: 'number', required: true, min: 1, max: 5, step: 1 },
    { name: 'target_level', label: 'Target level (1–5)', type: 'number', required: true, min: 1, max: 5, step: 1 },
    { name: 'theory_mastery', label: 'Theory mastery (0–100)', type: 'number', required: true, min: 0, max: 100, step: 1, help: 'Can I explain the concept clearly?' },
    { name: 'practical_mastery', label: 'Practical mastery (0–100)', type: 'number', required: true, min: 0, max: 100, step: 1, help: 'Can I independently apply it in a task or lab?' },
    { name: 'confidence', label: 'Confidence (1–5)', type: 'number', required: true, min: 1, max: 5, step: 1 },
    { name: 'archived', label: 'Archive this skill', type: 'checkbox', full: true, help: 'Archived skills stay in history but are left out of active progress.' },
  ]
}

export function SkillFormModal({
  open,
  editing,
  tracks,
  defaultTrackId,
  onClose,
  onSaved,
}: {
  open: boolean
  editing: Skill | null
  tracks: Track[]
  defaultTrackId?: number
  onClose: () => void
  onSaved: () => Promise<void> | void
}) {
  const { success } = useToast()
  const fields = useMemo(() => buildSkillFields(tracks.filter((t) => !t.archived || t.id === editing?.track_id)), [tracks, editing])
  const initial = editing
    ? { ...editing }
    : {
        name: '',
        track_id: defaultTrackId || (tracks.find((t) => !t.archived)?.id ?? ''),
        description: '',
        current_level: 1,
        target_level: 4,
        theory_mastery: 0,
        practical_mastery: 0,
        confidence: 1,
        archived: false,
      }

  return (
    <EntityForm
      open={open}
      title={editing ? 'Edit skill' : 'Add skill'}
      subtitle={editing ? 'Update levels, mastery and confidence. Theory and practical mastery are separate.' : 'New skills are saved to the database. The starter list is not fixed.'}
      fields={fields}
      initial={initial}
      onClose={onClose}
      submitLabel={editing ? 'Save skill' : 'Add skill'}
      onSubmit={async (values) => {
        if (editing) {
          await api.put(`/skills/${editing.id}`, values)
          success('Skill updated.')
        } else {
          await api.post('/skills', values)
          success('Skill added.')
        }
        onClose()
        await onSaved()
      }}
    />
  )
}
