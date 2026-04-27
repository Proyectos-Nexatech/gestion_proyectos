import type { ReactNode } from 'react';
import { X } from 'lucide-react';

interface ModalProps {
  title: string;
  isOpen: boolean;
  onClose: () => void;
  children: ReactNode;
  size?: 'md' | 'lg' | 'xl';
}

export default function Modal({ title, isOpen, onClose, children, size = 'md' }: ModalProps) {
  if (!isOpen) return null;

  return (
    <div className="modal-overlay" onClick={(e) => {
      // Evitar que al dar click dentro del modal se cierre
      if (e.target === e.currentTarget) onClose();
    }}>
      <div className={`modal modal-${size}`}>
        <div className="modal-header">
          <h2 style={{ fontSize: '1.125rem', fontWeight: 600 }}>{title}</h2>
          <button onClick={onClose} className="btn-icon btn-ghost" style={{ borderRadius: 'var(--radius-full)' }}>
            <X size={20} />
          </button>
        </div>
        <div className="modal-body">
          {children}
        </div>
      </div>
    </div>
  );
}
