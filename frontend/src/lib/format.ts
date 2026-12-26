export function todayISO(): string {
  const now = new Date()
  const offset = now.getTimezoneOffset()
  return new Date(now.getTime() - offset * 60000).toISOString().slice(0, 10)
}

export function parseISO(value: string): Date {
  const [y, m, d] = value.split('-').map(Number)
  return new Date(y, (m || 1) - 1, d || 1)
}

export function toISO(date: Date): string {
  const y = date.getFullYear()
  const m = String(date.getMonth() + 1).padStart(2, '0')
  const d = String(date.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

export function addDaysISO(value: string, days: number): string {
  const date = parseISO(value)
  date.setDate(date.getDate() + days)
  return toISO(date)
}

export function weekStartISO(value: string = todayISO()): string {
  const date = parseISO(value)
  const day = date.getDay()
  const diff = day === 0 ? -6 : 1 - day
  date.setDate(date.getDate() + diff)
  return toISO(date)
}

export function monthStartISO(value: string = todayISO()): string {
  return `${value.slice(0, 7)}-01`
}

export function monthEndISO(value: string = todayISO()): string {
  const date = parseISO(monthStartISO(value))
  date.setMonth(date.getMonth() + 1)
  date.setDate(0)
  return toISO(date)
}

export function formatDate(value?: string | null, options?: Intl.DateTimeFormatOptions): string {
  if (!value) return '—'
  const date = value.length <= 10 ? parseISO(value.slice(0, 10)) : new Date(value)
  if (Number.isNaN(date.getTime())) return value
  return date.toLocaleDateString('en-IN', options || { day: 'numeric', month: 'short', year: 'numeric' })
}

export function formatShortDate(value?: string | null): string {
  return formatDate(value, { day: 'numeric', month: 'short' })
}

export function formatWeekday(value?: string | null): string {
  return formatDate(value, { weekday: 'short', day: 'numeric', month: 'short' })
}

export function formatMonth(value?: string | null): string {
  if (!value) return '—'
  const date = parseISO(value.length === 7 ? `${value}-01` : value.slice(0, 10))
  return date.toLocaleDateString('en-IN', { month: 'short', year: 'numeric' })
}

export type CurrencyCode = 'NPR' | 'USD'

export const CURRENCY_OPTIONS: { code: CurrencyCode; label: string; name: string; symbol: string; locale: string }[] = [
  { code: 'NPR', label: 'NPR — Nepalese Rupee', name: 'Nepalese Rupee', symbol: 'NPR', locale: 'en-IN' },
  { code: 'USD', label: 'USD — US Dollar', name: 'US Dollar', symbol: '$', locale: 'en-US' },
]

/** Only NPR and USD are supported; anything else falls back to NPR. */
export function normalizeCurrency(currency?: string | null): CurrencyCode {
  return String(currency || '').trim().toUpperCase() === 'USD' ? 'USD' : 'NPR'
}

export function currencySymbol(currency?: string | null): string {
  return normalizeCurrency(currency) === 'USD' ? '$' : 'NPR'
}

export function currencyName(currency?: string | null): string {
  return normalizeCurrency(currency) === 'USD' ? 'US Dollar' : 'Nepalese Rupee'
}

export function formatCurrency(value: number, currency = 'NPR'): string {
  const code = normalizeCurrency(currency)
  const locale = code === 'USD' ? 'en-US' : 'en-IN'
  try {
    return new Intl.NumberFormat(locale, {
      style: 'currency',
      currency: code,
      currencyDisplay: code === 'USD' ? 'narrowSymbol' : 'code',
      maximumFractionDigits: 0,
    }).format(value || 0)
  } catch {
    return `${code === 'USD' ? '$' : 'NPR '}${Math.round(value || 0).toLocaleString(locale)}`
  }
}

export function formatNumber(value: number, digits = 0): string {
  return new Intl.NumberFormat('en-IN', { maximumFractionDigits: digits }).format(value || 0)
}

export function formatMinutes(minutes: number): string {
  const total = Math.max(0, Math.round(minutes || 0))
  const h = Math.floor(total / 60)
  const m = total % 60
  if (h && m) return `${h}h ${m}m`
  if (h) return `${h}h`
  return `${m}m`
}

export function formatHours(minutes: number): string {
  return `${(Math.max(0, minutes || 0) / 60).toFixed(1)}h`
}

export function formatPercent(value?: number | null, digits = 0): string {
  if (value === null || value === undefined || Number.isNaN(value)) return '—'
  return `${Number(value).toFixed(digits)}%`
}

export function initials(name?: string, email?: string): string {
  const source = (name || email || 'U').trim()
  const parts = source.split(/\s+/).filter(Boolean)
  if (parts.length >= 2) return (parts[0][0] + parts[1][0]).toUpperCase()
  return source.slice(0, 2).toUpperCase()
}

export function statusLabel(status: string): string {
  const labels: Record<string, string> = {
    active: 'Active',
    completed: 'Completed',
    partially_achieved: 'Partially achieved',
    missed: 'Missed',
    rescheduled: 'Rescheduled',
    archived: 'Archived',
    pending: 'Pending',
    partial: 'Partial',
    in_progress: 'In progress',
    on_hold: 'On hold',
    planned: 'Planned',
    overdue: 'Overdue',
    improved: 'Improved',
    not_improved: 'Not improved',
    abandoned: 'Abandoned',
    want_to_read: 'Want to read',
    reading: 'Reading',
  }
  return labels[status] || status.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase())
}

export function statusTone(status: string): string {
  if (['completed', 'improved', 'active'].includes(status)) return 'green'
  if (['missed', 'overdue', 'not_improved', 'abandoned'].includes(status)) return 'rose'
  if (['partially_achieved', 'partial', 'rescheduled', 'in_progress', 'on_hold'].includes(status)) return 'amber'
  if (['planned', 'pending'].includes(status)) return 'accent'
  return 'neutral'
}

export function priorityTone(priority: string): string {
  if (priority === 'critical') return 'rose'
  if (priority === 'high') return 'amber'
  if (priority === 'medium') return 'accent'
  return 'neutral'
}

export function greeting(): string {
  const hour = new Date().getHours()
  if (hour < 12) return 'Good morning'
  if (hour < 17) return 'Good afternoon'
  return 'Good evening'
}

export function clampPercent(value: number): number {
  return Math.max(0, Math.min(100, value || 0))
}
