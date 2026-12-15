import { useState } from 'react'

export interface ConfirmModalState {
  open: boolean
  title: string
  message: string
  onConfirm: (() => void) | null
}

const CLOSED: ConfirmModalState = { open: false, title: '', message: '', onConfirm: null }

export function useModal() {
  const [modal, setModal] = useState<ConfirmModalState>(CLOSED)

  const confirm = (title: string, message: string, onConfirm: () => void) =>
    setModal({ open: true, title, message, onConfirm })

  const close = () => setModal(CLOSED)

  const execute = () => {
    modal.onConfirm?.()
    close()
  }

  return { modal, confirm, close, execute }
}
