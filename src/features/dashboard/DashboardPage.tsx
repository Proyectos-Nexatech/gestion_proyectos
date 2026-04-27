import { useState, useEffect, useMemo } from 'react';
import { supabase } from '../../lib/supabase';
import {
  AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip,
  ResponsiveContainer, Legend, PieChart, Pie, Cell
} from 'recharts';
import { Clock, Users, Loader2, MinusCircle, Target } from 'lucide-react';
import type { Proyecto, WBS, ReporteDiario, WorkplanDiario, Novedad } from '../../types';

// Utility for rounding
const round2 = (num: number) => Math.round(num * 100) / 100;

const CustomTooltip = ({ active, payload, label }: any) => {
  if (!active || !payload?.length) return null;
  return (
    <div style={{
      background: 'var(--bg-card)', border: '1px solid var(--border-color)',
      borderRadius: 'var(--radius-lg)', padding: 'var(--space-3) var(--space-4)',
      fontSize: '0.8125rem',
      boxShadow: '0 4px 12px rgba(0,0,0,0.1)'
    }}>
      <div style={{ fontWeight: 600, marginBottom: 4, color: 'var(--text-color)' }}>{label}</div>
      {payload.map((p: any) => p.value !== null && (
        <div key={p.name} style={{ color: p.color }}>
          {p.name}: {p.value}%
        </div>
      ))}
    </div>
  );
};

