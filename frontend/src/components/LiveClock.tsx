import { useEffect, useState } from 'react'

const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

function useNow() {
  const [now, setNow] = useState(() => new Date())
  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 1000)
    return () => window.clearInterval(id)
  }, [])
  return now
}

export function LiveClock({ variant = 'pill', className = '' }: { variant?: 'pill' | 'inline'; className?: string }) {
  const now = useNow()
  const hours24 = now.getHours()
  const suffix = hours24 >= 12 ? 'PM' : 'AM'
  const hours = String(hours24 % 12 || 12).padStart(2, '0')
  const minutes = String(now.getMinutes()).padStart(2, '0')
  const seconds = String(now.getSeconds()).padStart(2, '0')
  const dateLabel = `${WEEKDAYS[now.getDay()]}, ${now.getDate()} ${MONTHS[now.getMonth()]} ${now.getFullYear()}`

  if (variant === 'inline') {
    return (
      <span className={`inline-flex items-center gap-2 text-[11.5px] font-medium text-[var(--muted)] ${className}`}>
        <span className="clock-live-dot" />
        <span className="clock-time">
          {hours}:{minutes}
          <span className="clock-sec">:{seconds}</span>
        </span>
        <span className="clock-suffix">{suffix}</span>
      </span>
    )
  }

  return (
    <div className={`clock-chip ${className}`} title={dateLabel}>
      <span className="clock-live-dot" />
      <span className="clock-time">
        {hours}:{minutes}
        <span className="clock-sec">:{seconds}</span>
      </span>
      <span className="clock-suffix">{suffix}</span>
      <span className="clock-date">{dateLabel}</span>
    </div>
  )
}
