import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'

import { Layout } from './components/Layout'
import { AuthProvider, ProtectedRoute } from './lib/auth'
import { FocusTimerProvider } from './lib/focusTimer'
import { ToastProvider } from './lib/toast'
import { Achievements } from './pages/Achievements'
import { Analytics } from './pages/Analytics'
import { AnnualGoals } from './pages/AnnualGoals'
import { Assessments } from './pages/Assessments'
import { DailyPlanner } from './pages/DailyPlanner'
import { Dashboard } from './pages/Dashboard'
import { Finance } from './pages/Finance'
import { LearningTracker } from './pages/LearningTracker'
import { Login } from './pages/Login'
import { MissedTargets } from './pages/MissedTargets'
import { MonthlyGoals } from './pages/MonthlyGoals'
import { NotFound } from './pages/NotFound'
import { Personal } from './pages/Personal'
import { Projects } from './pages/Projects'
import { Reviews } from './pages/Reviews'
import { SettingsPage } from './pages/Settings'
import { TrackPage } from './pages/TrackPage'
import { WeeklyGoals } from './pages/WeeklyGoals'

export function App() {
  return (
    <AuthProvider>
      <ToastProvider>
        <FocusTimerProvider>
          <div className="bg-aurora" aria-hidden="true">
            <span />
            <span />
            <span />
          </div>
          <BrowserRouter>
            <Routes>
              <Route path="/login" element={<Login />} />
              <Route
                element={
                  <ProtectedRoute>
                    <Layout />
                  </ProtectedRoute>
                }
              >
                <Route index element={<Dashboard />} />
                <Route path="planner" element={<DailyPlanner />} />
                <Route path="weekly" element={<WeeklyGoals />} />
                <Route path="monthly" element={<MonthlyGoals />} />
                <Route path="annual" element={<AnnualGoals />} />
                <Route path="missed-targets" element={<MissedTargets />} />
                <Route path="learning" element={<LearningTracker />} />
                <Route path="tracks/:trackId" element={<TrackPage />} />
                <Route path="assessments" element={<Assessments />} />
                <Route path="projects" element={<Projects />} />
                <Route path="achievements" element={<Achievements />} />
                <Route path="finance" element={<Finance />} />
                <Route path="analytics" element={<Analytics />} />
                <Route path="reviews" element={<Reviews />} />
                <Route path="personal" element={<Personal />} />
                <Route path="settings" element={<SettingsPage />} />
                <Route path="*" element={<NotFound />} />
              </Route>
              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </BrowserRouter>
        </FocusTimerProvider>
      </ToastProvider>
    </AuthProvider>
  )
}
