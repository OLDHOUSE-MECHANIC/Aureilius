import React from 'react'
import { Check, Info, TriangleAlert } from 'lucide-react'
import { useApp } from '../state/AppContext'

const ICONS = { success: Check, error: TriangleAlert, info: Info }

export default function Toasts() {
  const { toasts } = useApp()
  if (!toasts.length) return null
  return (
    <div className="toast-stack" role="status" aria-live="polite">
      {toasts.map((toast) => {
        const Icon = ICONS[toast.kind] || Info
        return (
          <div key={toast.id} className={`toast toast-${toast.kind}`}>
            <Icon size={16} />
            <span>{toast.message}</span>
          </div>
        )
      })}
    </div>
  )
}
