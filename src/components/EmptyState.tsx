import { Inbox } from 'lucide-react'
export function EmptyState({ loading }: { loading?: boolean }) {
  if (loading)
    return (
      <div className="empty-state">
        <span className="spinner" /> Loading workspace...
      </div>
    )
  return (
    <div className="empty-state">
      <Inbox className="empty-icon" size={32} aria-hidden="true" />
      <h3>Your Workspace is Empty</h3>
      <p>Create a folder under Market Folders, then search for a ticker above to get started.</p>
    </div>
  )
}
