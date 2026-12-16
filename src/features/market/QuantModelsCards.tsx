// Altman Z-Score / Piotroski F-Score / Beneish M-Score — standalone quant
// model cards. Deliberately kept OUT of the RuleBasedAssessmentCard /
// MetricsSummaryCard 0-100 weighted score (see the note at the top of
// assessmentEngine.js's "module D" section) since these are categorical
// academic composite models, not continuous metrics on the same scale.
//
// border-top accent only — border-left floats visibly in flex gaps between
// cards (same convention as AdoptionRedFlagCards.tsx / ValuationBadge.tsx).
import {
  calculateAltmanZScore,
  calculatePiotroskiFScore,
  calculateBeneishMScore,
} from './assessmentEngine'
import { CardInfo } from './CardInfo'
import type { ReactNode } from 'react'
import { Check, X } from 'lucide-react'
import type { PiotroskiTest } from './assessmentEngine'
import type { AltmanInputs, BeneishInputs, PiotroskiInputs } from '../../types/api'
import { alpha, themeColor } from '../../lib/theme'

interface QuantCardProps {
  badge: string
  title: string
  color: string
  mainValue: string
  mainLabel: string
  text: string
  footnote: string
  info?: ReactNode
}

function QuantCard({
  badge,
  title,
  color: rawColor,
  mainValue,
  mainLabel,
  text,
  footnote,
  info,
}: QuantCardProps) {
  const color = themeColor(rawColor)
  return (
    <div
      style={{
        background: alpha(color, '0d'),
        border: `1px solid ${alpha(color, '33')}`,
        borderTop: `3px solid ${color}`,
        borderRadius: 8,
        padding: '14px 16px',
        display: 'flex',
        flexDirection: 'column',
        gap: 10,
        boxSizing: 'border-box',
        height: '100%',
      }}
    >
      <div>
        <span
          style={{
            fontSize: 'var(--fs-2xs)',
            fontWeight: 700,
            color,
            textTransform: 'uppercase',
            letterSpacing: '0.07em',
          }}
        >
          {badge}
        </span>
        <div
          style={{
            fontSize: 'var(--fs-md)',
            fontWeight: 700,
            color: 'var(--ink)',
            lineHeight: 1.3,
            marginTop: 2,
          }}
        >
          {title}
        </div>
      </div>

      <div style={{ display: 'flex', alignItems: 'baseline', gap: 10 }}>
        <span
          style={{
            fontFamily: 'var(--font-body)',
            fontSize: 'var(--fs-2xl)',
            fontWeight: 800,
            color,
          }}
        >
          {mainValue}
        </span>
        <span
          style={{
            fontSize: 'var(--fs-xs)',
            fontWeight: 700,
            color,
            background: alpha(color, '18'),
            border: `1px solid ${alpha(color, '44')}`,
            borderRadius: 24,
            padding: '3px 10px',
          }}
        >
          {mainLabel}
        </span>
      </div>

      <p style={{ margin: 0, fontSize: 'var(--fs-sm)', color: 'var(--text-2)', lineHeight: 1.6 }}>
        {text}
      </p>
      {footnote && (
        <p
          style={{
            margin: 0,
            fontSize: 'var(--fs-xs)',
            color: 'var(--text-3)',
            fontStyle: 'italic',
            lineHeight: 1.5,
          }}
        >
          {footnote}
        </p>
      )}
      {info}
    </div>
  )
}

function PiotroskiTestList({ tests }: { tests: PiotroskiTest[] }) {
  return (
    <div
      style={{
        display: 'grid',
        gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))',
        gap: '3px 10px',
        marginTop: -4,
      }}
    >
      {tests.map((t) => (
        <div
          key={t.key}
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 5,
            fontSize: 'var(--fs-xs)',
            color: t.pass ? 'var(--green-text)' : 'var(--gray-light)',
          }}
        >
          <span style={{ display: 'inline-flex' }}>
            {t.pass ? <Check size={12} aria-hidden="true" /> : <X size={12} aria-hidden="true" />}
          </span>
          <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
            {t.label}
          </span>
        </div>
      ))}
    </div>
  )
}

interface QuantModelsCardsProps {
  altmanInputs: AltmanInputs | null
  piotroskiInputs: PiotroskiInputs | null
  beneishInputs: BeneishInputs | null
  isEtf: boolean
  loading: boolean
}

export function QuantModelsCards({
  altmanInputs,
  piotroskiInputs,
  beneishInputs,
  isEtf,
  loading,
}: QuantModelsCardsProps) {
  if (isEtf || loading) return null

  const z = calculateAltmanZScore(altmanInputs)
  const f = calculatePiotroskiFScore(piotroskiInputs)
  const m = calculateBeneishMScore(beneishInputs)

  // if none of the three could be computed (missing statement data for this
  // ticker), don't render an empty section
  if (!z && !f && !m) return null

  return (
    <div>
      <div className="section-header" style={{ marginBottom: 12 }}>
        <span className="section-title" style={{ fontSize: 'var(--fs-md)' }}>
          Quant Models
        </span>
        <span style={{ fontSize: 'var(--fs-sm)', color: 'var(--faint)', fontStyle: 'italic' }}>
          Altman Z · Piotroski F · Beneish M
        </span>
      </div>

      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))',
          gap: 10,
          alignItems: 'stretch',
        }}
      >
        {z && (
          <QuantCard
            badge="Altman Z-Score"
            title="Bankruptcy / Distress Risk"
            color={z.color}
            mainValue={z.score.toFixed(2)}
            mainLabel={z.label}
            text={z.text}
            footnote="Z > 2.99 Safe · 1.81–2.99 Grey · < 1.81 Distress"
            info={<CardInfo id="altman" />}
          />
        )}

        {f && (
          <QuantCard
            badge="Piotroski F-Score"
            title="Fundamental Strength (YoY)"
            color={f.color}
            mainValue={`${f.score} / 9`}
            mainLabel={f.tier}
            text={f.text}
            footnote="8–9 Strong · 4–5 Average · 0–2 Weak"
            info={<CardInfo id="piotroski" />}
          />
        )}

        {m && (
          <QuantCard
            badge="Beneish M-Score"
            title="Earnings Manipulation Risk"
            color={m.color}
            mainValue={m.score.toFixed(2)}
            mainLabel={m.flagged ? 'Flagged' : 'Clean'}
            text={m.text}
            footnote="M > -1.78 statistically flags elevated manipulation risk"
            info={<CardInfo id="beneish" />}
          />
        )}
      </div>

      {f && (
        <div
          style={{
            marginTop: 10,
            background: alpha(f.color, '0d'),
            border: `1px solid ${alpha(f.color, '33')}`,
            borderRadius: 8,
            padding: '12px 16px',
          }}
        >
          <div
            style={{
              fontSize: 'var(--fs-2xs)',
              fontWeight: 700,
              color: themeColor(f.color),
              textTransform: 'uppercase',
              letterSpacing: '0.07em',
              marginBottom: 8,
            }}
          >
            Piotroski Test Breakdown
          </div>
          <PiotroskiTestList tests={f.tests} />
        </div>
      )}
    </div>
  )
}
