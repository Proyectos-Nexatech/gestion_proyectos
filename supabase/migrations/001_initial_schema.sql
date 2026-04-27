-- =============================================
-- SGP — Migración Inicial de Base de Datos
-- Sistema de Gestión de Proyectos
-- Compatible con Supabase / PostgreSQL
-- =============================================

-- Habilitar extensiones necesarias
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS "pg_cron"; -- Para generación automática de workplan

-- =============================================
-- PERFILES DE USUARIO (Extensión de auth.users)
-- =============================================
CREATE TABLE IF NOT EXISTS public.perfiles (
  id           UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
  user_id      UUID REFERENCES auth.users(id) ON DELETE CASCADE UNIQUE NOT NULL,
  nombre_completo TEXT NOT NULL,
  rol          TEXT NOT NULL CHECK (rol IN ('administrador', 'supervisor', 'consultor')),
  activo       BOOLEAN DEFAULT true,
  created_at   TIMESTAMPTZ DEFAULT NOW(),
  updated_at   TIMESTAMPTZ DEFAULT NOW()
);

-- =============================================
-- PROYECTOS
-- =============================================
CREATE TABLE IF NOT EXISTS public.proyectos (
  id              UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
  nombre          TEXT NOT NULL,
  cliente         TEXT NOT NULL,
  centro_costos   TEXT,
  fecha_inicio    DATE NOT NULL,
  fecha_fin       DATE NOT NULL,
  descripcion     TEXT,
  estado          TEXT DEFAULT 'planificacion'
                  CHECK (estado IN ('planificacion', 'ejecucion', 'cerrado', 'suspendido')),
  responsable_id  UUID REFERENCES public.perfiles(id),
  created_at      TIMESTAMPTZ DEFAULT NOW(),
  updated_at      TIMESTAMPTZ DEFAULT NOW()
);

-- =============================================
-- WBS — Estructura de Desglose del Trabajo
-- =============================================
CREATE TABLE IF NOT EXISTS public.wbs (
  id                    UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
  proyecto_id           UUID REFERENCES public.proyectos(id) ON DELETE CASCADE NOT NULL,
  codigo                TEXT NOT NULL,  -- Ej: A1018
  nombre_actividad      TEXT NOT NULL,
  nivel                 INTEGER DEFAULT 1 CHECK (nivel BETWEEN 0 AND 3),
  especialidad          TEXT,
  hh_presupuestadas     NUMERIC(10,2) DEFAULT 0,
  cantidad_total_meta   NUMERIC(10,2) DEFAULT 0,
  unidad_medida         TEXT DEFAULT 'und',
  fecha_inicio          DATE NOT NULL,
  fecha_fin             DATE NOT NULL,
  padre_id              UUID REFERENCES public.wbs(id),
  created_at            TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(proyecto_id, codigo)
);

-- =============================================
-- WORKPLAN DIARIO (Línea Base)
-- Generado automáticamente por la función de distribución
-- =============================================
CREATE TABLE IF NOT EXISTS public.workplan_diario (
  id                          UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
  actividad_id                UUID REFERENCES public.wbs(id) ON DELETE CASCADE NOT NULL,
  fecha                       DATE NOT NULL,
  hh_planificadas             NUMERIC(8,2) DEFAULT 0,
  porcentaje_planeado_dia     NUMERIC(6,4) DEFAULT 0,
  porcentaje_planeado_acumulado NUMERIC(6,4) DEFAULT 0,
  UNIQUE(actividad_id, fecha)
);

-- =============================================
-- PERSONAL DE CAMPO
-- =============================================
CREATE TABLE IF NOT EXISTS public.personal (
  id              UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
  nombre_completo TEXT NOT NULL,
  rol_cargo       TEXT NOT NULL,
  proyecto_id     UUID REFERENCES public.proyectos(id),
  activo          BOOLEAN DEFAULT true,
  created_at      TIMESTAMPTZ DEFAULT NOW()
);

-- =============================================
-- REPORTES DIARIOS DE EJECUCIÓN
-- =============================================
CREATE TABLE IF NOT EXISTS public.reportes_diarios (
  id                  UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
  actividad_id        UUID REFERENCES public.wbs(id) NOT NULL,
  proyecto_id         UUID REFERENCES public.proyectos(id) NOT NULL,
  fecha               DATE NOT NULL,
  cantidad_ejecutada  NUMERIC(10,2) DEFAULT 0,
  hh_efectivas        NUMERIC(8,2) DEFAULT 0,
  estado              TEXT DEFAULT 'en_curso'
                      CHECK (estado IN ('en_curso', 'finalizada')),
  observaciones       TEXT,
  creado_por          UUID REFERENCES public.perfiles(id),
  created_at          TIMESTAMPTZ DEFAULT NOW()
);

-- Tabla puente: Reporte ↔ Personal (multiselect)
CREATE TABLE IF NOT EXISTS public.reporte_personal (
  reporte_id  UUID REFERENCES public.reportes_diarios(id) ON DELETE CASCADE,
  personal_id UUID REFERENCES public.personal(id),
  PRIMARY KEY (reporte_id, personal_id)
);

