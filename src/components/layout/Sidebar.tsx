import { useState, useEffect } from 'react';
import { NavLink, useNavigate } from 'react-router-dom';
import { useAuth } from '../../features/auth/AuthContext';
import {
  BarChart3, FolderKanban, GitBranch, ClipboardList,
  Users, FileSpreadsheet, LogOut, ChevronRight,
  LayoutDashboard, AlertCircle, Moon, Sun, Image, ShieldCheck
} from 'lucide-react';

const NAV_ITEMS = [
  {
    section: 'Principal',
    items: [
      { to: '/dashboard', icon: LayoutDashboard, label: 'Dashboard' },
      { to: '/proyectos', icon: FolderKanban, label: 'Proyectos' },
    ],
  },
  {
    section: 'Planificación',
    items: [
      { to: '/wbs', icon: GitBranch, label: 'WBS / PDT' },
    ],
  },
  {
    section: 'Ejecución',
    items: [
      { to: '/reportes', icon: ClipboardList, label: 'Reportes Diarios' },
      { to: '/novedades', icon: AlertCircle, label: 'Novedades' },
      { to: '/valorizaciones', icon: Image, label: 'Evidencias y Dosier' },
    ],
  },
  {
    section: 'Administración',
    items: [
      { to: '/personal', icon: Users, label: 'Personal' },
      { to: '/importador', icon: FileSpreadsheet, label: 'Importador CSV' },
      { to: '/admin/usuarios', icon: ShieldCheck, label: 'Usuarios y Permisos' },
    ],
  },
];

export default function Sidebar() {
  const { perfil, rol, signOut } = useAuth();
  const navigate = useNavigate();
  const [isDark, setIsDark] = useState(false);

  useEffect(() => {
    const savedTheme = localStorage.getItem('theme');
    // Default to light mode (false) if none saved, otherwise check if dark.
    if (savedTheme === 'dark') {
      setIsDark(true);
      document.documentElement.classList.add('dark');
    } else {
      setIsDark(false);
      document.documentElement.classList.remove('dark');
    }
  }, []);

  const toggleTheme = () => {
    setIsDark(prev => {
      const newDark = !prev;
      if (newDark) {
        document.documentElement.classList.add('dark');
        localStorage.setItem('theme', 'dark');
      } else {
        document.documentElement.classList.remove('dark');
        localStorage.setItem('theme', 'light');
      }
      return newDark;
    });
  };

  async function handleLogout() {
    await signOut();
    navigate('/login');
  }

  return (
    <aside className="sidebar">
      {/* Logo */}
      <div className="sidebar-logo" style={{ padding: 'var(--space-6) var(--space-5)', borderBottom: 'none' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-3)' }}>
            <div className="sidebar-logo-icon">
            <BarChart3 size={20} color="white" />
            </div>
            <div>
            <div className="sidebar-logo-text" style={{ fontSize: '1.25rem', letterSpacing: '-0.03em', textTransform: 'capitalize' }}>Proyectos</div>
            </div>
        </div>
      </div>

      {/* Navegación */}
      <nav className="sidebar-nav">
        {NAV_ITEMS.map(group => (
          <div key={group.section}>
            <div className="nav-section-label" style={{ opacity: 0.6 }}>{group.section}</div>
            {group.items.map(item => (
              <NavLink
                key={item.to}
                to={item.to}
                id={`nav-${item.label.toLowerCase().replace(/\s/g, '-')}`}
                className={({ isActive }) => `nav-item${isActive ? ' active' : ''}`}
              >
                <item.icon className="nav-icon" size={18} />
                <span style={{ flex: 1 }}>{item.label}</span>
                <ChevronRight size={14} style={{ opacity: 0.4 }} />
              </NavLink>
            ))}
          </div>
        ))}
      </nav>

      {/* Footer con usuario */}
      <div className="sidebar-footer" style={{ borderTop: 'none', padding: '0 var(--space-4) var(--space-4) var(--space-4)' }}>
        <div style={{
          display: 'flex', alignItems: 'center', gap: 'var(--space-3)',
          padding: 'var(--space-3)', borderRadius: 'var(--radius-lg)',
          background: 'var(--bg-card)', border: '1px solid var(--border-color)',
          marginBottom: 'var(--space-3)', boxShadow: 'var(--shadow-sm)'
        }}>
          <div style={{
            width: 36, height: 36, borderRadius: '50%',
            background: 'var(--color-primary-200)',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            fontSize: '0.875rem', fontWeight: 700, color: '#fff', flexShrink: 0,
          }}>
            {perfil?.nombre_completo?.[0]?.toUpperCase() ?? 'U'}
          </div>
          <div style={{ overflow: 'hidden', flex: 1, minWidth: 0 }}>
            <div style={{ fontSize: '0.8125rem', fontWeight: 600, textOverflow: 'ellipsis', overflow: 'hidden', whiteSpace: 'nowrap' }}>
              {perfil?.nombre_completo ?? 'Usuario'}
            </div>
            <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)', textTransform: 'capitalize' }}>
              {rol ?? 'cargando...'}
            </div>
          </div>
        </div>
        
        <div style={{ display: 'flex', gap: 'var(--space-2)' }}>
          <button
            onClick={toggleTheme}
            className="btn btn-ghost"
            style={{ padding: 'var(--space-2)', borderRadius: 'var(--radius-md)', background: 'var(--bg-card)' }}
            title="Cambiar Tema"
          >
            {isDark ? <Sun size={18} /> : <Moon size={18} />}
          </button>
          <button
            onClick={handleLogout}
            id="sidebar-logout-btn"
            className="btn btn-ghost"
            style={{ flex: 1, justifyContent: 'center', gap: 'var(--space-2)', background: 'var(--bg-card)' }}
          >
            <LogOut size={16} />
            Cerrar sesión
          </button>
        </div>
      </div>
    </aside>
  );
}
