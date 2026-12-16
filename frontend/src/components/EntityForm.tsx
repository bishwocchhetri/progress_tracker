import { useEffect, useMemo, useState, type FormEvent } from 'react'

import { Button, Modal } from './ui'

export type FieldDef = {
  name: string
  label: string
  type: 'text' | 'email' | 'password' | 'textarea' | 'number' | 'date' | 'month' | 'select' | 'checkbox' | 'tags' | 'multiselect'
  options?: { label: string; value: string | number }[]
  required?: boolean
  placeholder?: string
  help?: string
  min?: number
  max?: number
  step?: number
  full?: boolean
  rows?: number
  allowEmpty?: boolean
}

type FormValues = Record<string, unknown>

function defaultFor(field: FieldDef): unknown {
  if (field.type === 'checkbox') return false
  if (field.type === 'tags' || field.type === 'multiselect') return []
  return ''
}

function prepareInitial(fields: FieldDef[], initial: FormValues): FormValues {
  const values: FormValues = {}
  for (const field of fields) {
    const raw = initial[field.name]
    if (raw === undefined || raw === null) values[field.name] = defaultFor(field)
    else if (field.type === 'tags' && Array.isArray(raw)) values[field.name] = (raw as unknown[]).join(', ')
    else if (field.type === 'multiselect' && Array.isArray(raw)) values[field.name] = raw
    else if (field.type === 'checkbox') values[field.name] = Boolean(raw)
    else values[field.name] = raw
  }
  return values
}

