import { useState, useEffect, useRef } from 'react';
import { supabase } from '../../lib/supabase';
import { Plus, Loader2, Trash2, Upload, Download, FileSpreadsheet } from 'lucide-react';
import type { Proyecto } from '../../types';
import toast from 'react-hot-toast';
import Modal from '../../components/ui/Modal';
import Papa from 'papaparse';

export default function PersonalPage() {
  const [personal, setPersonal] = useState<any[]>([]);
  const [proyectos, setProyectos] = useState<Proyecto[]>([]);
  const [loading, setLoading] = useState(true);

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isCsvModalOpen, setIsCsvModalOpen] = useState(false);
  
  const [saving, setSaving] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [formData, setFormData] = useState({
    nombre_completo: '',
    rol_cargo: '',
    proyecto_id: '',
    activo: true
  });

  const fetchData = async () => {
    setLoading(true);
    // Fetch Data
    const { data: projs } = await supabase.from('proyectos').select('*').order('created_at', { ascending: false });
    if (projs) setProyectos(projs);

    const { data: pers } = await supabase.from('personal').select('*, proyectos(nombre)').order('created_at', { ascending: false });
    if (pers) setPersonal(pers);

    setLoading(false);
  };

  useEffect(() => {
    fetchData();
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const payload = {
         nombre_completo: formData.nombre_completo,
         rol_cargo: formData.rol_cargo,
         activo: formData.activo,
         proyecto_id: formData.proyecto_id || null
      };

      const { error } = await supabase.from('personal').insert([payload]);

      if (error) throw error;
      toast.success('Personal registrado correctamente');
      setIsModalOpen(false);
      setFormData({ nombre_completo: '', rol_cargo: '', proyecto_id: '', activo: true });
      fetchData();
    } catch (err: any) {
      toast.error(err.message || 'Error al guardar');
    } finally {
      setSaving(false);
    }
  };

  const toggleStatus = async (id: string, currentStatus: boolean) => {
     try {
         const { error } = await supabase.from('personal').update({ activo: !currentStatus }).eq('id', id);
         if (error) throw error;
         toast.success(currentStatus ? 'Personal desactivado' : 'Personal activado');
         fetchData();
     } catch (err: any) {
         toast.error(err.message || 'Error al cambiar estado');
     }
  };

  const handleDelete = async (id: string) => {
     if (!confirm('¿Seguro que deseas eliminar este registro permanentemente?')) return;
     try {
         const { error } = await supabase.from('personal').delete().eq('id', id);
         if (error) throw error;
         toast.success('Personal eliminado');
         fetchData();
     } catch (err: any) {
         toast.error(err.message || 'Error al eliminar');
     }
  };

  // CSV Funciones
  const handleDownloadTemplate = () => {
    if (!confirm('¿Deseas descargar la plantilla CSV para registro de personal?')) return;
    
    const csvContent = "nombre_completo,rol_cargo\nJuan Perez,Oficial Civil\nAna Gomez,Residente de Obra";
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.setAttribute('download', 'plantilla_personal.csv');
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    toast.success('Plantilla descargada correctamente');
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!confirm(`¿Estás seguro de que deseas cargar y escanear el archivo "${file.name}"?`)) {
      if (fileInputRef.current) fileInputRef.current.value = '';
      return;
    }

    setSaving(true);
    Papa.parse(file, {
      header: true,
      skipEmptyLines: true,
      complete: async (results) => {
        try {
          const rows = results.data as any[];
          if (rows.length === 0) throw new Error("El archivo está vacío");
          
          let inserts = [];
          for (let row of rows) {
            if (!row.nombre_completo || !row.rol_cargo) continue;
            
            inserts.push({
              nombre_completo: row.nombre_completo.trim(),
              rol_cargo: row.rol_cargo.trim(),
              activo: true,
              proyecto_id: null
            });
          }

          if (inserts.length === 0) throw new Error("No se encontraron registros válidos (revisa las columnas nombre_completo, rol_cargo)");
          
          if (!confirm(`Se encontraron ${inserts.length} registros válidos listos para importar. ¿Deseas subirlos a la base de datos ahora?`)) {
             setSaving(false);
             if (fileInputRef.current) fileInputRef.current.value = '';
             return;
          }

          const { error } = await supabase.from('personal').insert(inserts);
          if (error) throw error;

          toast.success(`${inserts.length} trabajadores importados de forma exitosa`);
          setIsCsvModalOpen(false);
          fetchData();
        } catch (err: any) {
          toast.error(err.message || 'Error validando o subiendo el archivo CSV');
        } finally {
          setSaving(false);
          if (fileInputRef.current) fileInputRef.current.value = '';
        }
      },
      error: (error) => {
        toast.error(`Error procesando CSV: ${error.message}`);
        setSaving(false);
        if (fileInputRef.current) fileInputRef.current.value = '';
      }
    });
  };

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">Gestión de Personal</h1>
          <p className="page-description">Administra el personal de obra y su asignación a proyectos</p>
        </div>
        <div style={{ display: 'flex', gap: 'var(--space-3)' }}>
            <button className="btn btn-secondary" onClick={() => setIsCsvModalOpen(true)}>
              <FileSpreadsheet size={16} />
              Importación CSV
            </button>
            <button className="btn btn-primary" onClick={() => setIsModalOpen(true)}>
              <Plus size={16} />
              Nuevo Personal
            </button>
        </div>
      </div>

      <div className="card" style={{ padding: 0, overflow: 'hidden' }}>
        {loading ? (
          <div style={{ padding: 'var(--space-12)', textAlign: 'center' }}>
            <Loader2 className="lucide-spin text-muted" size={32} style={{ margin: '0 auto' }} />
          </div>
        ) : personal.length === 0 ? (
          <div className="empty-state">
             <div className="empty-state-title">No hay personal registrado</div>
             <p>Añade trabajadores para poder asignarlos a los reportes de campo.</p>
          </div>
        ) : (
          <div className="table-responsive">
            <table className="table">
              <thead>
                <tr>
                  <th>Nombre Completo</th>
                  <th>Cargo / Rol</th>
                  <th>Proyecto Asignado</th>
                  <th>Estado</th>
                  <th className="text-right">Acciones</th>
                </tr>
              </thead>
              <tbody>
                {personal.map(p => (
                  <tr key={p.id} style={{ opacity: p.activo ? 1 : 0.6 }}>
                    <td style={{ fontWeight: 500 }}>{p.nombre_completo}</td>
                    <td className="text-muted">{p.rol_cargo}</td>
                    <td>
                      {p.proyectos ? (
                        <span className="badge badge-primary">{p.proyectos.nombre}</span>
                      ) : (
                        <span className="text-muted" style={{ fontSize: '0.8125rem' }}>General / Sin asignar</span>
                      )}
                    </td>
                    <td>
                      <span 
                         className={`badge ${p.activo ? 'badge-success' : 'badge-gray'}`}
                         style={{ cursor: 'pointer' }}
                         onClick={() => toggleStatus(p.id, p.activo)}
                      >
                         {p.activo ? 'Activo' : 'Inactivo'}
                      </span>
                    </td>
                    <td className="text-right">
                       <button className="btn btn-ghost btn-icon btn-danger" onClick={() => handleDelete(p.id)} title="Eliminar">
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

      <Modal isOpen={isModalOpen} onClose={() => setIsModalOpen(false)} title="Registrar Personal">
        <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-5)' }}>
          <div className="form-group">
             <label className="form-label required">Nombre Completo</label>
             <input type="text" className="form-control" value={formData.nombre_completo} onChange={e => setFormData({...formData, nombre_completo: e.target.value})} required placeholder="Ej. Juan Pérez" />
          </div>
          <div className="form-group">
             <label className="form-label required">Cargo / Rol</label>
             <input type="text" className="form-control" value={formData.rol_cargo} onChange={e => setFormData({...formData, rol_cargo: e.target.value})} required placeholder="Ej. Oficial de Obra, Soldador..." />
          </div>
          <div className="form-group">
             <label className="form-label">Proyecto Asignado (Opcional)</label>
             <select className="form-select" value={formData.proyecto_id} onChange={e => setFormData({...formData, proyecto_id: e.target.value})}>
                <option value="">General / Flotante (Todos los proyectos)</option>
                {proyectos.map(proj => (
                   <option key={proj.id} value={proj.id}>{proj.nombre}</option>
                ))}
             </select>
          </div>
          <div className="form-group">
             <label className="form-label" style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <input type="checkbox" checked={formData.activo} onChange={e => setFormData({...formData, activo: e.target.checked})} />
                Personal Activo
             </label>
          </div>
          <div className="modal-actions">
            <button type="button" className="btn btn-outline" onClick={() => setIsModalOpen(false)} disabled={saving}>Cancelar</button>
            <button type="submit" className="btn btn-primary" disabled={saving}>
              {saving ? <Loader2 size={16} className="lucide-spin" /> : 'Guardar'}
            </button>
          </div>
        </form>
      </Modal>

      <Modal isOpen={isCsvModalOpen} onClose={() => setIsCsvModalOpen(false)} title="Importador de Personal (CSV)">
         <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-6)', padding: 'var(--space-2) 0' }}>
            <div className="card" style={{ background: 'var(--bg-secondary)', borderStyle: 'dashed' }}>
                <h3 style={{ fontSize: '1rem', marginBottom: 'var(--space-3)' }}>1. Descarga la Plantilla</h3>
                <p className="text-muted" style={{ fontSize: '0.875rem', marginBottom: 'var(--space-4)' }}>
                   Necesitas utilizar una plantilla específica con columnas predefinidas (<code>nombre_completo</code>, <code>rol_cargo</code>) para que el sistema reconozca los datos de manera masiva.
                </p>
                <button className="btn btn-secondary" onClick={handleDownloadTemplate}>
                   <Download size={16} /> 
                   Descargar Plantilla CSV
                </button>
            </div>

            <div className="card" style={{ background: 'var(--bg-secondary)', borderStyle: 'dashed' }}>
                <h3 style={{ fontSize: '1rem', marginBottom: 'var(--space-3)' }}>2. Sube el Archivo Completo</h3>
                <p className="text-muted" style={{ fontSize: '0.875rem', marginBottom: 'var(--space-4)' }}>
                   Selecciona tu archivo CSV diligenciado. El sistema validará la información y te pedirá confirmación antes de guardar todo en la nube.
                </p>
                <input 
                   type="file" 
                   accept=".csv"
                   ref={fileInputRef}
                   onChange={handleFileUpload}
                   style={{ display: 'none' }}
                   id="csvUploadInput"
                />
                <button className="btn btn-primary" onClick={() => fileInputRef.current?.click()} disabled={saving}>
                   {saving ? <Loader2 size={16} className="lucide-spin" /> : <Upload size={16} />}
                   {saving ? 'Procesando archivo...' : 'Seleccionar archivo CSV'}
                </button>
            </div>
         </div>
      </Modal>

    </div>
  );
}
