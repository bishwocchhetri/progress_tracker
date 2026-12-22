import { useEffect, useState } from 'react'

export function CountUp({
  to,
  duration = 950,
  decimals = 0,
  prefix = '',
  suffix = '',
  format,
  className = '',
}: {
  to: number
  duration?: number
  decimals?: number
  prefix?: string
  suffix?: string
  format?: (value: number) => string
  className?: string
}) {
  const safeTarget = Number.isFinite(to) ? to : 0
  const [value, setValue] = useState(0)

  useEffect(() => {
    let raf = 0
    const start = performance.now()
    const tick = (now: number) => {
      const progress = Math.min(1, (now - start) / duration)
      const eased = 1 - Math.pow(1 - progress, 3)
      setValue(safeTarget * eased)
      if (progress < 1) raf = window.requestAnimationFrame(tick)
    }
    raf = window.requestAnimationFrame(tick)
    return () => window.cancelAnimationFrame(raf)
  }, [safeTarget, duration])

  const text = format
    ? format(value)
    : `${prefix}${new Intl.NumberFormat('en-IN', { minimumFractionDigits: decimals, maximumFractionDigits: decimals }).format(value)}${suffix}`

  return <span className={`count-up ${className}`}>{text}</span>
}
