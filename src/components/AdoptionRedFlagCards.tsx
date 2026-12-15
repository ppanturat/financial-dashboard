import { CircleAlert, CircleCheck, OctagonAlert, TriangleAlert } from 'lucide-react'
import type { ReactNode } from 'react'
import type { CheckResult, RedFlagResult } from '../lib/assessmentEngine'
// border-top accent only — border-left floats visibly in flex gaps between cards
const SEVERITY = {
  danger: {
    color: '#dc2626',
    bg: '#fef2f2',
    border: '#fca5a5',
    icon: OctagonAlert,
    badgeLabel: 'Critical Flag',
  },
  warning: {
    color: '#ea580c',
    bg: '#fff7ed',
    border: '#fdba74',
    icon: TriangleAlert,
    badgeLabel: 'Warning',
  },
  caution: {
    color: '#ca8a04',
    bg: '#fefce8',
    border: '#fde68a',
    icon: CircleAlert,
    badgeLabel: 'Caution',
  },
  pass: {
    color: '#16a34a',
    bg: '#f0fdf4',
    border: '#86efac',
    icon: CircleCheck,
    badgeLabel: 'Pass',
  },
}

interface AlertCardProps {
  severity: CheckResult['severity']
  title: string
  text: string
  children?: ReactNode
}

function AlertCard({ severity, title, text, children }: AlertCardProps) {
  const cfg = SEVERITY[severity] ?? SEVERITY.caution

  return (
    <div
      style={{
        background: cfg.bg,
        border: `1px solid ${cfg.border}`,
        borderTop: `3px solid ${cfg.color}`,
        borderRadius: 8,
        padding: '14px 16px',
        display: 'flex',
        flexDirection: 'column',
        gap: 10,
        boxSizing: 'border-box',
        height: '100%',
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
        <cfg.icon size={16} color={cfg.color} style={{ flexShrink: 0 }} aria-hidden="true" />
        <div style={{ flex: 1 }}>
          <span
            style={{
              fontSize: 'var(--fs-2xs)',
              fontWeight: 700,
              color: cfg.color,
              textTransform: 'uppercase',
              letterSpacing: '0.07em',
            }}
          >
            {cfg.badgeLabel}
          </span>
          <div
            style={{ fontSize: 'var(--fs-md)', fontWeight: 700, color: '#111', lineHeight: 1.3 }}
          >
            {title}
          </div>
        </div>
      </div>
      <p style={{ margin: 0, fontSize: 'var(--fs-md)', color: '#374151', lineHeight: 1.65 }}>
        {text}
      </p>
      {children}
    </div>
  )
}

export function AdoptionCheckCard({ result }: { result: CheckResult | null }) {
  if (!result) return null
  return <AlertCard severity={result.severity} title={result.title} text={result.text} />
}

function formatRunway(runway: number | null) {
  if (runway == null) return null
  return `${runway.toFixed(1)} years (${Math.round(runway * 12)} months)`
}

export function TerminalRedFlagCard({ result }: { result: RedFlagResult | null }) {
  if (!result) return null
  const runwayStr = result.runway != null ? formatRunway(result.runway) : null
  return (
    <AlertCard severity={result.severity} title={result.title} text={result.text}>
      {runwayStr && result.triggered && (
        <div
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: 8,
            background: 'rgba(0,0,0,0.05)',
            border: '1px solid rgba(0,0,0,0.08)',
            borderRadius: 6,
            padding: '5px 10px',
          }}
        >
          <span
            style={{
              fontSize: 'var(--fs-2xs)',
              color: '#6b6a65',
              fontWeight: 600,
              textTransform: 'uppercase',
              letterSpacing: '0.06em',
            }}
          >
            Cash Runway
          </span>
          <span
            style={{
              fontFamily: 'var(--font-body)',
              fontSize: 'var(--fs-sm)',
              fontWeight: 700,
              color: result.severity === 'danger' ? '#dc2626' : '#ca8a04',
            }}
          >
            {runwayStr}
          </span>
        </div>
      )}
    </AlertCard>
  )
}

interface AssessmentModulesABProps {
  adoption: CheckResult | null
  redFlag: RedFlagResult | null
}

export function AssessmentModulesAB({ adoption, redFlag }: AssessmentModulesABProps) {
  if (!adoption && !redFlag) return null
  return (
    <div
      style={{
        display: 'grid',
        gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))',
        gap: 10,
        alignItems: 'stretch',
      }}
    >
      {adoption && <AdoptionCheckCard result={adoption} />}
      {redFlag && <TerminalRedFlagCard result={redFlag} />}
    </div>
  )
}
