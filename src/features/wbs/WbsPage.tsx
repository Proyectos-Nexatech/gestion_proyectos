import { useState, useEffect, useRef } from 'react';
import { supabase } from '../../lib/supabase';
import { Layers, Upload, Download, Loader2, FolderTree, Trash2, Edit2 } from 'lucide-react';
import type { Proyecto, WBS } from '../../types';
import toast from 'react-hot-toast';
import Papa from 'papaparse';
import Modal from '../../components/ui/Modal';

export default function WbsPage() {
  const [proyectos, setProyectos] = useState<Proyecto[]>([]);
  const [selectedProyectoId, setSelectedProyectoId] = useState<string>('');
  const [wbsItems, setWbsItems] = useState<WBS[]>([]);
  const [loading, setLoading] = useState(true);
  const [importing, setImporting] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Estados de edición
  const [editingWbs, setEditingWbs] = useState<WBS | null>(null);

  // Cargar proyectos para el selector
  useEffect(() => {
    const fetchProyectos = async () => {
      const { data } = await supabase.from('proyectos').select('*').order('created_at', { ascending: false });
      if (data) {
        setProyectos(data);
        if (data.length > 0) setSelectedProyectoId(data[0].id);
      }
    };
    fetchProyectos();
  }, []);

  // Cargar WBS cuando cambia el proyecto
  useEffect(() => {
    if (!selectedProyectoId) return;
    
    const fetchWbs = async () => {
      setLoading(true);
        const { data, error } = await supabase
          .from('wbs')
          .select('*')
          .eq('proyecto_id', selectedProyectoId)
          .order('esquema', { ascending: true , nullsFirst: false });

        if (error) {
        toast.error('Error al cargar actividades');
      } else {
        setWbsItems(data || []);
      }
      setLoading(false);
    };

    fetchWbs();
  }, [selectedProyectoId]);

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !selectedProyectoId) return;

    setImporting(true);

    // Función auxiliar para parsear fechas de P6 (ej: 01-Apr-26 07:00 AM) o estándar
    const parseDate = (dStr: string) => {
      if (!dStr) return null;
      // Intenta atrapar el formato DD-MMM-YY
      const match = dStr.match(/(\d{1,2})-([A-Za-z]{3})-(\d{2,4})/);
      if (match) {
        const day = match[1].padStart(2, '0');
        const monthStr = match[2].toLowerCase();
        let year = match[3];
        if (year.length === 2) year = `20${year}`;
        
        const months: Record<string, string> = {
          jan: '01', feb: '02', mar: '03', apr: '04', may: '05', jun: '06',
          jul: '07', aug: '08', sep: '09', oct: '10', nov: '11', dec: '12',
          ene: '01', abr: '04', ago: '08', dic: '12' // Español
        };
        const month = months[monthStr] || '01';
        return `${year}-${month}-${day}`;
      }
      
      // Si ya viene YYYY-MM-DD
      if (dStr.match(/^\d{4}-\d{2}-\d{2}/)) return dStr.substring(0, 10);
      
      return dStr;
    };

    // Función auxiliar para limpiar números con comas (Latam)
    const parseNumber = (numStr: string) => {
      if (!numStr) return 0;
      // Remueve espacios, cambia coma por punto
      return parseFloat(String(numStr).trim().replace(',', '.')) || 0;
    };

    Papa.parse(file, {
      header: true,
      skipEmptyLines: true,
      complete: async (results) => {
        try {
          // Mapear los datos del CSV a la estructura de la tabla
          // Soporta nombres en Inglés (P6) y Español
          const payload = results.data
            .filter((row: any) => {
               // Ignorar filas basura/vacías que P6 o Excel pueden dejar al final
               const code = row['Activity ID'] || row['Codigo'] || row['codigo'];
               const name = row['Activity Name'] || row['Actividad'] || row['nombre_actividad'];
               return code || name; 
            })
            .map((row: any) => {
            let start = parseDate(row['Start'] || row['Inicio'] || row['fecha_inicio']);
            let finish = parseDate(row['Finish'] || row['Fin'] || row['fecha_fin']);
            
            // Hitos (Milestones) en P6 pueden tener fechas de fin o inicio vacías
            if (start && !finish) finish = start;
            if (finish && !start) start = finish;

            // Fallback final en caso de que ambas vengan vacías por error
            if (!start && !finish) {
              const today = new Date().toISOString().split('T')[0];
              start = today;
              finish = today;
            }

            return {
              proyecto_id: selectedProyectoId,
              codigo: row['Activity ID'] || row['Codigo'] || row['codigo'] || 'S/C',
              nombre_actividad: row['Activity Name'] || row['Actividad'] || row['nombre_actividad'] || 'Sin Nombre',
              esquema: String(row['ESQUEMA'] || row['Esquema'] || row['esquema'] || ''),
              nivel: parseInt(row['Nivel'] || row['nivel'] || '1'),
              especialidad: row['Especialidad'] || row['especialidad'] || 'General',
              
              // Parsear las horas permitiendo comas latinas
              hh_presupuestadas: parseNumber(row['Budgeted Labor Units'] || row['HH'] || '0'),
              
              cantidad_total_meta: parseNumber(row['Meta'] || row['cantidad_total_meta'] || '1'),
              unidad_medida: row['Unidad'] || row['unidad_medida'] || 'und',
              
              // Fechas ya procesadas
              fecha_inicio: start,
              fecha_fin: finish,
            };
          });

          const { error } = await supabase.from('wbs').insert(payload);
          
          if (error) throw error;
          
          toast.success(`${payload.length} actividades importadas exitosamente`);
          
          // Recargar lista
          const { data } = await supabase.from('wbs').select('*').eq('proyecto_id', selectedProyectoId).order('esquema', { ascending: true, nullsFirst: false });
          if (data) setWbsItems(data);
          
        } catch (error: any) {
          toast.error(error.message || 'Error al importar CSV');
        } finally {
          setImporting(false);
          if (fileInputRef.current) fileInputRef.current.value = '';
        }
      },
      error: () => {
        toast.error('Error al procesar el archivo CSV');
        setImporting(false);
      }
    });
  };

  const downloadTemplate = () => {
    // Delimitador punto y coma (;) indispensable para Excel en Latinoamérica
    const headers = "Activity ID;Activity Name;ESQUEMA;Original Duration;Budgeted Labor Units;Start;Finish;Calendar;Nivel;Meta;Unidad;Especialidad\n";
    const example = "CABOT 07-3;CAMBIO CANGILONES Y ENDPLATE CT2;1;124.00h;546,92;01-Apr-26 07:00 AM;16-Apr-26 05:00 PM;Calendario Cabot;1;1;und;General\n";
    
    // Add BOM for UTF-8 Excel compatibility
    const bom = new Uint8Array([0xEF, 0xBB, 0xBF]);
    const blob = new Blob([bom, headers + example], { type: 'text/csv;charset=utf-8;' });
    
    const link = document.createElement("a");
    link.href = URL.createObjectURL(blob);
    link.download = "Plantilla_WBS.csv";
    link.click();
  };

  // Funciones de Edición y Eliminación
  const handleDeleteRow = async (id: string, nombre: string) => {
    if (!window.confirm(`¿Estás seguro de eliminar de forma permanente la actividad: "${nombre}"?`)) return;
    
    const { error } = await supabase.from('wbs').delete().eq('id', id);
    if (error) {
      toast.error('Error al eliminar la actividad');
    } else {
      toast.success('Actividad eliminada');
      setWbsItems(prev => prev.filter(w => w.id !== id));
    }
  };

  const handleGlobalDelete = async () => {
    if (!selectedProyectoId || wbsItems.length === 0) return;
    if (!window.confirm('¡ATENCIÓN PELIGRO!\n\nEsto eliminará de forma irreversible TODAS las actividades y horas planificadas de este proyecto.\n¿Estás completamente seguro de continuar?')) return;
    
    setLoading(true);
    const { error } = await supabase.from('wbs').delete().eq('proyecto_id', selectedProyectoId);
    if (error) {
      toast.error('Error inesperado al vaciar el proyecto');
      setLoading(false);
    } else {
      toast.success('Todas las actividades se han eliminado correctamente');
      setWbsItems([]);
      setLoading(false);
    }
  };

  const handleGeneratePDT = async () => {
    if (!selectedProyectoId || wbsItems.length === 0) return;
    if (!window.confirm('¿Generar Línea Base de Trabajo?\n\nEsto reculará y distribuirá los porcentajes planeados diarios para todas las actividades del proyecto (excluyendo fines de semana).')) return;
    
    setLoading(true);
    let successCount = 0;
    
    for (const item of wbsItems) {
      // Llamar al motor SQL RPC
      const { error } = await supabase.rpc('generar_workplan', { p_actividad_id: item.id });
      if (!error) {
        successCount++;
      } else {
        console.error(`Error generando PDT para ${item.codigo}:`, error);
      }
    }
    
    setLoading(false);
    if (successCount === wbsItems.length) {
      toast.success('PDT Diario generado al 100%');
    } else {
      toast.error(`Generado con errores. ${successCount}/${wbsItems.length} completos.`);
    }
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingWbs) return;
    
    // Convert inputs correctly
    const updateData = {
      codigo: editingWbs.codigo,
      esquema: editingWbs.esquema,
      nombre_actividad: editingWbs.nombre_actividad,
      hh_presupuestadas: Number(editingWbs.hh_presupuestadas),
      cantidad_total_meta: Number(editingWbs.cantidad_total_meta),
      fecha_inicio: editingWbs.fecha_inicio,
      fecha_fin: editingWbs.fecha_fin
    };

    const { error } = await supabase.from('wbs').update(updateData).eq('id', editingWbs.id);
    
    if (error) {
      toast.error('Error al guardar los cambios');
    } else {
      toast.success('Actividad actualizada exitosamente');
      setWbsItems(prev => prev.map(w => w.id === editingWbs.id ? { ...w, ...updateData } : w));
      setEditingWbs(null);
    }
  };

  return (
    <div>
      <div className="page-header" style={{ marginBottom: 'var(--space-6)' }}>
        <div>
          <h1 className="page-title">WBS / PDT</h1>
          <p className="page-description">Estructura de Desglose del Trabajo y Plan de Tareas</p>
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
          
          <input 
            type="file" 
            accept=".csv" 
            style={{ display: 'none' }} 
            ref={fileInputRef}
            onChange={handleFileUpload}
          />
          
          <button 
            className="btn btn-outline" 
            onClick={downloadTemplate}
            title="Descargar plantilla CSV"
          >
            <Download size={16} />
          </button>
          
          <button 
            className="btn btn-outline hover-primary" 
            onClick={handleGeneratePDT}
            disabled={loading || wbsItems.length === 0}
            title="Generar distribución lineal de Horas (Línea Base)"
          >
            <Layers size={16} /> Generar PDT
          </button>

          <button 
            className="btn btn-primary" 
            onClick={() => fileInputRef.current?.click()}
            disabled={importing || !selectedProyectoId}
          >
            {importing ? <Loader2 size={16} className="lucide-spin" /> : <Upload size={16} />}
            {importing ? 'Importar CSV' : 'Importar CSV'}
          </button>

          {wbsItems.length > 0 && (
            <button 
              className="btn btn-outline hover-danger" 
              onClick={handleGlobalDelete}
              title="Borrar todas las actividades"
              style={{ color: 'var(--danger-color)', borderColor: 'var(--danger-color)' }}
            >
              <Trash2 size={16} />
            </button>
          )}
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
             <p>Debes elegir un proyecto en la parte superior para ver su WBS.</p>
          </div>
        ) : wbsItems.length === 0 ? (
          <div className="empty-state">
             <div className="empty-state-title">Sin actividades planificadas</div>
             <p>Importa tu plan de trabajo usando una plantilla CSV para comenzar a cargar horas y fechas.</p>
          </div>
        ) : (
          <div className="table-responsive">
            <table className="table">
              <thead>
                <tr>
                  <th style={{ width: '120px' }}>Código</th>
                  <th style={{ width: '80px' }}>Esq.</th>
                  <th>Actividad</th>
                  <th>Esp.</th>
                  <th className="text-right">HH</th>
                  <th className="text-right">Meta</th>
                  <th>Fechas</th>
                  <th className="text-right">Acciones</th>
                </tr>
              </thead>
              <tbody>
                {wbsItems.map(item => (
                  <tr key={item.id}>
                    <td>
                      <code className="code-tag">
                        {item.codigo}
                      </code>
                    </td>
                    <td className="font-mono text-muted">{item.esquema}</td>
                    <td>
                      <div style={{ 
                        paddingLeft: `${(item.nivel - 1) * 20}px`,
                        display: 'flex',
                        alignItems: 'center',
                        gap: '8px',
                        fontWeight: item.nivel === 1 ? 600 : 400
                      }}>
                        {item.nivel === 1 && <FolderTree size={14} style={{ color: 'var(--primary-color)' }} />}
                        {item.nombre_actividad}
                      </div>
                    </td>
                    <td><span className="text-muted">{item.especialidad}</span></td>
                    <td className="text-right font-mono">{item.hh_presupuestadas}</td>
                    <td className="text-right font-mono">{item.cantidad_total_meta} <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>{item.unidad_medida}</span></td>
                    <td style={{ fontSize: '0.8125rem' }}>
                      {item.fecha_inicio} al {item.fecha_fin}
                    </td>
                    <td className="text-right">
                      <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px' }}>
                        <button 
                          className="btn-icon" 
                          title="Editar" 
                          onClick={() => setEditingWbs(item)}
                        >
                          <Edit2 size={16} className="text-muted" />
                        </button>
                        <button 
                          className="btn-icon" 
                          title="Eliminar" 
                          style={{ color: 'var(--danger-color)' }}
                          onClick={() => handleDeleteRow(item.id, item.nombre_actividad)}
                        >
                          <Trash2 size={16} />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <Modal 
         isOpen={!!editingWbs} 
         onClose={() => setEditingWbs(null)} 
         title="Editar Actividad WBS"
      >
        {editingWbs && (
          <form onSubmit={handleSaveEdit} style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-4)' }}>
            <div className="form-grid">
              <div className="form-group">
                <label className="form-label">Código (ID)</label>
                <input 
                  type="text" 
                  className="form-control" 
                  value={editingWbs.codigo} 
                  onChange={(e) => setEditingWbs({...editingWbs, codigo: e.target.value})} 
                  required 
                />
              </div>
              <div className="form-group">
                <label className="form-label">ESQUEMA</label>
                <input 
                  type="text" 
                  className="form-control" 
                  value={editingWbs.esquema || ''} 
                  onChange={(e) => setEditingWbs({...editingWbs, esquema: e.target.value})} 
                />
              </div>
            </div>

            <div className="form-group">
              <label className="form-label">Nombre de la Actividad</label>
              <input 
                type="text" 
                className="form-control" 
                value={editingWbs.nombre_actividad} 
                onChange={(e) => setEditingWbs({...editingWbs, nombre_actividad: e.target.value})} 
                required 
              />
            </div>

            <div className="form-grid">
              <div className="form-group">
                <label className="form-label">HH Presupuestadas</label>
                <input 
                  type="number" 
                  step="0.01"
                  className="form-control" 
                  value={editingWbs.hh_presupuestadas} 
                  onChange={(e) => setEditingWbs({...editingWbs, hh_presupuestadas: parseFloat(e.target.value) || 0})} 
                  required 
                />
              </div>
              <div className="form-group">
                <label className="form-label">Meta Total ({editingWbs.unidad_medida})</label>
                <input 
                  type="number" 
                  step="0.01"
                  className="form-control" 
                  value={editingWbs.cantidad_total_meta} 
                  onChange={(e) => setEditingWbs({...editingWbs, cantidad_total_meta: parseFloat(e.target.value) || 0})} 
                  required 
                />
              </div>
            </div>

            <div className="form-grid">
              <div className="form-group">
                <label className="form-label">Fecha Inicio</label>
                <input 
                  type="date" 
                  className="form-control" 
                  value={editingWbs.fecha_inicio} 
                  onChange={(e) => setEditingWbs({...editingWbs, fecha_inicio: e.target.value})} 
                  required 
                />
              </div>
              <div className="form-group">
                <label className="form-label">Fecha Fin</label>
                <input 
                  type="date" 
                  className="form-control" 
                  value={editingWbs.fecha_fin} 
                  onChange={(e) => setEditingWbs({...editingWbs, fecha_fin: e.target.value})} 
                  required 
                />
              </div>
            </div>

            <div className="modal-actions">
              <button type="button" className="btn btn-outline" onClick={() => setEditingWbs(null)}>
                Cancelar
              </button>
              <button type="submit" className="btn btn-primary">
                Guardar Cambios
              </button>
            </div>
          </form>
        )}
      </Modal>

    </div>
  );
}
