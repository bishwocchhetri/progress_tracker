import { useMemo } from 'react'
import { Activity, CalendarDays, TrendingUp } from 'lucide-react'

import { api } from '../lib/api'
import { addDaysISO, formatDate, formatMinutes, todayISO } from '../lib/format'
import { useFetch } from '../lib/hooks'
import type { AnalyticsData } from '../lib/types'

const WEEKDAY_SHORT = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa']

export function StudyTracker() {
  const today = todayISO()
  const from = addDaysISO(today, -13)
  const { data, loading } = useFetch(
    () => api.get<AnalyticsData>(`/analytics?date_from=${from}&date_to=${today}`),
    [from, today],
  )

  const days = useMemo(() => {
    const byDate = new Map<string, { study_minutes: number; tasks_completed: number }>()
    data?.daily_series.forEach((row) => byDate.set(row.date, row))
    return Array.from({ length: 14 }, (_, index) => {
      const date = addDaysISO(from, index)
      const row = byDate.get(date)
      return {
        date,
        minutes: row?.study_minutes || 0,
        tasks: row?.tasks_completed || 0,
        weekday: WEEKDAY_SHORT[new Date(`${date}T00:00:00`).getDay()],
        isToday: date === today,
      }
    })
  }, [data, from, today])

  const maxMinutes = Math.max(60, ...days.map((day) => day.minutes))
  const totalMinutes = days.reduce((sum, day) => sum + day.minutes, 0)
  const activeDays = days.filter((day) => day.minutes > 0).length
  const bestDay = days.reduce((best, day) => (day.minutes > best.minutes ? day : best), days[0])

  return (
    <div className="card card-pad study-pulse">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="section-title flex items-center gap-2">
            <span className="timer-title-icon teal">
              <Activity size={15} />
            </span>
            Study pulse
          </h2>
          <p className="mt-1 text-xs leading-relaxed muted">Your last 14 days of tracked study time — every bar is real logged minutes.</p>
        </div>
        <span className="chip">
          <CalendarDays size={12} /> {formatDate(from, { day: 'numeric', month: 'short' })} – {formatDate(today, { day: 'numeric', month: 'short' })}
        </span>
      </div>

      <div className="study-pulse-body mt-5 grid gap-4 lg:grid-cols-[1fr_auto] lg:items-stretch">
        <div className="pulse-bars" aria-label="Study minutes over the last 14 days">
          {days.map((day) => {
            const height = day.minutes > 0 ? Math.max(8, Math.round((day.minutes / maxMinutes) * 100)) : 3
            return (
              <div key={day.date} className={`pulse-col ${day.isToday ? 'today' : ''}`} title={`${formatDate(day.date)} — ${formatMinutes(day.minutes)} studied`}>
                <div className="pulse-bar-wrap">
                  <div
                    className={`pulse-bar ${day.minutes === 0 ? 'empty' : ''}`}
                    style={{ height: `${height}%` }}
                  />
                </div>
                <span className="pulse-day">{day.weekday}</span>
              </div>
            )
          })}
        </div>

        <div className="pulse-stats">
          <div className="pulse-stat">
            <span className="pulse-stat-label">Total</span>
            <span className="pulse-stat-value">{loading ? '—' : formatMinutes(totalMinutes)}</span>
          </div>
          <div className="pulse-stat">
            <span className="pulse-stat-label">Active days</span>
            <span className="pulse-stat-value">{loading ? '—' : `${activeDays}/14`}</span>
          </div>
          <div className="pulse-stat">
            <span className="pulse-stat-label">
              <TrendingUp size={11} /> Best day
            </span>
            <span className="pulse-stat-value">{loading ? '—' : formatMinutes(bestDay.minutes)}</span>
          </div>
        </div>
      </div>
    </div>
  )
}
