import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'

import { api } from './api'
import { todayISO } from './format'
import { useToast } from './toast'

export type TimerMode = 'focus' | 'deep' | 'break'

export const TIMER_MODES: Record<TimerMode, { label: string; minutes: number; hint: string; color: string }> = {
  focus: { label: 'Focus', minutes: 25, hint: 'Classic Pomodoro sprint', color: '#7c8cff' },
  deep: { label: 'Deep Work', minutes: 50, hint: 'Long uninterrupted block', color: '#22c7b8' },
  break: { label: 'Break', minutes: 5, hint: 'Step away and recharge', color: '#f5b84b' },
}

const STORAGE_KEY = 'ppo_focus_timer_v1'

interface TimerState {
  mode: TimerMode
  running: boolean
  startedAt: number | null
  accumulatedSec: number
  completed: boolean
}

interface FocusTimerValue extends TimerState {
  elapsedSec: number
  durationSec: number
  remainingSec: number
  progress: number
  logging: boolean
  start: () => void
  pause: () => void
  reset: () => void
  setMode: (mode: TimerMode) => void
  logSession: (payload: { trackId: number | null; notes: string }) => Promise<boolean>
}

const DEFAULT_STATE: TimerState = {
  mode: 'focus',
  running: false,
  startedAt: null,
  accumulatedSec: 0,
  completed: false,
}

const FocusTimerContext = createContext<FocusTimerValue | null>(null)

function loadState(): TimerState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return DEFAULT_STATE
    const parsed = JSON.parse(raw) as Partial<TimerState>
    const mode: TimerMode = parsed.mode === 'deep' || parsed.mode === 'break' || parsed.mode === 'focus' ? parsed.mode : 'focus'
    return {
      mode,
      running: Boolean(parsed.running && parsed.startedAt),
      startedAt: typeof parsed.startedAt === 'number' ? parsed.startedAt : null,
      accumulatedSec: Math.max(0, Number(parsed.accumulatedSec) || 0),
      completed: Boolean(parsed.completed),
    }
  } catch {
    return DEFAULT_STATE
  }
}

function playChime() {
  try {
    const AudioCtor = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
    if (!AudioCtor) return
    const ctx = new AudioCtor()
    const notes = [523.25, 659.25, 783.99]
    notes.forEach((freq, index) => {
      const osc = ctx.createOscillator()
      const gain = ctx.createGain()
      osc.type = 'sine'
      osc.frequency.value = freq
      const start = ctx.currentTime + index * 0.16
      gain.gain.setValueAtTime(0.0001, start)
      gain.gain.exponentialRampToValueAtTime(0.16, start + 0.03)
      gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.5)
      osc.connect(gain)
      gain.connect(ctx.destination)
      osc.start(start)
      osc.stop(start + 0.55)
    })
    window.setTimeout(() => void ctx.close().catch(() => undefined), 1600)
  } catch {
    // Audio is a nice-to-have; never let it break the timer.
  }
}

