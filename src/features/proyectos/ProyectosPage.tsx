import { useState, useEffect } from 'react';
import { supabase } from '../../lib/supabase';
import { FolderKanban, Plus, Search, Calendar, User, TrendingUp, Loader2 } from 'lucide-react';
import ProyectosForm from './ProyectosForm';
import type { Proyecto } from '../../types';

const ESTADO_LABELS: Record<string, string> = {
  planificacion: 'Planificación',
  ejecucion: 'En Ejecución',
  cerrado: 'Cerrado',
  suspendido: 'Suspendido',
};

const ESTADO_BADGE: Record<string, string> = {
  planificacion: 'badge-info',
  ejecucion: 'badge-success',
  cerrado: 'badge-gray',
  suspendido: 'badge-danger',
};

function getSemaforoClass(real: number, planeado: number) {
  const sv = real - planeado;
  if (sv < 0) return 'danger';
  if (sv === 0) return 'warning';
  return 'success';
}

export default function ProyectosPage() {
  const [proyectos, setProyectos] = useState<Proyecto[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [estadoFilter, setEstadoFilter] = useState('');
  
  // Modal state
  const [isModalOpen, setIsModalOpen] = useState(false);

  const fetchProyectos = async () => {
    setLoading(true);
    // Para simplificar, obtenemos los proyectos. Las métricas EVM se calcularán usando la vista en el futuro
    // o se simularán aquí hasta poblar la BDD.
    const { data, error } = await supabase
      .from('proyectos')
      .select('*')
      .order('created_at', { ascending: false });

    if (!error && data) {
      setProyectos(data as Proyecto[]);
    }
    setLoading(false);
  };

  useEffect(() => {
    fetchProyectos();
  }, []);

  const filteredProyectos = proyectos.filter(p => {
    const matchName = p.nombre.toLowerCase().includes(searchTerm.toLowerCase());
    const matchEstado = estadoFilter ? p.estado === estadoFilter : true;
    return matchName && matchEstado;
  });

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">Proyectos</h1>
          <p className="page-description">Gestión y seguimiento de todos los proyectos activos</p>
        </div>
        <button id="btn-nuevo-proyecto" className="btn btn-primary" onClick={() => setIsModalOpen(true)}>
          <Plus size={16} />
          Nuevo Proyecto
        </button>
      </div>

      {/* Buscador */}
      <div style={{
        display: 'flex', gap: 'var(--space-3)',
        marginBottom: 'var(--space-6)', flexWrap: 'wrap',
      }}>
        <div style={{ position: 'relative', flex: 1, minWidth: 240 }}>
          <Search size={14} style={{
            position: 'absolute', left: '0.875rem', top: '50%',
            transform: 'translateY(-50%)', color: 'var(--text-muted)',
          }} />
          <input
            id="proyectos-search"
            type="text"
            className="form-input"
            placeholder="Buscar proyectos..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            style={{ paddingLeft: '2.25rem' }}
          />
        </div>
        <select id="proyectos-filter-estado" className="form-select" value={estadoFilter} onChange={e => setEstadoFilter(e.target.value)} style={{ width: 'auto', minWidth: 160 }}>
          <option value="">Todos los estados</option>
          <option value="ejecucion">En Ejecución</option>
          <option value="planificacion">Planificación</option>
          <option value="cerrado">Cerrado</option>
        </select>
      </div>

      {/* Lista de proyectos */}
      {loading ? (
        <div style={{ display: 'flex', justifyContent: 'center', padding: 'var(--space-16)' }}>
          <Loader2 className="lucide-spin text-muted" size={32} />
        </div>
      ) : filteredProyectos.length === 0 ? (
         <div className="card">
           <div className="empty-state">
             <div className="empty-state-title">No hay proyectos</div>
             <p style={{ marginTop: 8 }}>Crea tu primer proyecto para comenzar.</p>
           </div>
         </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-4)' }}>
          {filteredProyectos.map((p) => {
            // Simulando EVM 0% hasta tener data en WBS cargada
            const avance_real = 0;
            const avance_planeado = 0;
            const semaforo = getSemaforoClass(avance_real, avance_planeado);
            return (
              <div key={p.id} className="card" style={{ cursor: 'pointer' }}>
                <div style={{ display: 'flex', alignItems: 'flex-start', gap: 'var(--space-4)', flexWrap: 'wrap' }}>
                  {/* Icono semáforo */}
                  <div className={`kpi-icon ${semaforo}`} style={{ flexShrink: 0 }}>
                    <FolderKanban size={20} />
                  </div>

                  {/* Info principal */}
                  <div style={{ flex: 1, minWidth: 200 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-3)', flexWrap: 'wrap', marginBottom: 'var(--space-2)' }}>
                      <h3 style={{ fontSize: '1rem', fontWeight: 600 }}>{p.nombre}</h3>
                      <span className={`badge ${ESTADO_BADGE[p.estado]}`}>
                        {ESTADO_LABELS[p.estado]}
                      </span>
                    </div>
                    <div style={{ display: 'flex', gap: 'var(--space-5)', fontSize: '0.8125rem', color: 'var(--text-secondary)' }}>
                      <span style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                        <User size={13} /> {p.cliente}
                      </span>
                      <span style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                        <Calendar size={13} /> {p.fecha_inicio} → {p.fecha_fin}
                      </span>
                    </div>
                  </div>

                  {/* Avance */}
                  <div style={{ minWidth: 200, flex: '0 0 240px' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.75rem', color: 'var(--text-muted)', marginBottom: 6 }}>
                      <span style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                        <TrendingUp size={12} /> Real: <strong style={{ color: 'var(--text-primary)' }}>{avance_real}%</strong>
                      </span>
                      <span>Planeado: {avance_planeado}%</span>
                    </div>
                    <div className="progress-bar">
                      <div
                        className={`progress-fill ${semaforo}`}
                        style={{ width: `${avance_real}%` }}
                      />
                    </div>
                    <div style={{ marginTop: 6, fontSize: '0.75rem', color: 'var(--text-muted)', textAlign: 'right' }}>
                      SV: <span style={{ color: semaforo === 'danger' ? 'var(--color-danger)' : 'var(--color-success)', fontWeight: 600 }}>
                        {avance_real - avance_planeado > 0 ? '+' : ''}{avance_real - avance_planeado}%
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Formulario Modal */}
      <ProyectosForm 
        isOpen={isModalOpen} 
        onClose={() => setIsModalOpen(false)} 
        onSuccess={fetchProyectos} 
      />
    </div>
  );
}
