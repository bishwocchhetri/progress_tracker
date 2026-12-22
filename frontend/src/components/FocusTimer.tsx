import { useId, useState } from 'react'
import { Check, Coffee, Flame, Pause, Play, RotateCcw, Save, Timer, Zap } from 'lucide-react'

import { api } from '../lib/api'
import { TIMER_MODES, formatTimerClock, useFocusTimer, type TimerMode } from '../lib/focusTimer'
import { useFetch } from '../lib/hooks'
import type { Track } from '../lib/types'
import { Button } from './ui'

const RADIUS = 82
const CIRC = 2 * Math.PI * RADIUS
const LOG_THRESHOLD_SEC = 60

const MODE_ICONS: Record<TimerMode, typeof Flame> = {
  focus: Flame,
  deep: Zap,
  break: Coffee,
}

export function FocusTimerPanel({ compact = false }: { compact?: boolean }) {
  const timer = useFocusTimer()
  const { data: tracks } = useFetch(() => api.get<Track[]>('/tracks'), [])
  const [trackId, setTrackId] = useState<number | null>(null)
  const [notes, setNotes] = useState('')
  const gradientId = useId().replace(/:/g, '')

  const mode = TIMER_MODES[timer.mode]
  const isBreak = timer.mode === 'break'
  const started = timer.elapsedSec > 0.5
  const canLog = !isBreak && timer.elapsedSec >= LOG_THRESHOLD_SEC
  const selectedTrackId = trackId ?? tracks?.[0]?.id ?? null
  const dashOffset = CIRC * (1 - timer.progress)
  const displaySeconds = timer.completed ? timer.durationSec : started ? timer.remainingSec : timer.durationSec
  const elapsedMinutes = Math.floor(timer.elapsedSec / 60)

  const statusLabel = timer.completed
    ? isBreak
      ? 'Break complete'
      : 'Session complete — log it!'
    : timer.running
      ? isBreak
        ? 'Recharging…'
        : 'Deep in focus…'
      : started
        ? 'Paused — resume when ready'
        : mode.hint

  const handleLog = async () => {
    const ok = await timer.logSession({ trackId: selectedTrackId, notes })
    if (ok) setNotes('')
  }

  return (
    <div className={`timer-panel ${compact ? 'timer-panel-compact' : ''}`}>
      <div className="timer-mode-tabs" role="tablist" aria-label="Timer mode">
        {(Object.keys(TIMER_MODES) as TimerMode[]).map((key) => {
          const info = TIMER_MODES[key]
          const Icon = MODE_ICONS[key]
          return (
            <button
              key={key}
              type="button"
              role="tab"
              aria-selected={timer.mode === key}
              className={`timer-mode-btn ${timer.mode === key ? 'active' : ''}`}
              onClick={() => timer.setMode(key)}
            >
              <Icon size={13} />
              <span>{info.label}</span>
            </button>
          )
        })}
      </div>

      <div className={`timer-ring ${timer.running ? 'running' : ''} ${timer.completed ? 'complete' : ''}`}>
        <svg viewBox="0 0 190 190" aria-hidden="true">
          <defs>
            <linearGradient id={`timerGrad-${gradientId}`} x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor={isBreak ? '#f5b84b' : '#7c8cff'} />
              <stop offset="100%" stopColor={isBreak ? '#fb7185' : '#22c7b8'} />
            </linearGradient>
          </defs>
          <circle className="timer-ring-track" cx="95" cy="95" r={RADIUS} fill="none" strokeWidth="9" />
          <circle
            className="timer-ring-progress"
            cx="95"
            cy="95"
            r={RADIUS}
            fill="none"
            stroke={`url(#timerGrad-${gradientId})`}
            strokeWidth="9"
            strokeDasharray={CIRC}
            strokeDashoffset={dashOffset}
          />
        </svg>
        <div className="timer-center">
          <span className="timer-time">{formatTimerClock(displaySeconds)}</span>
          <span className="timer-status">
            {timer.completed && !isBreak ? (
              <>
                <Check size={12} /> Done
              </>
            ) : (
              statusLabel
            )}
          </span>
        </div>
      </div>

      <div className="timer-controls">
        <Button
          variant={timer.running ? 'secondary' : 'primary'}
          icon={timer.running ? <Pause size={15} /> : <Play size={15} />}
          onClick={timer.running ? timer.pause : timer.start}
        >
          {timer.running ? 'Pause' : timer.completed ? 'Start again' : started ? 'Resume' : isBreak ? 'Start break' : 'Start focus'}
        </Button>
        <Button variant="ghost" size="icon" onClick={timer.reset} disabled={!started && !timer.completed} title="Reset timer" aria-label="Reset timer">
          <RotateCcw size={16} />
        </Button>
      </div>

      {!isBreak && (
        <div className="timer-log">
          {canLog ? (
            <>
              <div className="timer-log-head">
                <span className="timer-log-title">
                  <Timer size={13} /> {elapsedMinutes} min tracked
                </span>
                <span className="timer-log-hint">Saved as a study session</span>
              </div>
              {tracks && tracks.length > 0 && (
                <select
                  className="select"
                  aria-label="Learning track"
                  value={selectedTrackId ?? ''}
                  onChange={(event) => setTrackId(event.target.value ? Number(event.target.value) : null)}
                >
                  {tracks.map((track) => (
                    <option key={track.id} value={track.id}>
                      {track.name}
                    </option>
                  ))}
                </select>
              )}
              <input
                className="input"
                type="text"
                placeholder="What did you work on? (optional)"
                value={notes}
                onChange={(event) => setNotes(event.target.value)}
              />
              <Button variant="teal" loading={timer.logging} icon={<Save size={15} />} onClick={handleLog} className="w-full">
                Finish &amp; log session
              </Button>
            </>
          ) : (
            <p className="timer-log-note">
              <span className="timer-log-dot" />
              {started
                ? `Keep going — logging unlocks after 1 minute (${Math.max(0, 60 - Math.floor(timer.elapsedSec))}s to go).`
                : 'Start the timer, stay with one task, and log the session straight into your study records.'}
            </p>
          )}
        </div>
      )}

      {isBreak && (
        <div className="timer-log">
          <p className="timer-log-note">
            <span className="timer-log-dot" />
            Breathe, stretch, hydrate. Break time is not logged as study — it keeps your tracking honest.
          </p>
          <Button variant="secondary" size="sm" onClick={() => timer.setMode('focus')} className="w-full">
            Back to focus
          </Button>
        </div>
      )}
    </div>
  )
}

