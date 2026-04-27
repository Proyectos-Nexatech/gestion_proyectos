import { useState } from 'react';
import toast from 'react-hot-toast';
import Modal from '../../components/ui/Modal';
import { supabase } from '../../lib/supabase';
import { useAuth } from '../auth/AuthContext';
import { Loader2 } from 'lucide-react';

interface ProyectosFormProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
  proyectoAEditar?: any; // Para futura edición
}

export default function ProyectosForm({ isOpen, onClose, onSuccess, proyectoAEditar }: ProyectosFormProps) {
  const { perfil } = useAuth();
  const [loading, setLoading] = useState(false);
  const [formData, setFormData] = useState({
    nombre: '',
    cliente: '',
    centro_costos: '',
    fecha_inicio: '',
    fecha_fin: '',
    descripcion: '',
    estado: 'planificacion'
  });

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);

    try {
      if (new Date(formData.fecha_fin) < new Date(formData.fecha_inicio)) {
        throw new Error('La fecha de fin no puede ser menor a la fecha de inicio');
      }

      const payload = {
        ...formData,
        responsable_id: perfil?.id,
      };

      const { error } = await supabase.from('proyectos').insert([payload]);

      if (error) throw error;

      toast.success('Proyecto creado con éxito');
      onSuccess();
      onClose();
    } catch (error: any) {
      toast.error(error.message || 'Error al guardar el proyecto');
    } finally {
      setLoading(false);
    }
  };

  return (
    <Modal title={proyectoAEditar ? 'Editar Proyecto' : 'Nuevo Proyecto'} isOpen={isOpen} onClose={onClose} size="lg">
      <form onSubmit={handleSubmit} id="proyecto-form" style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-4)' }}>
        <div className="form-group">
          <label className="form-label required">Nombre del Proyecto</label>
          <input
            type="text"
            className="form-input"
            value={formData.nombre}
            onChange={e => setFormData({ ...formData, nombre: e.target.value })}
            required
            placeholder="Ej: Mantenimiento Planta Norte"
          />
        </div>

        <div className="form-grid">
          <div className="form-group">
            <label className="form-label required">Cliente</label>
            <input
              type="text"
              className="form-input"
              value={formData.cliente}
              onChange={e => setFormData({ ...formData, cliente: e.target.value })}
              required
              placeholder="Nombre del cliente"
            />
          </div>
          <div className="form-group">
            <label className="form-label">Centro de Costos</label>
            <input
              type="text"
              className="form-input"
              value={formData.centro_costos}
              onChange={e => setFormData({ ...formData, centro_costos: e.target.value })}
              placeholder="Ej: CC-10294"
            />
          </div>
        </div>

        <div className="form-grid">
          <div className="form-group">
            <label className="form-label required">Fecha de Inicio</label>
            <input
              type="date"
              className="form-input"
              value={formData.fecha_inicio}
              onChange={e => setFormData({ ...formData, fecha_inicio: e.target.value })}
              required
            />
          </div>
          <div className="form-group">
            <label className="form-label required">Fecha de Fin (Estimada)</label>
            <input
              type="date"
              className="form-input"
              value={formData.fecha_fin}
              onChange={e => setFormData({ ...formData, fecha_fin: e.target.value })}
              required
            />
          </div>
        </div>

        <div className="form-group">
          <label className="form-label required">Estado Inicial</label>
          <select
            className="form-select"
            value={formData.estado}
            onChange={e => setFormData({ ...formData, estado: e.target.value })}
            required
          >
            <option value="planificacion">Planificación</option>
            <option value="ejecucion">En Ejecución</option>
          </select>
        </div>

        <div className="form-group">
          <label className="form-label">Descripción o Notas</label>
          <textarea
            className="form-textarea"
            value={formData.descripcion}
            onChange={e => setFormData({ ...formData, descripcion: e.target.value })}
            placeholder="Detalles adicionales del proyecto..."
            style={{ minHeight: 80 }}
          />
        </div>

        <div className="modal-footer" style={{ margin: 'var(--space-2) -var(--space-6) -var(--space-6)', marginTop: 0 }}>
          <button type="button" className="btn btn-ghost" onClick={onClose} disabled={loading}>
            Cancelar
          </button>
          <button type="submit" className="btn btn-primary" disabled={loading}>
            {loading ? <><Loader2 size={16} className="lucide-spin" /> Guardando...</> : 'Guardar Proyecto'}
          </button>
        </div>
      </form>
    </Modal>
  );
}