export function EntityForm({
  open,
  title,
  subtitle,
  fields,
  initial,
  onSubmit,
  onClose,
  submitLabel = 'Save',
  wide = false,
}: {
  open: boolean
  title: string
  subtitle?: string
  fields: FieldDef[]
  initial: FormValues
  onSubmit: (values: FormValues) => Promise<void>
  onClose: () => void
  submitLabel?: string
  wide?: boolean
}) {
  const [values, setValues] = useState<FormValues>({})
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const initialKey = useMemo(() => JSON.stringify(initial ?? {}), [initial])

  useEffect(() => {
    if (open) {
      setValues(prepareInitial(fields, JSON.parse(initialKey) as FormValues))
      setError(null)
      setSaving(false)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, initialKey])

  const setValue = (name: string, value: unknown) => {
    setValues((current) => ({ ...current, [name]: value }))
  }

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault()
    setError(null)
    const payload: FormValues = {}
    for (const field of fields) {
      const raw = values[field.name]
      if (field.required) {
        if (raw === '' || raw === null || raw === undefined || (Array.isArray(raw) && raw.length === 0)) {
          setError(`${field.label} is required.`)
          return
        }
      }
      if (field.type === 'number') {
        payload[field.name] = raw === '' || raw === null || raw === undefined ? null : Number(raw)
      } else if (field.type === 'checkbox') {
        payload[field.name] = Boolean(raw)
      } else if (field.type === 'tags') {
        payload[field.name] = String(raw || '')
          .split(',')
          .map((part) => part.trim())
          .filter(Boolean)
      } else if (field.type === 'multiselect') {
        payload[field.name] = Array.isArray(raw) ? raw : []
      } else if (field.type === 'select') {
        if (raw === '' || raw === null || raw === undefined) {
          payload[field.name] = null
        } else {
          const option = field.options?.find((opt) => String(opt.value) === String(raw))
          payload[field.name] = option ? option.value : raw
        }
      } else {
        payload[field.name] = typeof raw === 'string' ? raw.trim() : raw
      }
    }
    setSaving(true)
    try {
      await onSubmit(payload)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save. Try again.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <Modal
      open={open}
      title={title}
      subtitle={subtitle}
      onClose={onClose}
      wide={wide}
      footer={
        <>
          <Button variant="ghost" onClick={onClose} type="button">Cancel</Button>
          <Button variant="primary" type="submit" form="entity-form" loading={saving}>{submitLabel}</Button>
        </>
      }
    >
      <form id="entity-form" onSubmit={handleSubmit} className="space-y-4">
        {error && (
          <div className="rounded-xl border border-rose-400/30 bg-rose-400/10 px-3.5 py-2.5 text-xs leading-relaxed text-rose-200">
            {error}
          </div>
        )}
        <div className="grid gap-4 sm:grid-cols-2">
          {fields.map((field) => {
            const value = values[field.name]
            const wrapperClass = field.full || field.type === 'textarea' || field.type === 'multiselect' ? 'sm:col-span-2' : ''
            if (field.type === 'checkbox') {
              return (
                <label key={field.name} className={`flex cursor-pointer items-start gap-3 rounded-xl border border-[var(--border)] bg-black/20 px-3.5 py-3 ${wrapperClass}`}>
                  <input
                    type="checkbox"
                    className="checkbox mt-0.5"
                    checked={Boolean(value)}
                    onChange={(event) => setValue(field.name, event.target.checked)}
                  />
                  <span>
                    <span className="block text-[13px] font-semibold text-soft">{field.label}</span>
                    {field.help && <span className="mt-0.5 block text-[11px] leading-snug text-[var(--faint)]">{field.help}</span>}
                  </span>
                </label>
              )
            }
            return (
              <div key={field.name} className={wrapperClass}>
                <label className="label" htmlFor={`field-${field.name}`}>
                  {field.label}
                  {field.required && <span className="ml-1 text-rose-400">*</span>}
                </label>
                {field.type === 'textarea' ? (
                  <textarea
                    id={`field-${field.name}`}
                    className="textarea"
                    rows={field.rows || 3}
                    placeholder={field.placeholder}
                    value={String(value ?? '')}
                    onChange={(event) => setValue(field.name, event.target.value)}
                  />
                ) : field.type === 'select' ? (
                  <select
                    id={`field-${field.name}`}
                    className="select"
                    value={value === null || value === undefined ? '' : String(value)}
                    onChange={(event) => setValue(field.name, event.target.value)}
                  >
                    {field.allowEmpty && <option value="">— None —</option>}
                    {!field.allowEmpty && !field.options?.length && <option value="">No options yet</option>}
                    {field.options?.map((option) => (
                      <option key={String(option.value)} value={String(option.value)}>
                        {option.label}
                      </option>
                    ))}
                  </select>
                ) : field.type === 'multiselect' ? (
                  <div className="grid max-h-44 gap-2 overflow-y-auto rounded-xl border border-[var(--border-strong)] bg-black/25 p-3 sm:grid-cols-2">
                    {field.options?.length ? (
                      field.options.map((option) => {
                        const selected = Array.isArray(value) && (value as unknown[]).some((item) => String(item) === String(option.value))
                        return (
                          <label key={String(option.value)} className="flex cursor-pointer items-center gap-2 text-xs text-soft">
                            <input
                              type="checkbox"
                              className="checkbox"
                              checked={selected}
                              onChange={(event) => {
                                const current = Array.isArray(value) ? [...(value as unknown[])] : []
                                if (event.target.checked) setValue(field.name, [...current, option.value])
                                else setValue(field.name, current.filter((item) => String(item) !== String(option.value)))
                              }}
                            />
                            <span>{option.label}</span>
                          </label>
                        )
                      })
                    ) : (
                      <p className="text-xs muted">No options yet.</p>
                    )}
                  </div>
                ) : (
                  <input
                    id={`field-${field.name}`}
                    className="input"
                    type={field.type === 'tags' ? 'text' : field.type}
                    placeholder={field.placeholder}
                    min={field.min}
                    max={field.max}
                    step={field.step}
                    value={value === null || value === undefined ? '' : String(value)}
                    onChange={(event) => setValue(field.name, event.target.value)}
                  />
                )}

              </div>
            )
          })}
        </div>
      </form>
    </Modal>
  )
}