export function FocusTimerCard() {
  return (
    <div className="card card-pad timer-card">
      <div className="mb-4 flex items-start justify-between gap-3">
        <div>
          <h2 className="section-title flex items-center gap-2">
            <span className="timer-title-icon">
              <Timer size={15} />
            </span>
            Focus Timer
          </h2>
          <p className="mt-1 text-xs leading-relaxed muted">Track focused minutes and log them straight to your study sessions.</p>
        </div>
        <span className="badge badge-teal">Live</span>
      </div>
      <FocusTimerPanel />
    </div>
  )
}

export function FocusTimerPill({ onClick, open = false }: { onClick: () => void; open?: boolean }) {
  const timer = useFocusTimer()
  const started = timer.elapsedSec > 0.5
  const label = timer.running
    ? formatTimerClock(timer.remainingSec)
    : started
      ? formatTimerClock(timer.elapsedSec)
      : 'Focus timer'

  return (
    <button
      type="button"
      className={`timer-pill ${timer.running ? 'running' : ''} ${started ? 'started' : ''} ${open ? 'open' : ''}`}
      onClick={onClick}
      aria-label="Open focus timer"
      title="Focus timer"
    >
      {timer.running ? <Flame size={15} className="timer-pill-icon" /> : <Timer size={15} />}
      <span className="timer-pill-label">{label}</span>
      {timer.running && <span className="timer-pill-live" />}
    </button>
  )
}
