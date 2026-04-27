import { useState, useEffect } from 'react';
import { supabase } from '../../lib/supabase';
import { ShieldAlert, ShieldCheck, Factory, FolderKanban, Loader2, Save } from 'lucide-react';
import type { Perfil, Proyecto } from '../../types';
import toast from 'react-hot-toast';
import Modal from '../../components/ui/Modal';

export default function UsuariosPage() {
  const [usuarios, setUsuarios] = useState<Perfil[]>([]);
  const [proyectos, setProyectos] = useState<Proyecto[]>([]);
  const [clientesUnicos, setClientesUnicos] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);

  // States for configuring a user
  const [selectedUser, setSelectedUser] = useState<Perfil | null>(null);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [saving, setSaving] = useState(false);

  const [rolLocal, setRolLocal] = useState<string>('');
  const [accesosProyecto, setAccesosProyecto] = useState<string[]>([]);
  const [accesosCliente, setAccesosCliente] = useState<string[]>([]);

  useEffect(() => {
    fetchData();
  }, []);

  const fetchData = async () => {
    setLoading(true);
    try {
      // 1. Fetch Users
      const { data: perfilesData, error: errPerf } = await supabase.from('perfiles').select('*').order('created_at', { ascending: false });
      if (errPerf) throw errPerf;
      
      // 2. Fetch Projects
      const { data: proyData, error: errProy } = await supabase.from('proyectos').select('*').order('nombre');
      if (errProy) throw errProy;

      // Extraer clientes únicos
      const clientes = Array.from(new Set(proyData?.map(p => p.cliente).filter(Boolean))) as string[];

      setUsuarios(perfilesData || []);
      setProyectos(proyData || []);
      setClientesUnicos(clientes);

    } catch (error: any) {
      toast.error('Error cargando base de datos: ' + error.message);
    } finally {
      setLoading(false);
    }
  };

  const handleEditUser = async (user: Perfil) => {
    setSelectedUser(user);
    setRolLocal(user.rol);
    
    // Default fallback to empty when loading
    setAccesosProyecto([]);
    setAccesosCliente([]);
    
    setIsModalOpen(true);

    try {
      // Intentar cargar asignaciones existentes si la migración ya se aplicó
      const { data: proyAccess } = await supabase.from('acceso_proyectos').select('proyecto_id').eq('perfil_id', user.id);
      if (proyAccess) setAccesosProyecto(proyAccess.map(pa => pa.proyecto_id));

      const { data: cliAccess } = await supabase.from('acceso_clientes').select('cliente').eq('perfil_id', user.id);
      if (cliAccess) setAccesosCliente(cliAccess.map(ca => ca.cliente));
    } catch {
       // Tablas podrían no existir aún si el admin no ha corrido la migración 002
    }
  };

  const toggleProyecto = (id: string) => {
     if (accesosProyecto.includes(id)) {
        setAccesosProyecto(accesosProyecto.filter(pId => pId !== id));
     } else {
        setAccesosProyecto([...accesosProyecto, id]);
     }
  };

  const toggleCliente = (cliente: string) => {
    if (accesosCliente.includes(cliente)) {
       setAccesosCliente(accesosCliente.filter(c => c !== cliente));
    } else {
       setAccesosCliente([...accesosCliente, cliente]);
    }
  };

  const handleSavePermisos = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedUser) return;
    setSaving(true);

    try {
      // 1. Actualizar Rol Base
      if (rolLocal !== selectedUser.rol) {
         const { error: errRol } = await supabase.from('perfiles').update({ rol: rolLocal }).eq('id', selectedUser.id);
         if (errRol) throw errRol;
      }

      // Si el usuario es administrador, por defecto puede ver todo (la base de datos normalmente lo maneja)
      // Pero igual guardamos sus asignaciones para mayor trazabilidad

      // 2. Sincronizar Proyectos
      // Borrar anteriores
      await supabase.from('acceso_proyectos').delete().eq('perfil_id', selectedUser.id);
      if (accesosProyecto.length > 0) {
         const payloadP = accesosProyecto.map(pid => ({ perfil_id: selectedUser.id, proyecto_id: pid }));
         const { error: errP } = await supabase.from('acceso_proyectos').insert(payloadP);
         if (errP) console.warn("Asegúrate de correr la migración 002 en Supabase SQL Editor:", errP);
      }

      // 3. Sincronizar Clientes / Plantas
      await supabase.from('acceso_clientes').delete().eq('perfil_id', selectedUser.id);
      if (accesosCliente.length > 0) {
         const payloadC = accesosCliente.map(cli => ({ perfil_id: selectedUser.id, cliente: cli }));
         const { error: errC } = await supabase.from('acceso_clientes').insert(payloadC);
         if (errC) console.warn("Asegúrate de correr la migración 002 en Supabase SQL Editor:", errC);
      }

      toast.success(`Permisos de ${selectedUser.nombre_completo} actualizados`);
      setIsModalOpen(false);
      fetchData(); // Refrescar

    } catch (error: any) {
       toast.error('Error al guardar permisos. Verifica que la migración SQL 002 esté aplicada.');
    } finally {
       setSaving(false);
    }
  };

  return (
    <div>
      <div className="page-header" style={{ marginBottom: 'var(--space-6)' }}>
        <div>
          <h1 className="page-title">Gestión de Usuarios y Permisos</h1>
          <p className="page-description">Configura niveles de acceso, clientes interactuables y proyectos específicos.</p>
        </div>
      </div>

      <div className="card" style={{ padding: 0, overflow: 'hidden' }}>
         {loading ? (
           <div style={{ padding: 'var(--space-12)', textAlign: 'center' }}>
             <Loader2 className="lucide-spin text-muted" size={32} style={{ margin: '0 auto' }} />
           </div>
         ) : (
           <div className="table-responsive">
              <table className="table">
                 <thead>
                    <tr>
                       <th>Nombre / Usuario</th>
                       <th>Rol</th>
                       <th>Proyectos Accedidos</th>
                       <th>Clientes / Plantas</th>
                       <th className="text-right">Ajustes</th>
                    </tr>
                 </thead>
                 <tbody>
                    {usuarios.map(u => (
                       <tr key={u.id}>
                          <td>
                             <div style={{ fontWeight: 600 }}>{u.nombre_completo}</div>
                             <div className="text-muted" style={{ fontSize: '0.8rem' }}>ID: {u.id.split('-')[0]}...</div>
                          </td>
                          <td>
                             <span className={`badge ${u.rol === 'administrador' ? 'badge-primary' : u.rol === 'supervisor' ? 'badge-warning' : 'badge-success'}`}>
                                <ShieldCheck size={12} style={{ marginRight: 4 }} />
                                {u.rol}
                             </span>
                          </td>
                          <td className="text-muted" style={{ fontSize: '0.85rem' }}>
                             {u.rol === 'administrador' ? 'Todos (Global)' : 'Requiere Asignación Personalizada'}
                          </td>
                          <td className="text-muted" style={{ fontSize: '0.85rem' }}>
                             {u.rol === 'administrador' ? 'Todos los Clientes' : 'Requiere Asignación Personalizada'}
                          </td>
                          <td className="text-right">
                             <button className="btn btn-outline btn-sm" onClick={() => handleEditUser(u)}>
                               Configurar Permisos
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
        title={`Matriz de Accesos: ${selectedUser?.nombre_completo}`}
      >
         <form onSubmit={handleSavePermisos} style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-5)' }}>
            
            <div className="form-group" style={{ padding: 'var(--space-3)', background: 'var(--bg-secondary)', borderRadius: 'var(--radius-md)' }}>
               <label className="form-label required">Tipo de Licencia (Rol Maestro)</label>
               <select className="form-select" value={rolLocal} onChange={e => setRolLocal(e.target.value)}>
                   <option value="administrador">Administrador (Acceso Total Global)</option>
                   <option value="supervisor">Supervisor / Residente (Puede crear reportes y editar limitadamente)</option>
                   <option value="consultor">Consultor / Interventor (Solo Visualización General)</option>
               </select>
               {rolLocal === 'administrador' && (
                  <div style={{ marginTop: 8, fontSize: '0.8rem', color: 'var(--color-primary-600)', display: 'flex', gap: 6 }}>
                     <ShieldAlert size={14} /> Los administradores omiten los bloqueos por planta o proyecto. Pueden verlo todo por defecto.
                  </div>
               )}
            </div>

            <div style={{ display: 'flex', gap: 'var(--space-4)', flexWrap: 'wrap' }}>
                
                {/* Permisos por Planta / Cliente */}
                <div style={{ flex: '1 1 250px' }}>
                   <label className="form-label mb-2" style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                      <Factory size={16} className="text-muted" /> Permisos por Planta / Cliente
                   </label>
                   <p className="form-hint" style={{ marginBottom: 'var(--space-3)' }}>
                      Si seleccionas un cliente, el usuario verá *todos* los proyectos futuros asociados a este cliente.
                   </p>
                   <div style={{ display: 'flex', flexDirection: 'column', gap: 8, maxHeight: 200, overflowY: 'auto', padding: 'var(--space-3)', border: '1px solid var(--border-color)', borderRadius: 'var(--radius-md)' }}>
                       {clientesUnicos.length === 0 && <div className="text-muted text-sm">No hay clientes creados.</div>}
                       {clientesUnicos.map(cliente => (
                           <label key={cliente} style={{ display: 'flex', alignItems: 'center', gap: 8, cursor: 'pointer', fontSize: '0.875rem' }}>
                               <input 
                                 type="checkbox" 
                                 checked={accesosCliente.includes(cliente)}
                                 onChange={() => toggleCliente(cliente)}
                               />
                               {cliente}
                           </label>
                       ))}
                   </div>
                </div>

                {/* Permisos por Proyecto Específico */}
                <div style={{ flex: '1 1 250px' }}>
                   <label className="form-label mb-2" style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                      <FolderKanban size={16} className="text-muted" /> Permisos por Proyecto Directo
                   </label>
                   <p className="form-hint" style={{ marginBottom: 'var(--space-3)' }}>
                      Asigna acceso selectivo a proyectos individuales independientemente del cliente.
                   </p>
                   <div style={{ display: 'flex', flexDirection: 'column', gap: 8, maxHeight: 200, overflowY: 'auto', padding: 'var(--space-3)', border: '1px solid var(--border-color)', borderRadius: 'var(--radius-md)' }}>
                       {proyectos.length === 0 && <div className="text-muted text-sm">No hay proyectos creados.</div>}
                       {proyectos.map(proyecto => (
                           <label key={proyecto.id} style={{ display: 'flex', alignItems: 'center', gap: 8, cursor: 'pointer', fontSize: '0.875rem' }}>
                               <input 
                                 type="checkbox" 
                                 checked={accesosProyecto.includes(proyecto.id)}
                                 onChange={() => toggleProyecto(proyecto.id)}
                               />
                               <span style={{ flex: 1, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{proyecto.nombre}</span>
                               <span className="badge badge-gray" style={{ fontSize: '0.65rem' }}>{proyecto.cliente}</span>
                           </label>
                       ))}
                   </div>
                </div>

            </div>

            <div className="modal-actions" style={{ marginTop: 'var(--space-4)' }}>
               <button type="button" className="btn btn-outline" onClick={() => setIsModalOpen(false)}>Cancelar</button>
               <button type="submit" className="btn btn-primary" disabled={saving}>
                  {saving ? <Loader2 size={16} className="lucide-spin" /> : <Save size={16} />}
                  Guardar Permisos
               </button>
            </div>
         </form>
      </Modal>
    </div>
  );
}
