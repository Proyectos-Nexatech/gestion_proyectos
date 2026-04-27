import { useState, useRef, useEffect } from 'react';
import { supabase } from '../../lib/supabase';
import { FileSpreadsheet, Upload, AlertTriangle, Loader2, CheckCircle, ArrowRight } from 'lucide-react';
import toast from 'react-hot-toast';
import type { Proyecto } from '../../types';

type ImportType = 'wbs' | 'personal';

export default function ImportadorPage() {
  const [proyectos, setProyectos] = useState<Proyecto[]>([]);
  const [selectedProyectoId, setSelectedProyectoId] = useState<string>('');
  const [importType, setImportType] = useState<ImportType>('wbs');
  
  const [parsedData, setParsedData] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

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

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (event) => {
      const text = event.target?.result as string;
      parseCSV(text);
    };
    reader.readAsText(file);
  };

  const cleanQuotes = (str: string) => {
    if (!str) return '';
    return str.trim().replace(/^"/, '').replace(/"$/, '');
  };

  const parseCSV = (text: string) => {
    try {
      const lines = text.split('\n').filter(line => line.trim() !== '');
      if (lines.length < 2) {
        toast.error('El archivo CSV debe contener una de cabecera y datos.');
        return;
      }

      const headers = lines[0].split(',').map(h => cleanQuotes(h).toLowerCase());
      
      const rows = lines.slice(1).map(line => {
        // Simple CSV splitter that respects quotes if used (simplified)
        let inQuotes = false;
        let lastTerm = 0;
        const tokens: string[] = [];
        for (let i = 0; i < line.length; i++) {
           if (line[i] === '"') inQuotes = !inQuotes;
           else if (line[i] === ',' && !inQuotes) {
              tokens.push(cleanQuotes(line.substring(lastTerm, i)));
              lastTerm = i + 1;
           }
        }
        tokens.push(cleanQuotes(line.substring(lastTerm)));
        
        const rowData: Record<string, string> = {};
        headers.forEach((header, index) => {
          rowData[header] = tokens[index] || '';
        });
        return rowData;
      });

      setParsedData(rows);
      toast.success(`${rows.length} registros pre-procesados en pantalla.`);
    } catch (err) {
      toast.error('Error al parsear el CSV. Verifica que esté delimitado por comas.');
    }
  };

  const executeImport = async () => {
    if (!selectedProyectoId) return toast.error('Selecciona un proyecto de destino.');
    if (parsedData.length === 0) return toast.error('No hay datos para importar.');

    setLoading(true);
    let successCount = 0;

    try {
      if (importType === 'wbs') {
        // WBS Importation
        const inserts = parsedData.map(row => ({
          proyecto_id: selectedProyectoId,
          codigo: row.codigo || 'SIN_CODIGO',
          nombre_actividad: row.nombre_actividad || 'Actividad Sin Nombre',
          nivel: parseInt(row.nivel) || 1,
          especialidad: row.especialidad || 'General',
          hh_presupuestadas: parseFloat(row.hh_presupuestadas) || 0,
          cantidad_total_meta: parseFloat(row.cantidad_total_meta) || 0,
          unidad_medida: row.unidad_medida || 'und',
          fecha_inicio: row.fecha_inicio || new Date().toISOString().split('T')[0],
          fecha_fin: row.fecha_fin || new Date().toISOString().split('T')[0]
        }));

        for (let i = 0; i < inserts.length; i += 100) {
            const batch = inserts.slice(i, i + 100);
            const { error } = await supabase.from('wbs').upsert(batch, { onConflict: 'proyecto_id,codigo' });
            if (error) throw error;
        }
        successCount = inserts.length;
      } 
      else if (importType === 'personal') {
        // Personal Importation
        const inserts = parsedData.map(row => ({
          proyecto_id: selectedProyectoId,
          nombre_completo: row.nombre_completo || 'Sin nombre',
          rol_cargo: row.rol_cargo || 'General',
          activo: row.activo ? (row.activo.toLowerCase() !== 'false') : true
        }));

        for (let i = 0; i < inserts.length; i += 100) {
             const batch = inserts.slice(i, i + 100);
             const { error } = await supabase.from('personal').insert(batch);
             if (error) throw error;
        }
        successCount = inserts.length;
      }

      toast.success(`Importación masiva completada: ${successCount} filas.`);
      setParsedData([]);
      if (fileInputRef.current) fileInputRef.current.value = '';

    } catch (err: any) {
      toast.error('Ocurrió un error en la importación. Es posible que algunos códigos estén duplicados.' + err.message);
    } finally {
      setLoading(false);
    }
  };

  const clearData = () => {
    setParsedData([]);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  return (
    <div>
      <div className="page-header" style={{ marginBottom: 'var(--space-6)' }}>
        <div>
          <h1 className="page-title">Importador Masivo de Datos</h1>
          <p className="page-description">Sube archivos CSV para acelerar la parametrización de bases de datos operativas limitadas por proyecto.</p>
        </div>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'minmax(300px, 1fr) 2.5fr', gap: 'var(--space-6)', alignItems: 'start' }}>
        
        {/* Panel Izquierdo: Controles */}
        <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-5)' }}>
          <div className="form-group">
            <label className="form-label required">Proyecto de Destino</label>
            <select 
              className="form-select" 
              value={selectedProyectoId} 
              onChange={e => setSelectedProyectoId(e.target.value)}
            >
              {proyectos.map(p => (
                <option key={p.id} value={p.id}>{p.nombre}</option>
              ))}
            </select>
          </div>

          <div className="form-group">
            <label className="form-label required">Tipo de Registro a Importar</label>
            <select 
              className="form-select" 
              value={importType} 
              onChange={e => {
                  setImportType(e.target.value as ImportType);
                  clearData(); // reset if type changes
              }}
            >
              <option value="wbs">Cronograma Valorizado (WBS / PDT)</option>
              <option value="personal">Cuadrillas / Personal</option>
            </select>
          </div>

          <div className="form-group" style={{ background: 'var(--bg-secondary)', padding: 'var(--space-4)', borderRadius: 'var(--radius-md)' }}>
            <label className="form-label" style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <AlertTriangle size={16} className="text-warning" /> 
              Formato Requerido (CSV)
            </label>
            <div style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', fontFamily: 'var(--font-mono)', lineHeight: 1.6, marginTop: 4 }}>
              {importType === 'wbs' ? (
                 <>Columnas necesarias estables:<br/><code className="code-tag">codigo,nombre_actividad,nivel,especialidad,hh_presupuestadas,cantidad_total_meta,unidad_medida,fecha_inicio,fecha_fin</code></>
              ) : (
                 <>Columnas necesarias estables:<br/><code className="code-tag">nombre_completo,rol_cargo,activo</code></>
              )}
            </div>
            <div style={{ marginTop: 'var(--space-3)' }}>
               <a href={`data:text/csv;charset=utf-8,${importType==='wbs'?'codigo,nombre_actividad,nivel,especialidad,hh_presupuestadas,cantidad_total_meta,unidad_medida,fecha_inicio,fecha_fin\nA01,Excavación Manual,1,Civil,120,40,m3,2024-01-01,2024-01-10':'nombre_completo,rol_cargo,activo\nJuan Perez,Ayudante Civil,true'}`} download={`plantilla_${importType}.csv`} className="btn btn-outline" style={{ width: '100%', fontSize: '0.8rem', padding: 'var(--space-2)' }}>Descargar Plantilla CSV</a>
            </div>
          </div>

          <div className="form-group">
            <input 
              type="file" 
              accept=".csv" 
              className="d-none" 
              id="csv-upload" 
              ref={fileInputRef}
              onChange={handleFileUpload}
              style={{ display: 'none' }}
            />
            <label 
               htmlFor="csv-upload" 
               className="btn btn-outline" 
               style={{ width: '100%', borderStyle: 'dashed', borderColor: 'var(--color-primary-400)', color: 'var(--color-primary-500)', height: 80, display: 'flex', flexDirection: 'column', gap: 8 }}
            >
               <Upload size={20} />
               Seleccionar archivo .csv
            </label>
          </div>

          <button 
             className="btn btn-primary" 
             onClick={executeImport} 
             disabled={loading || parsedData.length === 0}
             style={{ width: '100%', padding: 'var(--space-3)' }}
          >
             {loading ? <Loader2 size={18} className="lucide-spin" /> : <ArrowRight size={18} />}
             {loading ? 'Importando Bases de Datos...' : 'Ejecutar Importación Total'}
          </button>
        </div>

        {/* Panel Derecho: Tabla de Pre-visualización */}
        <div className="card" style={{ padding: 0, overflow: 'hidden', minHeight: 400, display: 'flex', flexDirection: 'column' }}>
           <div className="card-header" style={{ borderBottom: '1px solid var(--border-color)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                 <FileSpreadsheet size={18} className="text-primary" />
                 <span style={{ fontWeight: 600 }}>Previsualización de Datos CSV</span>
              </div>
              <span className="badge badge-gray">{parsedData.length} registros</span>
           </div>

           {parsedData.length > 0 ? (
               <div className="table-responsive" style={{ flex: 1 }}>
                   <table className="table" style={{ fontSize: '0.8125rem' }}>
                      <thead>
                         <tr>
                            <th style={{ width: 40 }}><CheckCircle size={14} className="text-muted" /></th>
                            {Object.keys(parsedData[0] || {}).map(key => (
                               <th key={key} style={{ textTransform: 'capitalize' }}>{key.replace(/_/g, ' ')}</th>
                            ))}
                         </tr>
                      </thead>
                      <tbody>
                         {parsedData.slice(0, 100).map((row, idx) => (
                             <tr key={idx}>
                                <td className="text-muted">{idx + 1}</td>
                                {Object.values(row).map((val: any, colIdx) => (
                                    <td key={colIdx}>{String(val).length > 30 ? String(val).substring(0,30) + '...' : val}</td>
                                ))}
                             </tr>
                         ))}
                      </tbody>
                   </table>
                   {parsedData.length > 100 && (
                       <div style={{ padding: 'var(--space-3)', textAlign: 'center', color: 'var(--text-muted)', fontSize: '0.8rem', background: 'var(--bg-secondary)', borderTop: '1px solid var(--border-color)' }}>
                           Mostrando solo los primeros 100 registros previsualizados de {parsedData.length}.
                       </div>
                   )}
               </div>
           ) : (
               <div style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', padding: 'var(--space-12)', color: 'var(--text-muted)' }}>
                   <FileSpreadsheet size={48} style={{ opacity: 0.3, marginBottom: 16 }} />
                   <p>No se ha cargado ningún archivo para procesar.</p>
                   <p style={{ fontSize: '0.8rem', opacity: 0.7 }}>Asegúrate de que la cabecera (primera fila) conincida con el formato requerido.</p>
               </div>
           )}
        </div>

      </div>
    </div>
  );
}
