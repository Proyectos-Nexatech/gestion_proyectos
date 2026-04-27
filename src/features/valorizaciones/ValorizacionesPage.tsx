import { useState, useEffect } from 'react';
import { supabase } from '../../lib/supabase';
import { FileImage, ExternalLink, Plus, Loader2, Camera, Download } from 'lucide-react';
import type { Proyecto } from '../../types';
import toast from 'react-hot-toast';
import Modal from '../../components/ui/Modal';

export default function ValorizacionesPage() {
  const [proyectos, setProyectos] = useState<Proyecto[]>([]);
  const [selectedProyectoId, setSelectedProyectoId] = useState<string>('');
  
  const [reportes, setReportes] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  
  // Evidencias modal
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [selectedReporteId, setSelectedReporteId] = useState<string>('');
  const [saving, setSaving] = useState(false);
  
  const [formData, setFormData] = useState({
    url_drive: '',
    nombre_archivo: '',
    descripcion: ''
  });

  // Load Projects
  useEffect(() => {
    const fetchProyectos = async () => {
      const { data } = await supabase.from('proyectos').select('*').order('created_at', { ascending: false });
      if (data && data.length > 0) {
        setProyectos(data);
        setSelectedProyectoId(data[0].id);
      }
    };
    fetchProyectos();
  }, []);

  // Load Reports and Evidences
  const fetchReportes = async (proyectoId: string) => {
    setLoading(true);
    const { data } = await supabase
      .from('reportes_diarios')
      .select(`
        *,
        wbs!inner(codigo, nombre_actividad, unidad_medida),
        evidencias_fotograficas(*)
      `)
      .eq('proyecto_id', proyectoId)
      .order('fecha', { ascending: false });
    
    if (data) setReportes(data);
    setLoading(false);
  };

  useEffect(() => {
    if (selectedProyectoId) {
      fetchReportes(selectedProyectoId);
    }
  }, [selectedProyectoId]);

  const handleSubmitEvidencia = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedReporteId) return;

    setSaving(true);
    try {
      const { error } = await supabase.from('evidencias_fotograficas').insert([{
        reporte_id: selectedReporteId,
        url_drive: formData.url_drive,
        nombre_archivo: formData.nombre_archivo,
        descripcion: formData.descripcion
      }]);

      if (error) throw error;
      toast.success('Evidencia guardada correctamente');
      
      setIsModalOpen(false);
      setFormData({ url_drive: '', nombre_archivo: '', descripcion: '' });
      fetchReportes(selectedProyectoId); // Refresh
    } catch (err: any) {
      toast.error(err.message || 'Error al guardar evidencia');
    } finally {
      setSaving(false);
    }
  };

  const handleOpenModal = (reporteId: string) => {
    setSelectedReporteId(reporteId);
    setIsModalOpen(true);
  };

  const handleGenerarValorizacion = () => {
    // Generate an alert for now, representing a printed report
    toast.success('Generando reporte en PDF de Valorización (Simulado)...');
    setTimeout(() => {
      window.print();
    }, 1000);
  };

  return (
    <div>
      <div className="page-header" style={{ marginBottom: 'var(--space-6)' }}>
        <div>
          <h1 className="page-title">Valorizaciones y Evidencias (Dosier)</h1>
          <p className="page-description">Anexa reportes fotográficos de campo a tus registros diarios y exporta actas.</p>
        </div>
        
        <div style={{ display: 'flex', gap: 'var(--space-3)', alignItems: 'center' }}>
          <select 
            className="form-select" 
            value={selectedProyectoId} 
            onChange={(e) => setSelectedProyectoId(e.target.value)}
            style={{ width: 250 }}
          >
            <option value="" disabled>Seleccione un proyecto...</option>
            {proyectos.map(p => (
              <option key={p.id} value={p.id}>{p.nombre}</option>
            ))}
          </select>

          <button className="btn btn-secondary" onClick={handleGenerarValorizacion} disabled={reportes.length === 0}>
            <Download size={16} />
            Dossier Calidad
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
          </div>
        ) : reportes.length === 0 ? (
          <div className="empty-state">
             <Camera size={48} className="text-muted" style={{ margin: '0 auto var(--space-4)', opacity: 0.5 }} />
             <div className="empty-state-title">Sin reportes registrados</div>
             <p>Debes generar reportes diarios de avance para poder vincularles evidencias fotográficas.</p>
          </div>
        ) : (
          <div className="table-responsive">
            <table className="table">
              <thead>
                <tr>
                  <th style={{ width: '110px' }}>Fecha</th>
                  <th>Actividad WBS</th>
                  <th>Cant. Ejecutada</th>
                  <th>Registro Fotográfico (Fotos)</th>
                  <th className="text-right">Acciones</th>
                </tr>
              </thead>
              <tbody>
                {reportes.map((r: any) => (
                  <tr key={r.id}>
                    <td className="font-mono text-muted">{r.fecha}</td>
                    <td>
                      <div style={{ fontWeight: 500 }}>{r.wbs.nombre_actividad}</div>
                      <div className="text-muted" style={{ fontSize: '0.75rem', marginTop: 2 }}>{r.wbs.codigo}</div>
                    </td>
                    <td className="font-mono">
                      {r.cantidad_ejecutada} {r.wbs.unidad_medida}
                    </td>
                    <td>
                      {r.evidencias_fotograficas?.length > 0 ? (
                        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--space-2)' }}>
                          {r.evidencias_fotograficas.map((ev: any) => (
                            <a 
                              key={ev.id} 
                              href={ev.url_drive} 
                              target="_blank" 
                              rel="noopener noreferrer"
                              className="badge badge-success hover-primary"
                              style={{ display: 'inline-flex', alignItems: 'center', gap: 4, textDecoration: 'none' }}
                              title={ev.descripcion}
                            >
                              <FileImage size={12} />
                              {ev.nombre_archivo}
                              <ExternalLink size={10} style={{ opacity: 0.5 }} />
                            </a>
                          ))}
                        </div>
                      ) : (
                        <span className="text-muted" style={{ fontSize: '0.75rem', fontStyle: 'italic' }}>
                          Sin evidencia fotográfica
                        </span>
                      )}
                    </td>
                    <td className="text-right">
                      <button 
                         className="btn btn-ghost btn-sm" 
                         style={{ color: 'var(--color-primary-500)' }}
                         onClick={() => handleOpenModal(r.id)}
                      >
                         <Plus size={14} style={{ marginRight: 4 }} />
                         Anexar Foto
                      </button>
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
        title="Anexar Registro Fotográfico"
      >
        <form onSubmit={handleSubmitEvidencia} style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-4)' }}>
          <div className="form-group">
            <label className="form-label required">Nombre / Referencia de la Foto</label>
            <input 
              type="text" 
              className="form-control" 
              value={formData.nombre_archivo}
              onChange={e => setFormData({...formData, nombre_archivo: e.target.value})}
              required
              placeholder="Ej. Zapata Z-21 fundida"
            />
          </div>

          <div className="form-group">
            <label className="form-label required">Enlace (URL de Google Drive / Nube)</label>
            <input 
              type="url" 
              className="form-control" 
              value={formData.url_drive}
              onChange={e => setFormData({...formData, url_drive: e.target.value})}
              required
              placeholder="https://drive.google.com/..."
            />
            <span className="form-hint">Asegúrate que el enlace tenga permisos de lectura "Cualquiera con el enlace"</span>
          </div>

          <div className="form-group">
            <label className="form-label">Descripción Técnica (Opcional)</label>
            <textarea 
              className="form-control" 
              rows={2}
              value={formData.descripcion}
              onChange={e => setFormData({...formData, descripcion: e.target.value})}
              placeholder="Detalles sobre ensayos de materiales visualizados, acabados, etc."
            />
          </div>

          <div className="modal-actions" style={{ marginTop: 'var(--space-2)' }}>
            <button type="button" className="btn btn-outline" onClick={() => setIsModalOpen(false)} disabled={saving}>
              Cancelar
            </button>
            <button type="submit" className="btn btn-primary" disabled={saving}>
              {saving ? <Loader2 size={16} className="lucide-spin" /> : <Camera size={16} />}
              {saving ? 'Guardando...' : 'Anexar Foto'}
            </button>
          </div>
        </form>
      </Modal>

    </div>
  );
}
