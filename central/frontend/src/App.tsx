import './App.css'
import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom"
import DashboardPage from "./pages/DashboardPage"
import LogsPage from "./pages/LogsPage"
import LoginPage from "./pages/LoginPage"
import UsersPage from "./pages/UsersPage"
import ProtectedRoute from "./components/ProtectedRoute"
import { AuthProvider } from "./context/AuthContext"
import SupportPage from './pages/SupportPage'
import EmergencyContactPage from './pages/EmergencyContactPage'
import ProfilePage from './pages/ProfilePage'
import { CameraAlarmProvider } from "./context/CameraAlarmContext";

function App() {
  return (
    <AuthProvider>
      <CameraAlarmProvider>
        <BrowserRouter>
          <Routes>
            {/* Public Route */}
            <Route path='/login' element={<LoginPage />} />
            <Route path='/users' element={<UsersPage />} />
            <Route path="/profile" element={<ProfilePage />} />
            <Route path="/emergency-contact" element={<EmergencyContactPage />} />
            <Route path="/support" element={<SupportPage />} />

            {/* Protected Routes Wrapper */}
            <Route element={<ProtectedRoute />}>
              {/* Redirect root to dashboard */}
              <Route path='/' element={<Navigate to="/dashboard" replace />} />

              <Route path='/dashboard' element={<DashboardPage />} />
              <Route path='/logs' element={<LogsPage />} />
            </Route>

            {/* Catch-all fallback */}
            <Route path='*' element={<Navigate to="/dashboard" replace />} />
          </Routes>
        </BrowserRouter>
      </CameraAlarmProvider>
    </AuthProvider>
  )
}

export default App