import { useState } from 'react'
import type { Session } from '@supabase/supabase-js'
import type { Timeframe } from '../types/api'
import { useStockData } from '../hooks/useStockData'
import { PriceRow } from '../components/PriceRow'
import { PriceAlerts } from '../components/PriceAlerts'
import { StockChart } from '../components/StockChart'
import { MetricsGrid } from '../components/MetricsGrid'
import { MetricsSummaryCard } from '../components/MetricsSummaryCard'
import { RuleBasedAssessmentCard } from '../components/RuleBasedAssessmentCard'
import { EmptyState } from '../components/EmptyState'
import { StockNewsFeed } from '../components/StockNewsFeed'
import { ValuationBadge } from '../components/ValuationBadge'
import { AssessmentModulesAB } from '../components/AdoptionRedFlagCards'
import { TechnicalSignalCard } from '../components/TechnicalSignalCard'
import { QuantModelsCards } from '../components/QuantModelsCards'
import { runAdoptionCheck, runTerminalRedFlagSweep } from '../lib/assessmentEngine'

interface MarketViewProps {
  activeTicker: string
  foldersLoading: boolean
  session: Session | null
}

export function MarketView({ activeTicker, foldersLoading, session }: MarketViewProps) {
  const [timeframe, setTimeframe] = useState<Timeframe>('1M')
  const [profileOpen, setProfileOpen] = useState(false)
  const stock = useStockData(activeTicker, timeframe)
  const isEtf = stock.quoteType === 'ETF'

  const adoptionResult = !isEtf && stock.metrics ? runAdoptionCheck(stock.metrics) : null
  const redFlagResult = !isEtf && stock.metrics ? runTerminalRedFlagSweep(stock.metrics) : null

  if (!activeTicker) return <EmptyState loading={foldersLoading} />

  return (
    <>
      <PriceRow
        ticker={activeTicker}
        isEtf={isEtf}
        currentPrice={stock.currentPrice}
        priceChange={stock.priceChange}
        timeframe={timeframe}
        onTimeframeChange={setTimeframe}
      />

      <PriceAlerts ticker={activeTicker} currentPrice={stock.currentPrice} session={session} />

      <StockChart
        chartData={stock.chartData}
        graphColor={stock.graphColor}
        timeframe={timeframe}
        loading={stock.loadingData}
      />

      {stock.description && (
        <div className="desc-card">
          <button
            onClick={() => setProfileOpen((o) => !o)}
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              width: '100%',
              background: 'none',
              border: 'none',
              cursor: 'pointer',
              padding: 0,
              textAlign: 'left',
            }}
          >
            <h3 className="desc-title" style={{ margin: 0 }}>
              Company Profile
            </h3>
            <span
              style={{
                fontSize: 'var(--fs-md)',
                color: 'var(--faint)',
                transform: profileOpen ? 'rotate(180deg)' : 'rotate(0deg)',
                transition: 'transform .2s',
                display: 'inline-block',
                lineHeight: 1,
                paddingLeft: 8,
              }}
            >
              ▼
            </span>
          </button>
          <p
            className="desc-text"
            style={{
              marginTop: 10,
              marginBottom: 0,
              display: profileOpen ? 'block' : '-webkit-box',
              WebkitLineClamp: profileOpen ? undefined : 2,
              WebkitBoxOrient: profileOpen ? undefined : 'vertical',
              overflow: profileOpen ? 'visible' : 'hidden',
              color: profileOpen ? 'inherit' : 'var(--muted)',
            }}
          >
            {stock.description}
          </p>
        </div>
      )}

      <MetricsGrid metrics={stock.metrics} isEtf={isEtf} loading={stock.loadingData} />

      <MetricsSummaryCard
        metrics={stock.metrics}
        ticker={activeTicker}
        isEtf={isEtf}
        loading={stock.loadingData}
      />

      {!isEtf && <ValuationBadge ticker={activeTicker} />}
      {!isEtf && <TechnicalSignalCard ticker={activeTicker} isEtf={isEtf} />}

      <AssessmentModulesAB adoption={adoptionResult} redFlag={redFlagResult} />

      {/* Altman Z / Piotroski F / Beneish M — standalone, not blended into
          the 0-100 weighted score above (see assessmentEngine.js) */}
      <QuantModelsCards
        altmanInputs={stock.altmanInputs}
        piotroskiInputs={stock.piotroskiInputs}
        beneishInputs={stock.beneishInputs}
        isEtf={isEtf}
        loading={stock.loadingData}
      />

      <RuleBasedAssessmentCard
        ticker={activeTicker}
        metrics={stock.metrics}
        isEtf={isEtf}
        etfHoldings={stock.etfHoldings}
        loading={stock.loadingData}
      />

      <StockNewsFeed ticker={activeTicker} />
    </>
  )
}
