import { useState } from 'react'
import type { Session } from '@supabase/supabase-js'
import type { Timeframe } from '../../types/api'
import { useStockData } from './useStockData'
import { PriceRow } from './PriceRow'
import { PriceAlerts } from '../notifications/PriceAlerts'
import { StockChart } from './StockChart'
import { MetricsGrid } from './MetricsGrid'
import { MetricsSummaryCard } from './MetricsSummaryCard'
import { RuleBasedAssessmentCard } from './RuleBasedAssessmentCard'
import { EmptyState } from '../../components/ui/EmptyState'
import { StockNewsFeed } from './StockNewsFeed'
import { ValuationBadge } from './ValuationBadge'
import { AssessmentModulesAB } from './AdoptionRedFlagCards'
import { TechnicalSignalCard } from './TechnicalSignalCard'
import { QuantModelsCards } from './QuantModelsCards'
import { runAdoptionCheck, runTerminalRedFlagSweep } from './assessmentEngine'
import { MarketSection, SectionNav, type SectionLink } from './MarketSections'

interface MarketPageProps {
  activeTicker: string
  foldersLoading: boolean
  session: Session | null
}

export function MarketPage({ activeTicker, foldersLoading, session }: MarketPageProps) {
  const [timeframe, setTimeframe] = useState<Timeframe>('1M')
  const [profileOpen, setProfileOpen] = useState(false)
  const stock = useStockData(activeTicker, timeframe)
  const isEtf = stock.quoteType === 'ETF'

  const adoptionResult = !isEtf && stock.metrics ? runAdoptionCheck(stock.metrics) : null
  const redFlagResult = !isEtf && stock.metrics ? runTerminalRedFlagSweep(stock.metrics) : null

  if (!activeTicker) return <EmptyState loading={foldersLoading} />

  // ETFs have no valuation, technical or risk-model cards
  const sections: SectionLink[] = [
    { id: 'overview', label: 'Overview' },
    { id: 'metrics', label: isEtf ? 'Holdings' : 'Key metrics' },
    { id: 'assessment', label: 'Assessment' },
    ...(isEtf
      ? []
      : [
          { id: 'signals', label: 'Valuation & technicals' },
          { id: 'risk', label: 'Risk & quant models' },
        ]),
    { id: 'news', label: 'News' },
  ]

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

      <SectionNav sections={sections} />

      <MarketSection id="overview">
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
      </MarketSection>

      <MarketSection id="metrics">
        <MetricsGrid metrics={stock.metrics} isEtf={isEtf} loading={stock.loadingData} />
      </MarketSection>

      {/* the headline 0-100 score first, then the bull/bear case behind it */}
      <MarketSection
        id="assessment"
        title="Assessment"
        lens={isEtf ? undefined : 'Headline · Fundamentals'}
        subtitle={
          isEtf
            ? 'Cost, concentration and diversification of the fund'
            : 'The 0–100 score sums up the key metrics above, rated by the same rules as their colours'
        }
      >
        <MetricsSummaryCard
          metrics={stock.metrics}
          ticker={activeTicker}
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
      </MarketSection>

      {!isEtf && (
        <MarketSection
          id="signals"
          title="Valuation & technicals"
          lens="Price & momentum"
          subtitle="Looks at the price, not the business, so it can disagree with the score"
          columns
        >
          <ValuationBadge ticker={activeTicker} />
          <TechnicalSignalCard ticker={activeTicker} isEtf={isEtf} />
        </MarketSection>
      )}

      {!isEtf && (
        <MarketSection
          id="risk"
          title="Risk & quant models"
          lens="Separate models"
          subtitle="Each uses its own rules and is not part of the score, so it can disagree with it"
        >
          <AssessmentModulesAB adoption={adoptionResult} redFlag={redFlagResult} />
          {/* Altman Z / Piotroski F / Beneish M: standalone, not blended into
              the 0-100 weighted score (see assessmentEngine.ts) */}
          <QuantModelsCards
            altmanInputs={stock.altmanInputs}
            piotroskiInputs={stock.piotroskiInputs}
            beneishInputs={stock.beneishInputs}
            isEtf={isEtf}
            loading={stock.loadingData}
          />
        </MarketSection>
      )}

      <MarketSection id="news">
        <StockNewsFeed ticker={activeTicker} />
      </MarketSection>
    </>
  )
}
