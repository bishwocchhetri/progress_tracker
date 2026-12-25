import { useEffect, type ButtonHTMLAttributes, type ReactNode } from 'react'
import { AlertTriangle, Inbox, Loader2, X } from 'lucide-react'

export type Tone = 'neutral' | 'accent' | 'teal' | 'green' | 'amber' | 'rose' | 'violet'

export function Button({
  children,
  variant = 'secondary',
  size = 'md',
  loading = false,
  icon,
  className = '',
  disabled,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger' | 'teal'
  size?: 'sm' | 'md' | 'icon'
  loading?: boolean
  icon?: ReactNode
}) {
  const variantClass = `btn-${variant}`
  const sizeClass = size === 'sm' ? 'btn-sm' : size === 'icon' ? 'btn-icon' : ''
  return (
    <button
      {...props}
      disabled={disabled || loading}
      className={`btn ${variantClass} ${sizeClass} ${className}`}
    >
      {loading ? <Loader2 size={15} className="animate-spin" /> : icon}
      {children}
    </button>
  )
}

export function Card({ children, className = '', padded = true, soft = false }: { children: ReactNode; className?: string; padded?: boolean; soft?: boolean }) {
  return <div className={`${soft ? 'card-soft' : 'card'} ${padded ? 'card-pad' : ''} ${className}`}>{children}</div>
}

export function Badge({ children, tone = 'neutral', className = '' }: { children: ReactNode; tone?: Tone | string; className?: string }) {
  return <span className={`badge badge-${tone} ${className}`}>{children}</span>
}

export function ProgressBar({ value, tone, className = '' }: { value: number; tone?: 'amber' | 'rose' | 'green' | ''; className?: string }) {
  const width = Math.max(0, Math.min(100, Number.isFinite(value) ? value : 0))
  return (
    <div className={`progress ${className}`}>
      <div className={`progress-bar ${tone || ''}`} style={{ width: `${width}%` }} />
    </div>
  )
}

export function Field({ label, help, children, className = '' }: { label: string; help?: string; children: ReactNode; className?: string }) {
  return (
    <div className={className}>
      <label className="label">{label}</label>
      {children}
      {help && <p className="mt-1 text-[11px] leading-snug text-[var(--faint)]">{help}</p>}
    </div>
  )
}

export function Modal({
  open,
  title,
  subtitle,
  onClose,
  children,
  footer,
  wide = false,
}: {
  open: boolean
  title: string
  subtitle?: string
  onClose: () => void
  children: ReactNode
  footer?: ReactNode
  wide?: boolean
}) {
  useEffect(() => {
    if (!open) return
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose()
    }
    document.addEventListener('keydown', onKey)
    const previous = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.removeEventListener('keydown', onKey)
      document.body.style.overflow = previous
    }
  }, [open, onClose])

  if (!open) return null
  return (
    <div className="modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose() }}>
      <div className={`modal ${wide ? 'modal-wide' : ''}`} role="dialog" aria-modal="true" aria-label={title}>
        <div className="modal-head">
          <div>
            <h2 className="text-lg font-bold tracking-tight">{title}</h2>
            {subtitle && <p className="mt-1 text-xs leading-relaxed muted">{subtitle}</p>}
          </div>
          <button className="btn btn-ghost btn-icon" onClick={onClose} aria-label="Close dialog">
            <X size={18} />
          </button>
        </div>
        <div className="modal-body">{children}</div>
        {footer && <div className="modal-foot">{footer}</div>}
      </div>
    </div>
  )
}

export function ConfirmDialog({
  open,
  title,
  message,
  confirmLabel = 'Delete',
  onConfirm,
  onCancel,
  loading = false,
  danger = true,
}: {
  open: boolean
  title: string
  message: string
  confirmLabel?: string
  onConfirm: () => void
  onCancel: () => void
  loading?: boolean
  danger?: boolean
}) {
  return (
    <Modal
      open={open}
      title={title}
      onClose={onCancel}
      footer={
        <>
          <Button variant="ghost" onClick={onCancel}>Cancel</Button>
          <Button variant={danger ? 'danger' : 'primary'} loading={loading} onClick={onConfirm}>{confirmLabel}</Button>
        </>
      }
    >
      <p className="text-sm leading-relaxed text-soft">{message}</p>
    </Modal>
  )
}

