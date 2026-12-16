import { CircleAlert, CircleCheck, OctagonAlert, TriangleAlert } from 'lucide-react'
import type { ReactNode } from 'react'
import { CardInfo } from './CardInfo'
import type { CheckResult, RedFlagResult } from './assessmentEngine'
// border-top accent only — border-left floats visibly in flex gaps between cards
const SEVERITY = {
  danger: {
    color: 'var(--red)',
    bg: 'var(--red-bg)',
    border: 'var(--red-border-strong)',
    icon: OctagonAlert,
    badgeLabel: 'Critical Flag',
  },
  warning: {
    color: 'var(--orange)',
    bg: 'var(--orange-bg)',
    border: 'var(--orange-border)',
    icon: TriangleAlert,
    badgeLabel: 'Warning',
  },
  caution: {
    color: 'var(--yellow)',
    bg: 'var(--yellow-bg)',
    border: 'var(--yellow-border-strong)',
    icon: CircleAlert,
    badgeLabel: 'Caution',
  },
  pass: {
    color: 'var(--green)',
    bg: 'var(--green-bg)',
    border: 'var(--green-border-strong)',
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
            style={{
              fontSize: 'var(--fs-md)',
              fontWeight: 700,
              color: 'var(--ink)',
              lineHeight: 1.3,
            }}
          >
            {title}
          </div>
        </div>
      </div>
      <p style={{ margin: 0, fontSize: 'var(--fs-md)', color: 'var(--text-2)', lineHeight: 1.65 }}>
        {text}
      </p>
      {children}
    </div>
  )
}

export function AdoptionCheckCard({ result }: { result: CheckResult | null }) {
  if (!result) return null
  return (
    <AlertCard severity={result.severity} title={result.title} text={result.text}>
      <CardInfo id="adoption" />
    </AlertCard>
  )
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
            background: 'var(--shade-5)',
            border: '1px solid var(--shade-8)',
            borderRadius: 6,
            padding: '5px 10px',
          }}
        >
          <span
            style={{
              fontSize: 'var(--fs-2xs)',
              color: 'var(--text-3)',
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
              color: result.severity === 'danger' ? 'var(--red)' : 'var(--yellow)',
            }}
          >
            {runwayStr}
          </span>
        </div>
      )}
      <CardInfo id="redFlag" />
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
