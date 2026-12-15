import type { ConfirmModalState } from '../hooks/useModal'

interface ConfirmModalProps {
  modal: ConfirmModalState
  onClose: () => void
  onExecute: () => void
}

export function ConfirmModal({ modal, onClose, onExecute }: ConfirmModalProps) {
  if (!modal.open) return null
  return (
    <div className="modal-overlay">
      <div className="modal">
        <h3>{modal.title}</h3>
        <p>{modal.message}</p>
        <div className="modal-actions">
          <button className="btn-text" onClick={onClose}>
            Cancel
          </button>
          <button className="btn-primary btn-danger" onClick={onExecute}>
            Confirm
          </button>
        </div>
      </div>
    </div>
  )
}
