import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from 'recharts'
import { formatXAxis, formatTooltipLabel } from '../../lib/formatters'
import { CHART_COLORS, useChartColors } from '../../lib/theme'

import type { ChartPoint, Timeframe } from '../../types/api'

interface StockChartProps {
  chartData: ChartPoint[]
  graphColor: string
  timeframe: Timeframe
  loading: boolean
}

export function StockChart({ chartData, graphColor, timeframe, loading }: StockChartProps) {
  const c = useChartColors()
  // useStockData picks the light-theme up/down color; swap in this theme's
  const lineColor = graphColor === CHART_COLORS.light.down ? c.down : c.up
  if (loading)
    return (
      <div className="chart-card">
        <div className="chart-empty">
          <span className="spinner" /> Fetching Market Data...
        </div>
      </div>
    )

  if (!chartData.length)
    return (
      <div className="chart-card">
        <div className="chart-empty">No Data Available</div>
      </div>
    )

  return (
    <div className="chart-card">
      <ResponsiveContainer width="100%" height={260}>
        <LineChart data={chartData} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
          <CartesianGrid strokeDasharray="2 4" vertical={false} stroke={c.grid} />
          <XAxis
            dataKey="timestamp"
            tickFormatter={(v) => formatXAxis(v, timeframe)}
            tick={{ fontSize: 12, fill: c.tick, fontFamily: 'var(--font-body)' }}
            tickLine={false}
            axisLine={false}
            interval="preserveStartEnd"
            minTickGap={30}
          />
          <YAxis
            domain={['auto', 'auto']}
            tick={{ fontSize: 12, fill: c.tick, fontFamily: 'var(--font-body)' }}
            tickLine={false}
            axisLine={false}
            tickFormatter={(v) => `$${v}`}
          />
          <Tooltip
            labelFormatter={(label) => formatTooltipLabel(label as string)}
            contentStyle={{
              background: c.tooltipBg,
              border: 'none',
              borderRadius: '8px',
              padding: '8px 12px',
            }}
            labelStyle={{ color: c.tooltipLabel, fontSize: 'var(--fs-xs)', marginBottom: '2px' }}
            itemStyle={{
              color: lineColor,
              fontSize: 'var(--fs-md)',
              fontFamily: 'var(--font-body)',
            }}
            formatter={(v) => [`$${(v as number).toFixed(2)}`, 'Price']}
          />
          <Line
            type="monotone"
            dataKey="price"
            stroke={lineColor}
            strokeWidth={2}
            dot={false}
            activeDot={{ r: 4, strokeWidth: 0, fill: lineColor }}
          />
        </LineChart>
      </ResponsiveContainer>
    </div>
  )
}