-- =============================================
-- EVIDENCIA FOTOGRÁFICA (Google Drive)
-- =============================================
CREATE TABLE IF NOT EXISTS public.evidencias_fotograficas (
  id              UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
  reporte_id      UUID REFERENCES public.reportes_diarios(id) ON DELETE CASCADE NOT NULL,
  url_drive       TEXT NOT NULL,  -- URL de carpeta/archivo en Google Drive
  nombre_archivo  TEXT NOT NULL,
  descripcion     TEXT,
  timestamp       TIMESTAMPTZ DEFAULT NOW()
);

-- =============================================
-- NOVEDADES (Tiempos Perdidos)
-- =============================================
CREATE TABLE IF NOT EXISTS public.novedades (
  id          UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
  proyecto_id UUID REFERENCES public.proyectos(id) NOT NULL,
  fecha       DATE NOT NULL,
  tipo        TEXT NOT NULL CHECK (tipo IN ('cliente', 'interno')),
  hh_perdidas NUMERIC(6,2) DEFAULT 0,
  descripcion TEXT NOT NULL,
  reportado_por UUID REFERENCES public.perfiles(id),
  created_at  TIMESTAMPTZ DEFAULT NOW()
);

-- =============================================
-- LOG DE AUDITORÍA
-- =============================================
CREATE TABLE IF NOT EXISTS public.logs_auditoria (
  id                UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
  usuario_id        UUID REFERENCES public.perfiles(id),
  tabla             TEXT NOT NULL,
  operacion         TEXT NOT NULL CHECK (operacion IN ('INSERT', 'UPDATE', 'DELETE')),
  registro_id       UUID NOT NULL,
  datos_anteriores  JSONB,
  datos_nuevos      JSONB,
  created_at        TIMESTAMPTZ DEFAULT NOW()
);

-- =============================================
-- FUNCIÓN: Generador de WorkPlan Diario (EVM)
-- Distribuye HH y % equitativamente entre fecha_inicio y fecha_fin
-- =============================================
CREATE OR REPLACE FUNCTION public.generar_workplan(p_actividad_id UUID)
RETURNS INTEGER AS $$
DECLARE
  v_actividad     RECORD;
  v_fecha         DATE;
  v_dias_totales  INTEGER;
  v_hh_dia        NUMERIC;
  v_pct_dia       NUMERIC;
  v_acum          NUMERIC := 0;
  v_contador      INTEGER := 0;
BEGIN
  SELECT * INTO v_actividad FROM public.wbs WHERE id = p_actividad_id;
  IF NOT FOUND THEN RETURN 0; END IF;

  -- Calcular días laborables (lunes a viernes)
  SELECT COUNT(*) INTO v_dias_totales
  FROM generate_series(v_actividad.fecha_inicio, v_actividad.fecha_fin, '1 day'::interval) AS d
  WHERE EXTRACT(DOW FROM d) NOT IN (0, 6);  -- Excluir domingos (0) y sábados (6)

  IF v_dias_totales = 0 THEN RETURN 0; END IF;

  v_hh_dia  := ROUND(v_actividad.hh_presupuestadas / v_dias_totales, 4);
  v_pct_dia := ROUND(100.0 / v_dias_totales, 4);

  -- Eliminar workplan existente para recalcular
  DELETE FROM public.workplan_diario WHERE actividad_id = p_actividad_id;

  -- Insertar distribución diaria
  FOR v_fecha IN
    SELECT d::DATE
    FROM generate_series(v_actividad.fecha_inicio, v_actividad.fecha_fin, '1 day'::interval) AS d
    WHERE EXTRACT(DOW FROM d) NOT IN (0, 6)
  LOOP
    v_acum := v_acum + v_pct_dia;
    INSERT INTO public.workplan_diario (actividad_id, fecha, hh_planificadas, porcentaje_planeado_dia, porcentaje_planeado_acumulado)
    VALUES (p_actividad_id, v_fecha, v_hh_dia, v_pct_dia, LEAST(v_acum, 100));
    v_contador := v_contador + 1;
  END LOOP;

  RETURN v_contador;
END;
$$ LANGUAGE plpgsql;

