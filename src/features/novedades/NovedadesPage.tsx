import { useState, useEffect } from 'react';
import { supabase } from '../../lib/supabase';
import { AlertCircle, Plus, Loader2, Trash2 } from 'lucide-react';
import type { Proyecto } from '../../types';
import toast from 'react-hot-toast';
import Modal from '../../components/ui/Modal';
import { useAuth } from '../auth/AuthContext';

export default function NovedadesPage() {
  const { session } = useAuth();
  const [proyectos, setProyectos] = useState<Proyecto[]>([]);
  const [selectedProyectoId, setSelectedProyectoId] = useState<string>('');
  
  const [novedades, setNovedades] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  
  const [formData, setFormData] = useState({
    fecha: new Date().toISOString().split('T')[0],
    tipo: 'interno',
    hh_perdidas: 0,
    descripcion: ''
  });

  const fetchProyectos = async () => {
    const { data } = await supabase.from('proyectos').select('*').order('created_at', { ascending: false });
    if (data && data.length > 0) {
      setProyectos(data);
      if (!selectedProyectoId) setSelectedProyectoId(data[0].id);
    }
  };

  const fetchNovedades = async (proyectoId: string) => {
    setLoading(true);
    const { data, error } = await supabase
      .from('novedades')
      .select('*, perfiles(nombre_completo)')
      .eq('proyecto_id', proyectoId)
      .order('fecha', { ascending: false });
      
    if (error) {
      toast.error('Error al cargar novedades');
    } else {
      setNovedades(data || []);
    }
    setLoading(false);
  };

  useEffect(() => {
    fetchProyectos();
  }, []);

  useEffect(() => {
    if (selectedProyectoId) {
      fetchNovedades(selectedProyectoId);
    }
  }, [selectedProyectoId]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedProyectoId) return toast.error('Selecciona un proyecto');
    if (formData.hh_perdidas <= 0) return toast.error('Las horas perdidas deben ser mayores a 0');

    setSaving(true);
    try {
      const { error } = await supabase.from('novedades').insert([{
        proyecto_id: selectedProyectoId,
        fecha: formData.fecha,
        tipo: formData.tipo,
        hh_perdidas: formData.hh_perdidas,
        descripcion: formData.descripcion,
        reportado_por: session?.user.id
      }]);

      if (error) throw error;
      toast.success('Novedad reportada correctamente');
      setIsModalOpen(false);
      setFormData({ ...formData, hh_perdidas: 0, descripcion: '' });
      fetchNovedades(selectedProyectoId);
    } catch (err: any) {
      toast.error(err.message || 'Error al guardar novedad');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: string) => {
    if (!confirm('¿Seguro que deseas eliminar esta novedad permanentemente?')) return;
    try {
      const { error } = await supabase.from('novedades').delete().eq('id', id);
      if (error) throw error;
      toast.success('Novedad eliminada');
      fetchNovedades(selectedProyectoId);
    } catch (err: any) {
      toast.error(err.message || 'Error al eliminar');
    }
  };

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">Manejo de Novedades (HH Perdidas)</h1>
          <p className="page-description">Registra los tiempos muertos y desviaciones para justificar métricas SPI/CPI</p>
        </div>
        <div style={{ display: 'flex', gap: 'var(--space-3)', alignItems: 'center' }}>
           <select 
              className="form-select" 
              value={selectedProyectoId} 
              onChange={e => setSelectedProyectoId(e.target.value)}
              style={{ minWidth: 250 }}
           >
              {proyectos.map(p => (
                 <option key={p.id} value={p.id}>Proyecto - {p.nombre}</option>
              ))}
           </select>
           <button className="btn btn-primary" onClick={() => setIsModalOpen(true)} disabled={!selectedProyectoId}>
             <Plus size={16} />
             Nueva Novedad
           </button>
        </div>
      </div>

      <div className="card" style={{ padding: 0, overflow: 'hidden' }}>
        {loading ? (
          <div style={{ padding: 'var(--space-12)', textAlign: 'center' }}>
            <Loader2 className="lucide-spin text-muted" size={32} style={{ margin: '0 auto' }} />
          </div>
        ) : novedades.length === 0 ? (
          <div className="empty-state">
             <AlertCircle size={48} className="text-muted" style={{ margin: '0 auto var(--space-4)', opacity: 0.5 }} />
             <div className="empty-state-title">No hay novedades registradas</div>
             <p>Este proyecto marcha sin incidentes de tiempo muerto reportados.</p>
          </div>
        ) : (
          <div className="table-responsive">
            <table className="table">
              <thead>
                <tr>
                  <th style={{ width: '120px' }}>Fecha</th>
                  <th>Responsabilidad</th>
                  <th className="text-right">Horas H. Perdidas</th>
                  <th>Descripción / Causa</th>
                  <th>Reportado Por</th>
                  <th className="text-right">Acciones</th>
                </tr>
              </thead>
              <tbody>
                {novedades.map(n => (
                  <tr key={n.id}>
                    <td className="font-mono text-muted">{n.fecha}</td>
                    <td>
                      <span className={`badge ${n.tipo === 'cliente' ? 'badge-warning' : 'badge-danger'}`}>
                         {n.tipo === 'cliente' ? 'Atribuible al Cliente' : 'Atribuible a Contratista'}
                      </span>
                    </td>
                    <td className="text-right font-mono" style={{ color: 'var(--color-danger)', fontWeight: 600 }}>
                       {n.hh_perdidas} hh
                    </td>
                    <td style={{ maxWidth: 300, whiteSpace: 'normal', fontSize: '0.8125rem' }}>
                       {n.descripcion}
                    </td>
                    <td className="text-muted" style={{ fontSize: '0.8125rem' }}>
                       {n.perfiles?.nombre_completo || 'Desconocido'}
                    </td>
                    <td className="text-right">
                       <button className="btn btn-ghost btn-icon btn-danger" onClick={() => handleDelete(n.id)} title="Eliminar">
                          <Trash2 size={16} />
                       </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <Modal isOpen={isModalOpen} onClose={() => setIsModalOpen(false)} title="Reportar Nueva Novedad">
        <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-5)' }}>
          <div className="form-grid">
            <div className="form-group">
               <label className="form-label required">Fecha del Incidente</label>
               <input type="date" className="form-control" value={formData.fecha} onChange={e => setFormData({...formData, fecha: e.target.value})} required />
            </div>
            <div className="form-group">
               <label className="form-label required">Total Horas Hombre Perdidas</label>
               <input type="number" step="0.1" className="form-control" value={formData.hh_perdidas} onChange={e => setFormData({...formData, hh_perdidas: parseFloat(e.target.value)})} required placeholder="Ej. 16 (2 personas x 8 horas)" />
               <div className="form-hint">Suma de las horas de todo el personal detenido.</div>
            </div>
          </div>
          
          <div className="form-group">
             <label className="form-label required">Categoría / Responsabilidad</label>
             <select className="form-select" value={formData.tipo} onChange={e => setFormData({...formData, tipo: e.target.value as 'interno'|'cliente'})} required>
                <option value="interno">Atribuible a Nosotros (Lluvia, Daño de Equipo, Ausentismo)</option>
                <option value="cliente">Atribuible al Cliente (Espera de Permisos, Rediseños, Demora en Vobo)</option>
             </select>
          </div>
          
          <div className="form-group">
             <label className="form-label required">Descripción Detallada</label>
             <textarea 
               className="form-textarea" 
               value={formData.descripcion} 
               onChange={e => setFormData({...formData, descripcion: e.target.value})} 
               required 
               placeholder="Describe la situación, por qué se detuvo el trabajo y quiénes se vieron afectados..."
             />
          </div>

          <div className="modal-actions">
            <button type="button" className="btn btn-outline" onClick={() => setIsModalOpen(false)} disabled={saving}>Cancelar</button>
            <button type="submit" className="btn btn-danger" disabled={saving}>
              {saving ? <Loader2 size={16} className="lucide-spin" /> : 'Registrar Tiempo Muerto'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
