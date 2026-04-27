import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { Toaster } from 'react-hot-toast';
import { AuthProvider } from './features/auth/AuthContext';
import PrivateRoute from './routes/PrivateRoute';
import AppLayout from './components/layout/AppLayout';
import LoginPage from './features/auth/LoginPage';
import DashboardPage from './features/dashboard/DashboardPage';
import ProyectosPage from './features/proyectos/ProyectosPage';

import WbsPage from './features/wbs/WbsPage';
import ReportesPage from './features/reportes/ReportesPage';
import PersonalPage from './features/personal/PersonalPage';
import NovedadesPage from './features/novedades/NovedadesPage';
import ValorizacionesPage from './features/valorizaciones/ValorizacionesPage';
import ImportadorPage from './features/importador/ImportadorPage';
import UsuariosPage from './features/admin/UsuariosPage';

// Páginas placeholder para sprints futuros
// Páginas placeholder para sprints futuros
// (Remove ComingSoon if not used, or keep if you plan to use it soon. 
// But since it's unused and causing build failure, I'll remove it.)


export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <Toaster
          position="top-right"
          toastOptions={{
            style: {
              background: 'var(--bg-card)',
              color: 'var(--text-primary)',
              border: '1px solid var(--border-color)',
              borderRadius: 'var(--radius-lg)',
              fontSize: '0.875rem',
            },
          }}
        />
        <Routes>
          <Route path="/login" element={<LoginPage />} />

          <Route element={<PrivateRoute />}>
            <Route element={<AppLayout><Navigate to="/dashboard" /></AppLayout>} path="/" />

            {/* Dashboard */}
            <Route path="/dashboard" element={
              <AppLayout><DashboardPage /></AppLayout>
            } />

            {/* Proyectos */}
            <Route path="/proyectos" element={
              <AppLayout><ProyectosPage /></AppLayout>
            } />

            {/* WBS — Sprint 1 */}
            <Route path="/wbs" element={
              <AppLayout><WbsPage /></AppLayout>
            } />

            {/* Reportes Diarios — Sprint 3 */}
            <Route path="/reportes" element={
              <AppLayout><ReportesPage /></AppLayout>
            } />

            {/* Novedades */}
            <Route path="/novedades" element={
              <AppLayout><NovedadesPage /></AppLayout>
            } />

            {/* Valorizaciones - Evidencias (Sprint 4) */}
            <Route path="/valorizaciones" element={
              <AppLayout><ValorizacionesPage /></AppLayout>
            } />

            {/* Personal */}
            <Route path="/personal" element={
              <AppLayout><PersonalPage /></AppLayout>
            } />

            {/* Importador — Sprint 5 */}
            <Route path="/importador" element={
              <AppLayout><ImportadorPage /></AppLayout>
            } />

            {/* Ruta anidada de admin */}
            <Route element={<PrivateRoute allowedRoles={['administrador']} />}>
              <Route path="/admin/usuarios" element={
                <AppLayout><UsuariosPage /></AppLayout>
              } />
            </Route>
          </Route>

          <Route path="*" element={<Navigate to="/dashboard" replace />} />
        </Routes>
      </AuthProvider>
    </BrowserRouter>
  );
}