export default function DashboardPage() {
  const [proyectos, setProyectos] = useState<Proyecto[]>([]);
  const [selectedProyectoId, setSelectedProyectoId] = useState<string>('');
  
  const [loading, setLoading] = useState(true);
  
  // RAW Data
  const [wbsData, setWbsData] = useState<WBS[]>([]);
  const [reportesData, setReportesData] = useState<ReporteDiario[]>([]);
  const [workplanData, setWorkplanData] = useState<WorkplanDiario[]>([]);
  const [novedadesData, setNovedadesData] = useState<Novedad[]>([]);

  // 1. Fetch Projects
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

  // 2. Fetch Project Specific Data
  useEffect(() => {
    if (!selectedProyectoId) return;

    const fetchProjectData = async () => {
      setLoading(true);
      
       const { data: wbs } = await supabase.from('wbs').select('*').eq('proyecto_id', selectedProyectoId);
      const { data: reportes } = await supabase.from('reportes_diarios').select('*').eq('proyecto_id', selectedProyectoId);
      const { data: novedades } = await supabase.from('novedades').select('*').eq('proyecto_id', selectedProyectoId);
      
      let wplan: WorkplanDiario[] = [];
      if (wbs && wbs.length > 0) {
        const ids = wbs.map(w => w.id);
        const chunkSize = 200;
        const chunks = [];
        for (let i = 0; i < ids.length; i += chunkSize) {
            chunks.push(ids.slice(i, i + chunkSize));
        }
        for (const chunk of chunks) {
            const { data } = await supabase.from('workplan_diario').select('*').in('actividad_id', chunk);
            if (data) wplan = [...wplan, ...data];
        }
      }

      setWbsData(wbs || []);
      setReportesData(reportes || []);
      setNovedadesData(novedades || []);
      setWorkplanData(wplan);
      setLoading(false);
    };

    fetchProjectData();
  }, [selectedProyectoId]);

  // 3. Process Data for the Dashboard using memoization
  const { kpis, curvaS, tableData } = useMemo(() => {
    if (!wbsData.length) {
      return { kpis: null, curvaS: [], tableData: [] };
    }

    const todayStr = new Date().toISOString().split('T')[0];

    // ==========================================
    // A. CALCULATE GLOBALS & BAC
    // ==========================================
    const BAC = wbsData.reduce((sum, act) => sum + (act.hh_presupuestadas || 0), 0);
    const totalHHEfectivas = reportesData.reduce((sum, rep) => sum + (rep.hh_efectivas || 0), 0);

    // ==========================================
    // B. TIMELINE DATES (Union of all unique dates)
    // ==========================================
    const allDates = new Set<string>();
    workplanData.forEach(w => allDates.add(w.fecha));
    reportesData.forEach(r => allDates.add(r.fecha));
    // Sort chronologically
    const sortedDates = Array.from(allDates).sort();

    // Map WBS Activities for quick access
    const wbsMap = new Map<string, WBS>(wbsData.map(w => [w.id, w]));

    // ==========================================
    // C. COMPUTE DAILY AGGREGATES FOR S-CURVE
    // ==========================================
    let cumulatedPVTotal = 0; // Planned Value in HH
    let cumulatedEVTotal = 0; // Earned Value in HH

    // We track the EV per activity so that we don't 'invent' value over 100% easily, 
    // though for now we just sum the incremental EV correctly capped.
    const evPerActivity = new Map<string, number>();

    const chartData = sortedDates.map(fecha => {
      // 1. Daily Planned Value Increment
      const dailyWorkplan = workplanData.filter(w => w.fecha === fecha);
      let dailyPV = 0;
      dailyWorkplan.forEach(wp => {
        const act = wbsMap.get(wp.actividad_id);
        if (act && act.hh_presupuestadas) {
            dailyPV += (wp.porcentaje_planeado_dia / 100) * act.hh_presupuestadas;
        }
      });
      cumulatedPVTotal += dailyPV;

      // 2. Daily Earned Value Increment
      // It happens only if the date is <= today
      let dailyEV = 0;
      if (fecha <= todayStr) {
        const dailyReports = reportesData.filter(r => r.fecha === fecha);
        dailyReports.forEach(rep => {
            const act = wbsMap.get(rep.actividad_id);
            if (act && act.cantidad_total_meta > 0) {
                // EV of this report = (cantidad / meta) * hh_presupuestadas
                const reportEV = (rep.cantidad_ejecutada / act.cantidad_total_meta) * act.hh_presupuestadas;
                dailyEV += reportEV;
                
                evPerActivity.set(act.id, (evPerActivity.get(act.id) || 0) + reportEV);
            }
        });
        cumulatedEVTotal += dailyEV;
      }

      return {
        fecha,
        planeado: BAC > 0 ? round2((cumulatedPVTotal / BAC) * 100) : 0,
        real: fecha <= todayStr ? (BAC > 0 ? round2((cumulatedEVTotal / BAC) * 100) : 0) : null
      };
    });

    // ==========================================
    // D. CURRENT DAY METRICS
    // ==========================================
    const currentPlannedPercent = chartData.find(d => d.fecha === todayStr)?.planeado 
                                || (chartData.filter(d => d.fecha < todayStr).pop()?.planeado || 0);
    
    const currentRealPercent = BAC > 0 ? round2((cumulatedEVTotal / BAC) * 100) : 0;
    
    // SV (Schedule Variance) = EV - PV (in %, here)
    const svPercent = round2(currentRealPercent - currentPlannedPercent);

    // SPI (Schedule Performance Index) = EV/PV
    const spi = currentPlannedPercent > 0 ? round2(currentRealPercent / currentPlannedPercent) : 1;
    // CPI (Cost Performance Index) = EV/AC (HH ganadas / HH reales)
    const cpi = totalHHEfectivas > 0 ? round2(cumulatedEVTotal / totalHHEfectivas) : 1;

    const hhPerdidasCliente = novedadesData.filter(n => n.tipo === 'cliente').reduce((sum, n) => sum + (n.hh_perdidas || 0), 0);
    const hhPerdidasContratista = novedadesData.filter(n => n.tipo === 'interno').reduce((sum, n) => sum + (n.hh_perdidas || 0), 0);

    const kpiObject = {
      real: currentRealPercent,
      planeado: currentPlannedPercent,
      hh_ganadas: Math.round(cumulatedEVTotal),
      bac: Math.round(BAC),
      hh_efectivas: Math.round(totalHHEfectivas),
      hh_perdidas_cliente: Math.round(hhPerdidasCliente),
      hh_perdidas_contratista: Math.round(hhPerdidasContratista),
      sv_percent: svPercent,
      spi: spi,
      cpi: cpi,
      active_projects: proyectos.length,
      novedades_count: novedadesData.length
    };

    // ==========================================
    // E. ACTIVITY TABLE METRICS
    // ==========================================
    // Calculate total executed per activity
    const executedPerAct = new Map<string, number>();
    reportesData.forEach(r => {
        executedPerAct.set(r.actividad_id, (executedPerAct.get(r.actividad_id) || 0) + r.cantidad_ejecutada);
    });

    // Calculate max planned percentage up to TODAY for each activity
    const plannedUpToToday = new Map<string, number>();
    workplanData.filter(w => w.fecha <= todayStr).forEach(w => {
       const current = plannedUpToToday.get(w.actividad_id) || 0;
       if (w.porcentaje_planeado_acumulado > current) {
           plannedUpToToday.set(w.actividad_id, w.porcentaje_planeado_acumulado);
       }
    });

    const tbData = wbsData.map(act => {
      const plan = plannedUpToToday.get(act.id) || 0;
      const realPcnt = act.cantidad_total_meta > 0 
          ? round2(((executedPerAct.get(act.id) || 0) / act.cantidad_total_meta) * 100)
          : 0;
      
      const sv = round2(realPcnt - plan);
      
      return {
        id: act.id,
        code: act.codigo,
        name: act.nombre_actividad,
        esp: act.especialidad || 'General',
        hhPres: act.hh_presupuestadas,
        plan,
        real: realPcnt,
        sv
      };
    }).sort((a,b) => a.code.localeCompare(b.code));

    return { kpis: kpiObject, curvaS: chartData, tableData: tbData };
  }, [wbsData, reportesData, workplanData, proyectos]);

  if (loading || !proyectos.length) {
    return (
      <div style={{ display: 'flex', justifyContent: 'center', padding: 'var(--space-12)' }}>
        {loading ? <Loader2 className="lucide-spin text-muted" size={32} /> : 
         <div className="empty-state">
           <div className="empty-state-title">No hay proyectos</div>
           <p>Crea un proyecto y carga tu planificador para empezar.</p>
         </div>
        }
      </div>
    );
  }

  const selectedProyectoName = proyectos.find(p => p.id === selectedProyectoId)?.nombre;

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">Dashboard General</h1>
          <p className="page-description">
            Vista consolidada EVM — Corte: {new Date().toLocaleDateString('es-CO', { dateStyle: 'long' })}
          </p>
        </div>
        <div style={{ display: 'flex', gap: 'var(--space-3)' }}>
            <select 
              className="form-select" 
              style={{ minWidth: 250 }}
              value={selectedProyectoId}
              onChange={e => setSelectedProyectoId(e.target.value)}
            >
              {proyectos.map(p => (
                <option key={p.id} value={p.id}>{p.nombre}</option>
              ))}
            </select>
            <button className="btn btn-secondary">
              Exportar
            </button>
        </div>
      </div>

      {kpis ? (
        <>
          {/* KPIs */}
          <div style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fill, minmax(200px, 1fr))',
            gap: 'var(--space-4)',
            marginBottom: 'var(--space-6)',
          }}>
            {/* Tarjeta 1: Avance Real (Donut) */}
            <div className="kpi-card" style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', minHeight: 200, textAlign: 'center', padding: 'var(--space-5)' }}>
               <div style={{ position: 'relative', width: 150, height: 150 }}>
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={[
                          { name: 'Real', value: kpis.real, color: '#00bce4' },
                          { name: 'Planeado', value: Math.max(0, kpis.planeado - kpis.real), color: '#006097' },
                          { name: 'Restante', value: Math.max(0, 100 - Math.max(kpis.real, kpis.planeado)), color: '#062039' }
                        ]}
                        innerRadius={55}
                        outerRadius={72}
                        paddingAngle={3}
                        dataKey="value"
                        startAngle={90}
                        endAngle={-270}
                        stroke="none"
                      >
                        {Array.from({ length: 3 }).map((_, index) => (
                           <Cell key={`cell-${index}`} fill={['#00bce4', '#006097', '#062039'][index]} />
                        ))}
                      </Pie>
                    </PieChart>
                  </ResponsiveContainer>
                  <div style={{ 
                    position: 'absolute', top: '50%', left: '50%', transform: 'translate(-50%, -50%)',
                    display: 'flex', flexDirection: 'column', alignItems: 'center'
                  }}>
                    <div style={{ fontSize: '1.5rem', fontWeight: 800, color: 'var(--text-color)', lineHeight: 1 }}>{kpis.real}%</div>
                    <div style={{ 
                      fontSize: '0.65rem', 
                      marginTop: 4,
                      color: kpis.sv_percent >= 0 ? '#10b981' : '#f43f5e', 
                      fontWeight: 700,
                      background: kpis.sv_percent >= 0 ? 'rgba(16, 185, 129, 0.1)' : 'rgba(244, 63, 94, 0.1)',
                      padding: '1px 6px',
                      borderRadius: 10
                    }}>
                      {kpis.sv_percent > 0 ? '+' : ''}{kpis.sv_percent}% dev.
                    </div>
                  </div>
               </div>
               <div className="kpi-label" style={{ marginTop: 12, fontWeight: 700, letterSpacing: '0.025em' }}>AVANCE REAL</div>
               <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)', display: 'flex', alignItems: 'center', gap: 6, marginTop: 4 }}>
                  <span style={{ display: 'inline-block', width: 8, height: 8, borderRadius: '50%', background: '#006097' }}></span>
                  Meta Planeada: {kpis.planeado}%
               </div>
            </div>

            {/* Tarjeta 2: HH Efectivas */}
            <div className="kpi-card success">
              <div className="kpi-icon success">
                <Clock size={20} />
              </div>
              <div>
                <div className="kpi-value">{kpis.hh_efectivas} <small style={{ fontSize: '0.8rem', fontWeight: 400 }}>hh</small></div>
                <div className="kpi-label">Horas Efectivas</div>
                <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginTop: 4, fontWeight: 600 }}>
                  {kpis.bac > 0 ? round2((kpis.hh_efectivas / kpis.bac) * 100) : 0}% del total planeado
                </div>
              </div>
            </div>

            {/* Tarjeta 3: HH Perdidas Cliente */}
            <div className="kpi-card warning">
              <div className="kpi-icon warning">
                <Users size={20} />
              </div>
              <div>
                <div className="kpi-value">{kpis.hh_perdidas_cliente} <small style={{ fontSize: '0.8rem', fontWeight: 400 }}>hh</small></div>
                <div className="kpi-label">HH Perdidas Cliente</div>
                <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginTop: 4, fontWeight: 600 }}>
                  {kpis.bac > 0 ? round2((kpis.hh_perdidas_cliente / kpis.bac) * 100) : 0}% del total planeado
                </div>
              </div>
            </div>

            {/* Tarjeta 4: HH Perdidas Contratista */}
            <div className="kpi-card danger">
              <div className="kpi-icon danger">
                <MinusCircle size={20} />
              </div>
              <div>
                <div className="kpi-value">{kpis.hh_perdidas_contratista} <small style={{ fontSize: '0.8rem', fontWeight: 400 }}>hh</small></div>
                <div className="kpi-label">HH Perdidas Contratista</div>
                <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginTop: 4, fontWeight: 600 }}>
                  {kpis.bac > 0 ? round2((kpis.hh_perdidas_contratista / kpis.bac) * 100) : 0}% del total planeado
                </div>
              </div>
            </div>

            {/* Tarjeta 5: HH Totales */}
            <div className="kpi-card primary">
              <div className="kpi-icon primary">
                <Target size={20} />
              </div>
              <div>
                <div className="kpi-value">{kpis.bac} <small style={{ fontSize: '0.8rem', fontWeight: 400 }}>hh</small></div>
                <div className="kpi-label">HH Totales Presupuestadas</div>
                <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginTop: 4, fontWeight: 600 }}>
                  Línea Base (BAC) del Proyecto
                </div>
              </div>
            </div>
          </div>

          {/* Curva S */}
          <div className="card" style={{ marginBottom: 'var(--space-6)' }}>
            <div className="card-header">
              <div>
                <div className="card-title">Curva S — % Planeado vs. Real</div>
                <div className="card-subtitle">Proyecto: {selectedProyectoName}</div>
              </div>
            </div>
            
            {curvaS.length > 0 ? (
              <ResponsiveContainer width="100%" height={320}>
                <AreaChart data={curvaS} margin={{ top: 10, right: 20, bottom: 20, left: 0 }}>
                  <defs>
                    <linearGradient id="gradPlaneado" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="hsl(217,91%,60%)" stopOpacity={0.3} />
                      <stop offset="95%" stopColor="hsl(217,91%,60%)" stopOpacity={0} />
                    </linearGradient>
                    <linearGradient id="gradReal" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="hsl(142,71%,45%)" stopOpacity={0.3} />
                      <stop offset="95%" stopColor="hsl(142,71%,45%)" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="hsl(220,20%,15%)" vertical={false} />
                  <XAxis 
                    dataKey="fecha" 
                    tick={{ fill: 'var(--text-muted)', fontSize: 11 }} 
                    axisLine={false} 
                    tickLine={false}
                    tickFormatter={(val) => {
                       const d = new Date(val);
                       // Add offset to prevent UTC shifting affecting dates by one day
                       d.setMinutes(d.getMinutes() + d.getTimezoneOffset());
                       return d.toLocaleDateString('es-CO', {day: '2-digit', month: 'short'});
                    }} 
                  />
                  <YAxis 
                    tick={{ fill: 'var(--text-muted)', fontSize: 11 }} 
                    axisLine={false} 
                    tickLine={false} 
                    tickFormatter={v => `${v}%`} 
                  />
                  <Tooltip content={<CustomTooltip />} />
                  <Legend wrapperStyle={{ fontSize: 12, color: 'var(--text-secondary)' }} />
                  <Area type="monotone" dataKey="planeado" name="Planeado" stroke="hsl(217,91%,60%)" fill="url(#gradPlaneado)" strokeWidth={2} connectNulls />
                  <Area type="monotone" dataKey="real" name="Real" stroke="hsl(142,71%,45%)" fill="url(#gradReal)" strokeWidth={2.5} strokeDasharray={undefined} connectNulls={false} />
                </AreaChart>
              </ResponsiveContainer>
            ) : (
                <div style={{ height: 200, display: 'flex', alignItems: 'center', justifyContent: 'center' }} className="text-muted">
                    No hay datos de línea base para este proyecto (Genera el PDT primero).
                </div>
            )}
          </div>

          {/* PDT Estado */}
          <div className="card">
            <div className="card-header">
              <div className="card-title">Desempeño a Nivel de Actividad WBS</div>
            </div>
            
            {tableData.length > 0 ? (
                <div className="table-wrapper">
                <table className="table">
                    <thead>
                    <tr>
                        <th>Código</th>
                        <th>Actividad</th>
                        <th>Especialidad</th>
                        <th>HH Pres.</th>
                        <th>% Planeado</th>
                        <th>% Real</th>
                        <th>SV</th>
                        <th>Estado</th>
                    </tr>
                    </thead>
                    <tbody>
                    {tableData.map((row: any) => {
                        const semaforo = row.sv < 0 ? 'danger' : row.sv === 0 ? 'warning' : 'success';
                        const badgeClass = row.sv < -5 ? 'badge-danger' : row.sv < 0 ? 'badge-warning' : 'badge-success';
                        const label = row.sv < -5 ? 'Atraso Critico' : row.sv < 0 ? 'Atrasado' : row.sv === 0 ? 'A tiempo' : 'Adelantado';
                        return (
                        <tr key={row.id}>
                            <td><code style={{ fontFamily: 'var(--font-mono)', fontSize: '0.8rem', color: 'var(--color-primary-400)' }}>{row.code}</code></td>
                            <td>{row.name}</td>
                            <td><span className="badge badge-gray">{row.esp}</span></td>
                            <td style={{ fontFamily: 'var(--font-mono)', fontSize: '0.875rem' }}>{row.hhPres}</td>
                            <td>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                                <div className="progress-bar" style={{ flex: 1, height: 6 }}>
                                <div className="progress-fill primary" style={{ width: `${Math.min(100, Math.max(0, row.plan))}%` }} />
                                </div>
                                <span style={{ fontSize: '0.8rem', minWidth: 34 }}>{Math.round(row.plan)}%</span>
                            </div>
                            </td>
                            <td>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                                <div className="progress-bar" style={{ flex: 1, height: 6 }}>
                                <div className={`progress-fill ${semaforo}`} style={{ width: `${Math.min(100, Math.max(0, row.real))}%` }} />
                                </div>
                                <span style={{ fontSize: '0.8rem', minWidth: 34 }}>{Math.round(row.real)}%</span>
                            </div>
                            </td>
                            <td style={{ fontWeight: 600, color: row.sv < 0 ? 'var(--color-danger)' : 'var(--color-success)', fontFamily: 'var(--font-mono)' }}>
                            {row.sv > 0 ? '+' : ''}{row.sv}%
                            </td>
                            <td><span className={`badge ${badgeClass}`}>{label}</span></td>
                        </tr>
                        );
                    })}
                    </tbody>
                </table>
                </div>
            ) : (
                <div style={{ padding: 'var(--space-6)', textAlign: 'center' }} className="text-muted">
                    No hay actividades registradas en la WBS.
                </div>
            )}
          </div>
        </>
      ) : null}
    </div>
  );
}

