import { ChartNoAxesCombined } from 'lucide-react'

/** app mark: a chart icon in a rounded square, used in the sidebar and on the auth pages */
export function Logo({ className = '' }: { className?: string }) {
  return (
    <span className={`logo-mark ${className}`} aria-hidden="true">
      <ChartNoAxesCombined size="60%" strokeWidth={2.25} />
    </span>
  )
}