export function FocusTimerProvider({ children }: { children: ReactNode }) {
  const { toast } = useToast()
  const [state, setState] = useState<TimerState>(() => loadState())
  const [now, setNow] = useState(() => Date.now())
  const [logging, setLogging] = useState(false)
  const finishedRef = useRef(false)

  const durationSec = TIMER_MODES[state.mode].minutes * 60
  const liveElapsed = state.running && state.startedAt ? (now - state.startedAt) / 1000 : 0
  const elapsedSec = Math.min(durationSec, Math.max(0, state.accumulatedSec + liveElapsed))
  const remainingSec = Math.max(0, durationSec - elapsedSec)
  const progress = durationSec ? Math.min(1, elapsedSec / durationSec) : 0

  // Tick while running.
  useEffect(() => {
    if (!state.running) return
    const id = window.setInterval(() => setNow(Date.now()), 250)
    return () => window.clearInterval(id)
  }, [state.running])

  // Persist across reloads.
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state))
    } catch {
      // Storage can be unavailable in private mode; ignore.
    }
  }, [state])

  // Detect completion.
  useEffect(() => {
    if (!state.running || elapsedSec < durationSec) {
      if (elapsedSec < durationSec) finishedRef.current = false
      return
    }
    if (finishedRef.current) return
    finishedRef.current = true
    setState((prev) => ({
      ...prev,
      running: false,
      startedAt: null,
      accumulatedSec: durationSec,
      completed: true,
    }))
    playChime()
    const info = TIMER_MODES[state.mode]
    if (state.mode === 'break') {
      toast(`Break finished — ${info.minutes} minutes recharged. Ready for the next block?`, 'info')
    } else {
      toast(`Session complete! ${info.minutes} focused minutes logged and ready to save.`, 'success')
    }
  }, [elapsedSec, durationSec, state.running, state.mode, toast])

  const start = useCallback(() => {
    setNow(Date.now())
    setState((prev) => {
      if (prev.running) return prev
      // Restart from zero if the previous session already finished.
      const base = prev.completed ? 0 : prev.accumulatedSec
      return { ...prev, running: true, startedAt: Date.now(), accumulatedSec: base, completed: false }
    })
  }, [])

  const pause = useCallback(() => {
    setState((prev) => {
      if (!prev.running || !prev.startedAt) return prev
      const extra = Math.max(0, (Date.now() - prev.startedAt) / 1000)
      const cap = TIMER_MODES[prev.mode].minutes * 60
      return {
        ...prev,
        running: false,
        startedAt: null,
        accumulatedSec: Math.min(cap, prev.accumulatedSec + extra),
      }
    })
  }, [])

  const reset = useCallback(() => {
    finishedRef.current = false
    setState((prev) => ({ ...DEFAULT_STATE, mode: prev.mode }))
  }, [])

  const setMode = useCallback((mode: TimerMode) => {
    finishedRef.current = false
    setState({ ...DEFAULT_STATE, mode })
  }, [])

  const logSession = useCallback(
    async ({ trackId, notes }: { trackId: number | null; notes: string }) => {
      const minutes = Math.max(1, Math.round(elapsedSec / 60))
      setLogging(true)
      try {
        await api.post('/sessions', {
          track_id: trackId,
          session_date: todayISO(),
          planned_minutes: TIMER_MODES[state.mode].minutes,
          actual_minutes: Math.min(1440, minutes),
          notes: notes.trim() || `Focus timer — ${TIMER_MODES[state.mode].label} session`,
        })
        finishedRef.current = false
        setState((prev) => ({ ...DEFAULT_STATE, mode: prev.mode }))
        toast(`Logged ${minutes} ${minutes === 1 ? 'minute' : 'minutes'} of focused study. Keep the streak alive!`, 'success')
        window.dispatchEvent(new Event('ppo:session-logged'))
        return true
      } catch (err) {
        toast(err instanceof Error ? err.message : 'Could not log the session. Try again.', 'error')
        return false
      } finally {
        setLogging(false)
      }
    },
    [elapsedSec, state.mode, toast],
  )

  const value = useMemo<FocusTimerValue>(
    () => ({
      ...state,
      elapsedSec,
      durationSec,
      remainingSec,
      progress,
      logging,
      start,
      pause,
      reset,
      setMode,
      logSession,
    }),
    [state, elapsedSec, durationSec, remainingSec, progress, logging, start, pause, reset, setMode, logSession],
  )

  return <FocusTimerContext.Provider value={value}>{children}</FocusTimerContext.Provider>
}

export function useFocusTimer(): FocusTimerValue {
  const ctx = useContext(FocusTimerContext)
  if (!ctx) throw new Error('useFocusTimer must be used inside FocusTimerProvider')
  return ctx
}

export function formatTimerClock(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds))
  const minutes = Math.floor(safe / 60)
  const seconds = safe % 60
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`
}
