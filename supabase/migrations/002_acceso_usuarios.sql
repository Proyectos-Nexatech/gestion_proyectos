-- =============================================
-- Migración 002: Control de Acceso Granular (Proyectos y Clientes/Plantas)
-- =============================================

-- Tabla para acceso explícito por proyecto
CREATE TABLE IF NOT EXISTS public.acceso_proyectos (
    id UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
    perfil_id UUID REFERENCES public.perfiles(id) ON DELETE CASCADE,
    proyecto_id UUID REFERENCES public.proyectos(id) ON DELETE CASCADE,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    UNIQUE(perfil_id, proyecto_id)
);

-- Tabla para acceso por cliente/planta (Ej. si un consultor debe ver todos los proyectos de 'Ecopetrol')
CREATE TABLE IF NOT EXISTS public.acceso_clientes (
    id UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
    perfil_id UUID REFERENCES public.perfiles(id) ON DELETE CASCADE,
    cliente TEXT NOT NULL,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    UNIQUE(perfil_id, cliente)
);

-- Habilitar RLS en estas tablas
ALTER TABLE public.acceso_proyectos ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.acceso_clientes ENABLE ROW LEVEL SECURITY;

-- Solo los administradores pueden gestionar accesos
CREATE POLICY "Admin gestiona accesos proyectos"
    ON public.acceso_proyectos FOR ALL
    USING (EXISTS (SELECT 1 FROM public.perfiles WHERE user_id = auth.uid() AND rol = 'administrador'));

CREATE POLICY "Admin gestiona accesos clientes"
    ON public.acceso_clientes FOR ALL
    USING (EXISTS (SELECT 1 FROM public.perfiles WHERE user_id = auth.uid() AND rol = 'administrador'));

-- Lectura para sus propios accesos
CREATE POLICY "Usuario ve sus accesos a proyectos"
    ON public.acceso_proyectos FOR SELECT
    USING (perfil_id IN (SELECT id FROM public.perfiles WHERE user_id = auth.uid()));

CREATE POLICY "Usuario ve sus accesos a clientes"
    ON public.acceso_clientes FOR SELECT
    USING (perfil_id IN (SELECT id FROM public.perfiles WHERE user_id = auth.uid()));

-- Opcional: Actualizar las Políticas de Proyectos (RLS) para que validen este nuevo esquema.
-- Para que no rompa el funcionamiento previo, simplemente agregamos la validación en la política existente de 'Consultores lectura proyectos' u otras:
-- Esto es meramente representativo, se recomienda ejecutar esto si desean que el Backend bloquee las peticiones de proyectos no asignados:

/*
DROP POLICY IF EXISTS "Consultores lectura proyectos" ON public.proyectos;
CREATE POLICY "Consultores lectura proyectos"
  ON public.proyectos FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM public.perfiles
      WHERE user_id = auth.uid() AND rol = 'administrador'
    )
    OR
    EXISTS (
       SELECT 1 FROM public.acceso_proyectos ap
       JOIN public.perfiles p ON p.id = ap.perfil_id
       WHERE p.user_id = auth.uid() AND ap.proyecto_id = proyectos.id
    )
    OR
    EXISTS (
       SELECT 1 FROM public.acceso_clientes ac
       JOIN public.perfiles p ON p.id = ac.perfil_id
       WHERE p.user_id = auth.uid() AND ac.cliente = proyectos.cliente
    )
  );
*/