export function PageHeader({ title, subtitle, actions, eyebrow }: { title: string; subtitle?: string; actions?: ReactNode; eyebrow?: string }) {
  return (
    <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
      <div className="min-w-0">
        {eyebrow && <p className="eyebrow mb-1.5">{eyebrow}</p>}
        <h1 className="page-title">{title}</h1>
        {subtitle && <p className="mt-2 max-w-3xl text-sm leading-relaxed muted">{subtitle}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  )
}

export function StatCard({
  label,
  value,
  hint,
  icon,
  tone = 'accent',
  progress,
  className = '',
}: {
  label: string
  value: ReactNode
  hint?: ReactNode
  icon?: ReactNode
  tone?: Tone
  progress?: number
  className?: string
}) {
  const iconTone: Record<string, string> = {
    accent: 'icon-accent',
    teal: 'icon-teal',
    amber: 'icon-amber',
    rose: 'icon-rose',
    green: 'icon-green',
    violet: 'icon-violet',
    neutral: 'icon-neutral',
  }
  return (
    <Card className={`card-hover ${className}`}>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-[var(--faint)]">{label}</p>
          <div className="kpi-value mt-2">{value}</div>
          {hint && <div className="mt-1.5 text-xs leading-snug muted">{hint}</div>}
        </div>
        {icon && <div className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-[var(--radius-sm)] ${iconTone[tone] || iconTone.neutral}`}>{icon}</div>}
      </div>
      {progress !== undefined && <ProgressBar value={progress} tone={tone === 'rose' ? 'rose' : tone === 'amber' ? 'amber' : tone === 'green' ? 'green' : ''} className="mt-4" />}
    </Card>
  )
}

export function EmptyState({ icon, title, description, action }: { icon?: ReactNode; title: string; description?: string; action?: ReactNode }) {
  return (
    <div className="empty-state">
      <div className="flex h-10 w-10 items-center justify-center rounded-[var(--radius-sm)] bg-[var(--paper-3)] text-[var(--muted)]">
        {icon || <Inbox size={20} />}
      </div>
      <h3 className="section-title">{title}</h3>
      {description && <p className="max-w-md text-sm leading-relaxed muted">{description}</p>}
      {action && <div className="mt-2 flex flex-wrap justify-center gap-2">{action}</div>}
    </div>
  )
}

export function LoadingState({ cards = 4, rows = 0, label = 'Loading…' }: { cards?: number; rows?: number; label?: string }) {
  return (
    <div className="space-y-4" aria-busy="true" aria-label={label}>
      {cards > 0 && (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {Array.from({ length: cards }).map((_, index) => (
            <div key={index} className="card card-pad">
              <div className="skeleton h-3 w-24" />
              <div className="skeleton mt-4 h-8 w-32" />
              <div className="skeleton mt-3 h-2 w-full" />
            </div>
          ))}
        </div>
      )}
      {rows > 0 && (
        <div className="card card-pad space-y-3">
          {Array.from({ length: rows }).map((_, index) => (
            <div key={index} className="flex items-center gap-3">
              <div className="skeleton h-9 w-9 rounded-xl" />
              <div className="flex-1 space-y-2">
                <div className="skeleton h-3 w-1/3" />
                <div className="skeleton h-2.5 w-2/3" />
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

export function ErrorState({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div className="card card-pad flex flex-col items-start gap-3 border-rose-500/25 sm:flex-row sm:items-center sm:justify-between">
      <div className="flex items-start gap-3">
        <AlertTriangle size={19} className="mt-0.5 shrink-0 text-rose-400" />
        <div>
          <p className="text-sm font-semibold">Could not load this data</p>
          <p className="mt-1 text-xs leading-relaxed muted">{message}</p>
        </div>
      </div>
      {onRetry && <Button variant="secondary" size="sm" onClick={onRetry}>Try again</Button>}
    </div>
  )
}

export function Tabs<T extends string>({ tabs, active, onChange }: { tabs: { key: T; label: string; count?: number }[]; active: T; onChange: (key: T) => void }) {
  return (
    <div className="flex flex-wrap gap-1 rounded-[var(--radius-sm)] border border-[var(--rule)] bg-[var(--paper-3)] p-1">
      {tabs.map((tab) => (
        <button key={tab.key} className={`tab-btn ${active === tab.key ? 'active' : ''}`} onClick={() => onChange(tab.key)}>
          {tab.label}
          {tab.count !== undefined && <span className="ml-1.5 text-[11px] opacity-70">{tab.count}</span>}
        </button>
      ))}
    </div>
  )
}

export function Notice({ tone = 'accent', children }: { tone?: 'accent' | 'amber' | 'rose' | 'teal' | 'green'; children: ReactNode }) {
  return <div className={`notice notice-${tone}`}>{children}</div>
}

export function SectionHeading({ title, subtitle, action }: { title: string; subtitle?: string; action?: ReactNode }) {
  return (
    <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
      <div>
        <h2 className="section-title">{title}</h2>
        {subtitle && <p className="mt-1 text-xs leading-relaxed muted">{subtitle}</p>}
      </div>
      {action}
    </div>
  )
}