-- =============================================
-- VISTA: Métricas EVM por Proyecto
-- =============================================
CREATE OR REPLACE VIEW public.v_metricas_evm AS
SELECT
  p.id AS proyecto_id,
  p.nombre AS proyecto,
  CURRENT_DATE AS fecha_corte,
  SUM(w.hh_presupuestadas) AS hh_presupuestadas_total,

  -- HH Ganadas = (Cantidad Ejecutada Acumulada / Cantidad Total Meta) * HH Presupuestadas
  SUM(
    CASE WHEN w.cantidad_total_meta > 0
    THEN (r.cantidad_ejecutada_acumulada / w.cantidad_total_meta) * w.hh_presupuestadas
    ELSE 0 END
  ) AS hh_ganadas_total,

  -- % Avance Real
  CASE WHEN SUM(w.hh_presupuestadas) > 0
  THEN ROUND(
    SUM(CASE WHEN w.cantidad_total_meta > 0
        THEN (r.cantidad_ejecutada_acumulada / w.cantidad_total_meta) * w.hh_presupuestadas
        ELSE 0 END
    ) / SUM(w.hh_presupuestadas) * 100, 2)
  ELSE 0 END AS porcentaje_avance_real,

  -- % Avance Planeado (hasta hoy)
  COALESCE(
    (SELECT ROUND(SUM(wd.porcentaje_planeado_dia) / COUNT(DISTINCT wd.actividad_id), 2)
     FROM public.workplan_diario wd
     INNER JOIN public.wbs ww ON wd.actividad_id = ww.id
     WHERE ww.proyecto_id = p.id AND wd.fecha <= CURRENT_DATE),
    0
  ) AS porcentaje_avance_planeado

FROM public.proyectos p
LEFT JOIN public.wbs w ON w.proyecto_id = p.id
LEFT JOIN (
  SELECT actividad_id, SUM(cantidad_ejecutada) AS cantidad_ejecutada_acumulada
  FROM public.reportes_diarios GROUP BY actividad_id
) r ON r.actividad_id = w.id
GROUP BY p.id, p.nombre;

-- =============================================
-- ROW LEVEL SECURITY (RLS)
-- =============================================
ALTER TABLE public.perfiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.proyectos ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.wbs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.reportes_diarios ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.novedades ENABLE ROW LEVEL SECURITY;

-- Los administradores pueden hacer todo
CREATE POLICY "Administradores acceso total"
  ON public.proyectos FOR ALL
  USING (
    EXISTS (
      SELECT 1 FROM public.perfiles
      WHERE user_id = auth.uid() AND rol = 'administrador'
    )
  );

-- Supervisores pueden leer y escribir reportes
CREATE POLICY "Supervisores pueden reportar"
  ON public.reportes_diarios FOR ALL
  USING (
    EXISTS (
      SELECT 1 FROM public.perfiles
      WHERE user_id = auth.uid() AND rol IN ('administrador', 'supervisor')
    )
  );

-- Consultores solo lectura en proyectos y WBS
CREATE POLICY "Consultores lectura proyectos"
  ON public.proyectos FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM public.perfiles
      WHERE user_id = auth.uid()
    )
  );

CREATE POLICY "Consultores lectura wbs"
  ON public.wbs FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM public.perfiles
      WHERE user_id = auth.uid()
    )
  );

-- =============================================
-- TRIGGER: Auditoría automática en WBS
-- =============================================
CREATE OR REPLACE FUNCTION public.fn_auditoria()
RETURNS TRIGGER AS $$
DECLARE
  v_usuario_id UUID;
BEGIN
  SELECT id INTO v_usuario_id FROM public.perfiles WHERE user_id = auth.uid() LIMIT 1;

  IF TG_OP = 'INSERT' THEN
    INSERT INTO public.logs_auditoria (usuario_id, tabla, operacion, registro_id, datos_nuevos)
    VALUES (v_usuario_id, TG_TABLE_NAME, 'INSERT', NEW.id, row_to_json(NEW));
  ELSIF TG_OP = 'UPDATE' THEN
    INSERT INTO public.logs_auditoria (usuario_id, tabla, operacion, registro_id, datos_anteriores, datos_nuevos)
    VALUES (v_usuario_id, TG_TABLE_NAME, 'UPDATE', NEW.id, row_to_json(OLD), row_to_json(NEW));
  ELSIF TG_OP = 'DELETE' THEN
    INSERT INTO public.logs_auditoria (usuario_id, tabla, operacion, registro_id, datos_anteriores)
    VALUES (v_usuario_id, TG_TABLE_NAME, 'DELETE', OLD.id, row_to_json(OLD));
  END IF;

  RETURN COALESCE(NEW, OLD);
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Aplicar trigger de auditoría a WBS (cambios críticos en planificación)
CREATE TRIGGER trigger_auditoria_wbs
  AFTER INSERT OR UPDATE OR DELETE ON public.wbs
  FOR EACH ROW EXECUTE FUNCTION public.fn_auditoria();

-- =============================================
-- ÍNDICES DE RENDIMIENTO
-- =============================================
CREATE INDEX IF NOT EXISTS idx_wbs_proyecto ON public.wbs(proyecto_id);
CREATE INDEX IF NOT EXISTS idx_reportes_actividad ON public.reportes_diarios(actividad_id);
CREATE INDEX IF NOT EXISTS idx_reportes_fecha ON public.reportes_diarios(fecha);
CREATE INDEX IF NOT EXISTS idx_workplan_actividad_fecha ON public.workplan_diario(actividad_id, fecha);
CREATE INDEX IF NOT EXISTS idx_novedades_proyecto ON public.novedades(proyecto_id);

-- =============================================
-- FIN DE MIGRACIÓN
-- Siguiente paso: Aplicar en Supabase Dashboard > SQL Editor
-- =============================================
