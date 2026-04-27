// =============================================
// TIPOS DEL SISTEMA DE GESTIÓN DE PROYECTOS
// =============================================

export type UserRole = 'administrador' | 'supervisor' | 'consultor';

export interface Perfil {
  id: string;
  user_id: string;
  nombre_completo: string;
  rol: UserRole;
  activo: boolean;
  created_at: string;
}

export interface Proyecto {
  id: string;
  nombre: string;
  cliente: string;
  centro_costos: string;
  fecha_inicio: string;
  fecha_fin: string;
  descripcion?: string;
  estado: 'planificacion' | 'ejecucion' | 'cerrado' | 'suspendido';
  responsable_id?: string;
  created_at: string;
  updated_at: string;
  // Relaciones
  responsable?: Perfil;
}

export interface WBS {
  id: string;
  proyecto_id: string;
  codigo: string;
  nombre_actividad: string;
  esquema?: string;
  nivel: 0 | 1 | 2 | 3;
  especialidad?: string;
  hh_presupuestadas: number;
  cantidad_total_meta: number;
  unidad_medida?: string;
  fecha_inicio: string;
  fecha_fin: string;
  padre_id?: string;
  created_at: string;
  // Calculados (del motor EVM)
  hh_ganadas?: number;
  cantidad_ejecutada_acumulada?: number;
  porcentaje_avance_real?: number;
  porcentaje_avance_planeado?: number;
  sv?: number; // Schedule Variance
  estado_semaforo?: 'rojo' | 'amarillo' | 'verde';
}

export interface WorkplanDiario {
  id: string;
  actividad_id: string;
  fecha: string;
  hh_planificadas: number;
  porcentaje_planeado_dia: number;
  porcentaje_planeado_acumulado: number;
}

export interface ReporteDiario {
  id: string;
  actividad_id: string;
  proyecto_id: string;
  fecha: string;
  cantidad_ejecutada: number;
  hh_efectivas: number;
  estado: 'en_curso' | 'finalizada';
  observaciones?: string;
  created_at: string;
  // Relaciones
  actividad?: WBS;
  personal_asignado?: Personal[];
  evidencias?: EvidenciaFotografica[];
}

export interface Personal {
  id: string;
  nombre_completo: string;
  rol_cargo: string;
  activo: boolean;
  proyecto_id?: string;
}

export interface EvidenciaFotografica {
  id: string;
  reporte_id: string;
  url_drive: string;
  nombre_archivo: string;
  timestamp: string;
  descripcion?: string;
}

export interface Novedad {
  id: string;
  proyecto_id: string;
  fecha: string;
  tipo: 'cliente' | 'interno';
  hh_perdidas: number;
  descripcion: string;
  created_at: string;
}

export interface LogAuditoria {
  id: string;
  usuario_id: string;
  tabla: string;
  operacion: 'INSERT' | 'UPDATE' | 'DELETE';
  registro_id: string;
  datos_anteriores?: Record<string, unknown>;
  datos_nuevos?: Record<string, unknown>;
  created_at: string;
  usuario?: Perfil;
}

// =============================================
// TIPOS DE MÉTRICAS EVM
// =============================================

export interface MetricasEVM {
  proyecto_id: string;
  fecha_corte: string;
  hh_presupuestadas_total: number;
  hh_ganadas_total: number;
  hh_efectivas_total: number;
  porcentaje_avance_real: number;
  porcentaje_avance_planeado: number;
  sv: number; // Schedule Variance
  estado_general: 'rojo' | 'amarillo' | 'verde';
}

export interface PuntosCurvaS {
  fecha: string;
  planeado: number;
  real: number;
}
