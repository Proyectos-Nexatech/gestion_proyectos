import { useState, useEffect } from 'react';
import { supabase } from '../../lib/supabase';
import { FileText, Plus, Calendar, Clock, Loader2, Users } from 'lucide-react';
import type { Proyecto, WBS, Personal } from '../../types';
import toast from 'react-hot-toast';
import Modal from '../../components/ui/Modal';

export default function ReportesPage() {
  const [proyectos, setProyectos] = useState<Proyecto[]>([]);
  const [selectedProyectoId, setSelectedProyectoId] = useState<string>('');
  const [actividades, setActividades] = useState<WBS[]>([]);
  const [reportes, setReportes] = useState<any[]>([]);
  const [personal, setPersonal] = useState<Personal[]>([]);
  const [loading, setLoading] = useState(true);

  // Modal y form state
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  
  // Data del formulario
  const [formData, setFormData] = useState({
    actividad_id: '',
    fecha: new Date().toISOString().split('T')[0],
    cantidad_ejecutada: 0,
    hh_efectivas: 0,
    estado: 'en_curso',
    observaciones: '',
    personal_ids: [] as string[]
  });

  // Cargar proyectos (Solo a los que tiene acceso)
  useEffect(() => {
    const fetchProyectos = async () => {
      const { data } = await supabase.from('proyectos').select('*').order('created_at', { ascending: false });
      if (data && data.length > 0) {
        setProyectos(data);
        setSelectedProyectoId(data[0].id);
      } else {
        setLoading(false);
      }
    };
    fetchProyectos();
  }, []);

  // Cargar WBS, Reportes y Personal cuando cambia el proyecto
  useEffect(() => {
    if (!selectedProyectoId) return;

    const fetchData = async () => {
      setLoading(true);
      
      // 1. Cargar actividades del proyecto para el selector del modal
      const { data: wbsData } = await supabase
        .from('wbs')
        .select('*')
        .eq('proyecto_id', selectedProyectoId)
        .order('esquema', { ascending: true , nullsFirst: false });
      
      if (wbsData) setActividades(wbsData);

      // 2. Cargar personal activo del proyecto para la asignación
      const { data: personalData } = await supabase
        .from('personal')
        .select('*')
        .eq('proyecto_id', selectedProyectoId)
        .eq('activo', true)
        .order('nombre_completo', { ascending: true });
        
      if (personalData) setPersonal(personalData);

      // 3. Cargar reportes de este proyecto con los nombres de la actividad y personal
      const { data: reportesData } = await supabase
        .from('reportes_diarios')
        .select(`
          *,
          wbs!inner(codigo, nombre_actividad, unidad_medida),
          reporte_personal( personal(id, nombre_completo, rol_cargo) )
        `)
        .eq('proyecto_id', selectedProyectoId)
        .order('fecha', { ascending: false });

      if (reportesData) setReportes(reportesData);
      
      setLoading(false);
    };

    fetchData();
  }, [selectedProyectoId]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.actividad_id) {
      toast.error('Debes seleccionar una actividad');
      return;
    }
    
    // VALIDACIÓN: No superar el 100% de la meta
    const actividad = getActividadSeleccionada();
    if (actividad) {
      const acumuladoAnterior = getAvanceAcumulado(actividad.id);
      const totalProyectado = acumuladoAnterior + formData.cantidad_ejecutada;
      
      // Permitimos un pequeñisimo margen de error con decimales (0.01) para problemas de precisión
      if (totalProyectado > actividad.cantidad_total_meta + 0.01) {
        toast.error(
          `¡Error de Validación!\n\nAvance previo: ${acumuladoAnterior} ${actividad.unidad_medida}\n` +
          `Añadiendo: ${formData.cantidad_ejecutada} ${actividad.unidad_medida}\n\n` +
          `Supera la meta total de ${actividad.cantidad_total_meta} ${actividad.unidad_medida}.`,
          { duration: 5000 }
        );
        return;
      }
    }
    
    setSaving(true);
    try {
      // 1. Crear el reporte principal
      const { data: insertedReporte, error: reporteError } = await supabase
        .from('reportes_diarios')
        .insert([{
          proyecto_id: selectedProyectoId,
          actividad_id: formData.actividad_id,
          fecha: formData.fecha,
          cantidad_ejecutada: formData.cantidad_ejecutada,
          hh_efectivas: formData.hh_efectivas,
          estado: formData.estado,
          observaciones: formData.observaciones
        }])
        .select()
        .single();

      if (reporteError) throw reporteError;
      
      // 2. Insertar personal asignado si se seleccionó la cuadrilla
      if (formData.personal_ids.length > 0 && insertedReporte) {
         const personalPayload = formData.personal_ids.map(pId => ({
            reporte_id: insertedReporte.id,
            personal_id: pId
         }));
         const { error: personalError } = await supabase.from('reporte_personal').insert(personalPayload);
         if (personalError) throw personalError;
      }
      
      toast.success('Reporte diario guardado en campo');
      setIsModalOpen(false);
      // Reset form on success
      setFormData({
         ...formData,
         cantidad_ejecutada: 0,
         hh_efectivas: 0,
         observaciones: '',
         personal_ids: []
      });
      
      // Recargar reportes para actualizar la tabla
      const { data } = await supabase
        .from('reportes_diarios')
        .select(`*, wbs!inner(codigo, nombre_actividad, unidad_medida), reporte_personal( personal(id, nombre_completo, rol_cargo) )`)
        .eq('proyecto_id', selectedProyectoId)
        .order('fecha', { ascending: false });
        
      if (data) setReportes(data);
      
    } catch (err: any) {
      console.error(err);
      toast.error(err.message || 'Error al guardar reporte');
    } finally {
      setSaving(false);
    }
  };

  const getActividadSeleccionada = () => {
    return actividades.find(a => a.id === formData.actividad_id);
  };
  const actividadSel = getActividadSeleccionada();

  const getAvanceAcumulado = (actividadId: string) => {
    return reportes
      .filter(r => r.actividad_id === actividadId)
      .reduce((acc, r) => acc + (parseFloat(r.cantidad_ejecutada) || 0), 0);
  };

  return (
    <div>
      <div className="page-header" style={{ marginBottom: 'var(--space-6)' }}>
        <div>
          <h1 className="page-title">Reportes Diarios de Campo</h1>
          <p className="page-description">Registro de avance físico, HH, cuadrillas y novedades</p>
        </div>
        
        <div style={{ display: 'flex', gap: 'var(--space-3)', alignItems: 'center' }}>
          <select 
            className="form-select" 
            value={selectedProyectoId} 
            onChange={(e) => setSelectedProyectoId(e.target.value)}
            style={{ width: 300 }}
          >
            <option value="" disabled>Seleccione un proyecto...</option>
            {proyectos.map(p => (
              <option key={p.id} value={p.id}>{p.nombre}</option>
            ))}
          </select>

          <button 
            className="btn btn-primary" 
            onClick={() => setIsModalOpen(true)}
            disabled={!selectedProyectoId || actividades.length === 0}
          >
            <Plus size={16} />
            Nuevo Reporte
          </button>
        </div>
      </div>

      <div className="card" style={{ padding: 0, overflow: 'hidden' }}>
        {loading ? (
          <div style={{ padding: 'var(--space-12)', textAlign: 'center' }}>
            <Loader2 className="lucide-spin text-muted" size={32} style={{ margin: '0 auto' }} />
          </div>
        ) : !selectedProyectoId ? (
          <div className="empty-state">
             <div className="empty-state-title">Selecciona un proyecto</div>
             <p>Debes elegir un proyecto para gestionar sus reportes de campo.</p>
          </div>
        ) : reportes.length === 0 ? (
          <div className="empty-state">
             <div className="empty-state-title">Sin reportes aún</div>
             <p>No se han registrado avances diarios para este proyecto. Pulsa en Nuevo Reporte para comenzar.</p>
          </div>
        ) : (
          <div className="table-responsive">
            <table className="table">
              <thead>
                <tr>
                  <th style={{ width: '100px' }}>Fecha</th>
                  <th>Actividad Ejecutada</th>
                  <th className="text-right">Avanzado</th>
                  <th className="text-right">HH Reales</th>
                  <th>Cuadrilla</th>
                  <th>Estado</th>
                </tr>
              </thead>
              <tbody>
                {reportes.map(r => (
                  <tr key={r.id}>
                    <td className="font-mono text-muted">{r.fecha}</td>
                    <td>
                      <div>
                        <div style={{ fontWeight: 500 }}>{r.wbs.nombre_actividad}</div>
                        <div className="text-muted" style={{ fontSize: '0.75rem', marginTop: 2 }}>{r.wbs.codigo}</div>
                      </div>
                    </td>
                    <td className="text-right font-mono" style={{ color: 'var(--primary-color)' }}>
                      <strong>{r.cantidad_ejecutada}</strong> <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>{r.wbs.unidad_medida}</span>
                    </td>
                    <td className="text-right font-mono">{r.hh_efectivas} h</td>
                    <td>
                      {r.reporte_personal && r.reporte_personal.length > 0 ? (
                         <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>
                           {r.reporte_personal.map((rp: any) => rp.personal && (
                             <span key={rp.personal.id} style={{ fontSize: '0.7rem', padding: '2px 6px' }} className="badge badge-gray" title={rp.personal.rol_cargo}>
                                {rp.personal.nombre_completo.split(' ')[0]}
                             </span>
                           ))}
                         </div>
                      ) : (
                         <span className="text-muted" style={{ fontSize: '0.75rem' }}>Sin asignar</span>
                      )}
                    </td>
                    <td>
                      <span className={`badge ${r.estado === 'en_curso' ? 'badge-primary' : 'badge-success'}`}>
                        {r.estado.replace('_', ' ')}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <Modal 
        isOpen={isModalOpen} 
        onClose={() => setIsModalOpen(false)}
        title="Crear Reporte de Campo (Diario)"
      >
        <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-5)' }}>
          
          <div className="form-group">
            <label className="form-label">Actividad de la WBS a reportar</label>
            <select 
              className="form-select" 
              value={formData.actividad_id}
              onChange={e => setFormData({...formData, actividad_id: e.target.value})}
              required
            >
              <option value="" disabled>Seleccione la actividad...</option>
              {actividades
                .filter(a => getAvanceAcumulado(a.id) < a.cantidad_total_meta)
                .map(a => (
                <option key={a.id} value={a.id}>[{a.codigo}] {a.nombre_actividad}</option>
              ))}
            </select>
            {actividadSel && (
              <div style={{ marginTop: 8, padding: 'var(--space-3)', background: 'rgba(56, 189, 248, 0.1)', borderRadius: 'var(--radius-md)', fontSize: '0.875rem' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 4 }}>
                  <span><strong>Meta Total:</strong> {actividadSel.cantidad_total_meta} {actividadSel.unidad_medida}</span>
                  <span><strong>HH Planificadas:</strong> {actividadSel.hh_presupuestadas}h</span>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', color: 'var(--text-color)' }}>
                  <span style={{ color: getAvanceAcumulado(actividadSel.id) >= actividadSel.cantidad_total_meta ? 'var(--color-danger)' : 'inherit' }}>
                    <strong className={getAvanceAcumulado(actividadSel.id) >= actividadSel.cantidad_total_meta ? '' : 'text-muted'}>
                      Ya Ejecutado:
                    </strong> {getAvanceAcumulado(actividadSel.id)} {actividadSel.unidad_medida}
                  </span>
                  <span style={{ color: (actividadSel.cantidad_total_meta - getAvanceAcumulado(actividadSel.id)) <= 0 ? 'var(--color-danger)' : 'var(--color-success)' }}>
                    <strong>Faltante por reportar:</strong> {Math.max(0, Math.round((actividadSel.cantidad_total_meta - getAvanceAcumulado(actividadSel.id)) * 100) / 100)} {actividadSel.unidad_medida}
                  </span>
                </div>
              </div>
            )}
          </div>

          <div className="form-grid">
            <div className="form-group">
              <label className="form-label">Fecha de Ejecución</label>
              <div style={{ position: 'relative' }}>
                <Calendar size={16} className="text-muted" style={{ position: 'absolute', left: 12, top: 12 }} />
                <input 
                  type="date" 
                  className="form-control" 
                  style={{ paddingLeft: 36 }}
                  value={formData.fecha}
                  onChange={e => setFormData({...formData, fecha: e.target.value})}
                  required
                />
              </div>
            </div>
            <div className="form-group">
              <label className="form-label">Estado de la Actividad</label>
              <select 
                className="form-select"
                value={formData.estado}
                onChange={e => setFormData({...formData, estado: e.target.value})}
              >
                <option value="en_curso">En Curso (Continúa mañana)</option>
                <option value="finalizada">Finalizada (Ya no requiere más trabajo)</option>
              </select>
            </div>
          </div>

          <div className="form-grid">
            <div className="form-group">
              <label className="form-label">Cantidad Ejecutada (Avance Real)</label>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                 <input 
                  type="number" 
                  step="0.01"
                  min="0"
                  className="form-control" 
                  value={formData.cantidad_ejecutada}
                  onChange={e => setFormData({...formData, cantidad_ejecutada: parseFloat(e.target.value) || 0})}
                  required
                />
                <span className="text-muted">{actividadSel?.unidad_medida || 'und'}</span>
              </div>
            </div>
            
            <div className="form-group">
              <label className="form-label">Horas Hombre Efectivas de Equipo</label>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <Clock size={16} className="text-muted" />
                <input 
                  type="number" 
                  step="0.01"
                  min="0"
                  className="form-control" 
                  value={formData.hh_efectivas}
                  onChange={e => setFormData({...formData, hh_efectivas: parseFloat(e.target.value) || 0})}
                  required
                />
              </div>
            </div>
          </div>
          
          <div className="form-group">
            <label className="form-label" style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <Users size={16} className="text-muted" /> Personal Asignado a la Tarea
            </label>
            {personal.length > 0 ? (
                <div style={{ 
                    display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(200px, 1fr))', 
                    gap: 'var(--space-2)', maxHeight: '180px', overflowY: 'auto',
                    padding: 'var(--space-2)', background: 'var(--bg-secondary)', borderRadius: 'var(--radius-md)'
                }}>
                   {personal.map(p => (
                       <label key={p.id} style={{ 
                           display: 'flex', alignItems: 'center', gap: 10, fontSize: '0.8125rem', 
                           background: 'var(--bg-input)', padding: 'var(--space-2) var(--space-3)', 
                           borderRadius: 'var(--radius-sm)', border: '1px solid var(--border-color)', 
                           cursor: 'pointer', transition: 'all 0.2s'
                       }} className="hover-primary">
                          <input 
                             type="checkbox" 
                             style={{ cursor: 'pointer' }}
                             checked={formData.personal_ids.includes(p.id)}
                             onChange={(e) => {
                                if (e.target.checked) setFormData({...formData, personal_ids: [...formData.personal_ids, p.id]});
                                else setFormData({...formData, personal_ids: formData.personal_ids.filter(id => id !== p.id)});
                             }}
                          />
                          <div>
                            <div style={{ fontWeight: 500, color: formData.personal_ids.includes(p.id) ? 'var(--color-primary-400)' : 'var(--text-primary)' }}>
                                {p.nombre_completo}
                            </div>
                            <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>{p.rol_cargo}</div>
                          </div>
                       </label>
                   ))}
                </div>
            ) : (
                <div className="text-muted" style={{ fontSize: '0.8125rem', padding: 'var(--space-3)', background: 'var(--bg-secondary)', borderRadius: 'var(--radius-md)' }}>
                    No hay personal activo registrado en este proyecto para ser asignado.
                </div>
            )}
          </div>

          <div className="form-group">
            <label className="form-label">Observaciones de Campo / Novedades Mínimas</label>
            <textarea 
               className="form-control" 
               rows={2} 
               placeholder="Describe la jornada térmica, la herramienta empleada o por qué se ausentaron..."
               value={formData.observaciones}
               onChange={e => setFormData({...formData, observaciones: e.target.value})}
            />
          </div>

          <div className="modal-actions">
            <button type="button" className="btn btn-outline" onClick={() => setIsModalOpen(false)} disabled={saving}>
              Cancelar
            </button>
            <button type="submit" className="btn btn-primary" disabled={saving}>
              {saving ? <Loader2 size={16} className="lucide-spin" /> : <FileText size={16} />}
              {saving ? 'Guardando...' : 'Guardar Reporte'}
            </button>
          </div>
        </form>
      </Modal>

    </div>
  );
}
