import { useEffect, useState } from 'react'
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import {
  AlertTriangle,
  Award,
  BarChart3,
  CalendarCheck,
  CalendarRange,
  ChevronLeft,
  ChevronRight,
  ClipboardCheck,
  FolderKanban,
  GraduationCap,
  HeartPulse,
  LayoutDashboard,
  LogOut,
  Menu,
  NotebookPen,
  Server,
  Settings,
  Shield,
  Target,
  Trophy,
  Wallet,
  X,
  type LucideIcon,
} from 'lucide-react'

import { FocusTimerPanel, FocusTimerPill } from './FocusTimer'
import { LiveClock } from './LiveClock'
import { useAuth } from '../lib/auth'
import { initials } from '../lib/format'
import { useFetch } from '../lib/hooks'
import { api } from '../lib/api'
import type { Track } from '../lib/types'

interface NavItem {
  to: string
  label: string
  icon: LucideIcon
  end?: boolean
}

function BrandMark({ size = 36 }: { size?: number }) {
  return (
    <div
      className="brand-mark shrink-0"
      style={{ width: size, height: size, fontSize: size * 0.44 }}
      aria-hidden="true"
    >
      <span>P</span>
    </div>
  )
}

export function Layout() {
  const { user, logout } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const [collapsed, setCollapsed] = useState(() => localStorage.getItem('ppo_sidebar_collapsed') === '1')
  const [mobileOpen, setMobileOpen] = useState(false)
  const [timerOpen, setTimerOpen] = useState(false)

  const { data: tracks } = useFetch(() => api.get<Track[]>('/tracks'), [])

  useEffect(() => {
    setMobileOpen(false)
    setTimerOpen(false)
  }, [location.pathname])

  useEffect(() => {
    if (!timerOpen) return
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setTimerOpen(false)
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [timerOpen])

  useEffect(() => {
    localStorage.setItem('ppo_sidebar_collapsed', collapsed ? '1' : '0')
  }, [collapsed])

  const backendTrack = (tracks || []).find((t) => !t.archived && t.name.toLowerCase().includes('backend'))
  const cyberTrack = (tracks || []).find((t) => {
    if (t.archived) return false
    const name = t.name.toLowerCase()
    return name.includes('ethical') || name.includes('hacking') || name.includes('cyber') || name.includes('security')
  })

  const groups: { label: string; items: NavItem[] }[] = [
    {
      label: 'Overview',
      items: [
        { to: '/', label: 'Dashboard', icon: LayoutDashboard, end: true },
        { to: '/analytics', label: 'Analytics', icon: BarChart3 },
      ],
    },
    {
      label: 'Plan',
      items: [
        { to: '/planner', label: 'Daily Planner', icon: CalendarCheck },
        { to: '/weekly', label: 'Weekly Goals', icon: Target },
        { to: '/monthly', label: 'Monthly Goals', icon: CalendarRange },
        { to: '/annual', label: 'Annual Goals', icon: Trophy },
        { to: '/missed-targets', label: 'Missed Targets', icon: AlertTriangle },
      ],
    },
    {
      label: 'Learn',
      items: [
        { to: '/learning', label: 'Learning Tracker', icon: GraduationCap },
        ...(backendTrack ? [{ to: `/tracks/${backendTrack.id}`, label: backendTrack.name, icon: Server }] : []),
        ...(cyberTrack ? [{ to: `/tracks/${cyberTrack.id}`, label: cyberTrack.name, icon: Shield }] : []),
        { to: '/assessments', label: 'Assessments', icon: ClipboardCheck },
        { to: '/projects', label: 'Projects', icon: FolderKanban },
        { to: '/achievements', label: 'Achievements', icon: Award },
      ],
    },
    {
      label: 'Life',
      items: [
        { to: '/finance', label: 'Finance', icon: Wallet },
        { to: '/reviews', label: 'Reviews', icon: NotebookPen },
        { to: '/personal', label: 'Personal Development', icon: HeartPulse },
        { to: '/settings', label: 'Settings', icon: Settings },
      ],
    },
  ]

  const handleLogout = async () => {
    await logout()
    navigate('/login', { replace: true })
  }

  return (
    <div className="app-shell">
      {mobileOpen && <div className="mobile-overlay fixed inset-0 z-40 bg-black/65 backdrop-blur-sm" onClick={() => setMobileOpen(false)} />}
      <aside className={`sidebar ${collapsed ? 'collapsed' : ''} ${mobileOpen ? 'mobile-open' : ''}`}>
        <div className="flex min-h-[66px] items-center gap-3 border-b border-[var(--border)] px-4">
          <BrandMark />
          <div className="brand-text min-w-0 flex-1">
            <p className="truncate text-[13.5px] font-extrabold tracking-tight">Progress Tracker</p>
            <p className="truncate text-[9.5px] font-bold tracking-[0.15em] text-[var(--faint)]">LEARN. BUILD. PRACTISE.</p>
          </div>
          <button className="btn btn-ghost btn-icon mobile-close-btn" onClick={() => setMobileOpen(false)} aria-label="Close menu">
            <X size={18} />
          </button>
        </div>

        <nav className="sidebar-scroll">
          {groups.map((group) => (
            <div key={group.label}>
              <p className="nav-group-label">{group.label}</p>
              {group.items.map((item) => {
                const Icon = item.icon
                return (
                  <NavLink
                    key={`${group.label}-${item.label}`}
                    to={item.to}
                    end={item.end}
                    className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}
                    title={collapsed ? item.label : undefined}
                  >
                    <Icon size={17} strokeWidth={2} />
                    <span className="nav-label truncate">{item.label}</span>
                  </NavLink>
                )
              })}
            </div>
          ))}
        </nav>

        <div className="border-t border-[var(--border)] p-3">
          <div className="sidebar-quote desktop-sidebar-footer mb-2 rounded-xl border border-[var(--border)] bg-black/20 p-3">
            <p className="text-[11px] font-semibold leading-snug text-[var(--text-soft)]">“Small daily improvements compound.”</p>
            <p className="mt-1 text-[10px] text-[var(--faint)]">Show up again tomorrow.</p>
          </div>
          <button
            className="btn btn-ghost desktop-collapse-btn w-full justify-start px-3"
            onClick={() => setCollapsed((value) => !value)}
            title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          >
            {collapsed ? <ChevronRight size={17} /> : <ChevronLeft size={17} />}
            <span className="sidebar-footer-text text-xs">Collapse sidebar</span>
          </button>
          <div className="desktop-sidebar-footer mt-1 items-center gap-2 px-3 py-2">
            <div className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
            <span className="sidebar-footer-text text-[10.5px] text-[var(--faint)]">Personal workspace · v1.0</span>
          </div>
        </div>
      </aside>

      <div className={`main-area ${collapsed ? 'collapsed' : ''}`}>
        <header className="topbar">
          <button className="btn btn-ghost btn-icon mobile-menu-btn" onClick={() => setMobileOpen(true)} aria-label="Open menu">
            <Menu size={19} />
          </button>
          <div className="min-w-0 flex-1">
            <p className="hidden truncate text-[11px] font-semibold uppercase tracking-[0.13em] text-[var(--faint)] sm:block">
              Progress Tracker <span className="mx-1.5 opacity-40">/</span> LEARN. BUILD. PRACTISE. IMPROVE.
            </p>
            <p className="truncate text-sm font-semibold sm:hidden">Progress Tracker</p>
          </div>
          <LiveClock className="hidden xl:inline-flex" />
          <FocusTimerPill onClick={() => setTimerOpen((value) => !value)} open={timerOpen} />
          {user?.demo_data_loaded && (
            <span className="badge badge-amber hidden sm:inline-flex">Demo data loaded</span>
          )}
          <div className="flex items-center gap-2 rounded-xl border border-[var(--border)] bg-white/[0.03] py-1 pl-1 pr-2.5">
            <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-[var(--accent-soft)] text-[11px] font-bold text-[#c7ceff]">
              {initials(user?.full_name, user?.email)}
            </div>
            <div className="hidden max-w-[150px] lg:block">
              <p className="truncate text-[12px] font-semibold leading-tight">{user?.full_name || 'My account'}</p>
              <p className="truncate text-[10px] leading-tight text-[var(--faint)]">{user?.email}</p>
            </div>
          </div>
          <button className="btn btn-ghost btn-icon" onClick={handleLogout} aria-label="Log out" title="Log out">
            <LogOut size={17} />
          </button>
        </header>

        {timerOpen && (
          <>
            <div className="timer-popover-backdrop" onClick={() => setTimerOpen(false)} />
            <div className="timer-popover" role="dialog" aria-label="Focus timer">
              <div className="mb-3 flex items-center justify-between">
                <p className="text-sm font-bold tracking-tight">Focus Timer</p>
                <button className="btn btn-ghost btn-icon" onClick={() => setTimerOpen(false)} aria-label="Close timer">
                  <X size={16} />
                </button>
              </div>
              <FocusTimerPanel compact />
            </div>
          </>
        )}

        {user?.demo_data_loaded && (
          <div className="border-b border-amber-400/20 bg-amber-400/[0.07] px-4 py-2 text-center text-[11.5px] text-amber-200">
            Demo data is loaded so every screen has real records to show.{' '}
            <NavLink to="/settings" className="font-semibold underline underline-offset-2">Clear it in Settings</NavLink>{' '}
            before using the app for your own progress.
          </div>
        )}

        <main className="page">
          <div key={location.pathname} className="page-enter">
            <Outlet />
          </div>
        </main>
      </div>
    </div>
  )
}
