import type { ReactNode } from 'react'
import { currencySymbol, formatCurrency } from '../lib/format'
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ComposedChart,
  Legend,
  Line,
  LineChart,
  Pie,
  PieChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'

/* Scholarly palette: muted ink, Oxford navy, archival green, ochre, burgundy */
export const CHART_COLORS = ['#1e3d5a', '#2d6a5e', '#94651b', '#963b45', '#584b82', '#3c6e8f', '#7a6a4f', '#6b5267']

const LEGACY_COLOR_MAP: Record<string, string> = {
  '#6d7cff': '#1e3d5a',
  '#7c8cff': '#1e3d5a',
  '#6366f1': '#1e3d5a',
  '#22c7b8': '#2d6a5e',
  '#14b8a6': '#2d6a5e',
  '#34d399': '#2d6a5e',
  '#f5b84b': '#94651b',
  '#f59e0b': '#94651b',
  '#fb7185': '#963b45',
  '#a78bfa': '#584b82',
  '#38bdf8': '#3c6e8f',
  '#f472b6': '#6b5267',
  '#64748b': '#616c78',
}

function ink(color: string) {
  return LEGACY_COLOR_MAP[color.toLowerCase()] || color
}

const tooltipStyle = {
  backgroundColor: '#fffefb',
  border: '1px solid #c7c0b2',
  borderRadius: '4px',
  color: '#1d252e',
  fontSize: '12px',
  boxShadow: '0 10px 28px -14px rgba(29,37,46,0.22)',
}
const labelStyle = { color: '#1d252e', fontWeight: 600, marginBottom: '4px' }
const itemStyle = { color: '#3b4652', fontSize: '12px' }

const axisProps = {
  tick: { fill: '#616c78', fontSize: 11 },
  axisLine: { stroke: '#ddd8cc' },
  tickLine: false,
}

const GRID_STROKE = '#e5e1d7'

/** Compact money ticks for chart axes: `NPR 22k`, `$ 2.4k`, `$ 500`. */
export function moneyAxisTick(currency?: string | null) {
  const symbol = currencySymbol(currency)
  return (value: number) => {
    const n = Number(value) || 0
    if (Math.abs(n) >= 1000) {
      const k = n / 1000
      const rounded = Math.abs(k) >= 100 ? Math.round(k) : Math.round(k * 10) / 10
      return `${symbol} ${rounded}k`
    }
    return `${symbol} ${Math.round(n)}`
  }
}

export interface SeriesDef {
  key: string
  name: string
  color: string
  yAxisId?: 'left' | 'right'
  stackId?: string
}

export function ChartFrame({
  title,
  subtitle,
  children,
  action,
  className = '',
}: {
  title: string
  subtitle?: string
  children: ReactNode
  action?: ReactNode
  className?: string
}) {
  return (
    <div className={`card card-pad ${className}`}>
      <div className="mb-4 flex flex-wrap items-start justify-between gap-2">
        <div>
          <h3 className="text-sm font-bold tracking-tight">{title}</h3>
          {subtitle && <p className="mt-1 text-[11.5px] leading-snug muted">{subtitle}</p>}
        </div>
        {action}
      </div>
      {children}
    </div>
  )
}

function legendFormatter(value: string) {
  return <span style={{ color: '#3b4652', fontSize: 11 }}>{value}</span>
}

export function TrendAreaChart({
  data,
  xKey = 'date',
  series,
  height = 260,
  xFormatter,
}: {
  data: any[]
  xKey?: string
  series: SeriesDef[]
  height?: number
  xFormatter?: (value: string) => string
}) {
  return (
    <div style={{ width: '100%', height }}>
      <ResponsiveContainer>
        <AreaChart data={data} margin={{ top: 6, right: 10, left: -18, bottom: 0 }}>
          <defs>
            {series.map((s) => (
              <linearGradient key={s.key} id={`area-${s.key}`} x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%" stopColor={ink(s.color)} stopOpacity={0.38} />
                <stop offset="95%" stopColor={ink(s.color)} stopOpacity={0.02} />
              </linearGradient>
            ))}
          </defs>
          <CartesianGrid strokeDasharray="3 3" stroke={GRID_STROKE} vertical={false} />
          <XAxis dataKey={xKey} {...axisProps} tickFormatter={xFormatter} minTickGap={24} />
          <YAxis {...axisProps} width={46} />
          <Tooltip contentStyle={tooltipStyle} labelStyle={labelStyle} itemStyle={itemStyle} labelFormatter={xFormatter ? (value) => xFormatter(String(value)) : undefined} />
          {series.length > 1 && <Legend formatter={legendFormatter} iconType="circle" iconSize={8} />}
          {series.map((s) => (
            <Area
              key={s.key}
              type="monotone"
              dataKey={s.key}
              name={s.name}
              stroke={ink(s.color)}
              strokeWidth={2}
              fill={`url(#area-${s.key})`}
              stackId={s.stackId}
              yAxisId={s.yAxisId || 'left'}
              connectNulls
            />
          ))}
        </AreaChart>
      </ResponsiveContainer>
    </div>
  )
}

export function BarSeriesChart({
  data,
  xKey = 'name',
  series,
  height = 260,
  xFormatter,
  yTickFormatter,
  yWidth,
  valueFormatter,
  stacked = false,
  horizontal = false,
}: {
  data: any[]
  xKey?: string
  series: SeriesDef[]
  height?: number
  xFormatter?: (value: string) => string
  /** Formats the numeric Y axis (for example compact currency ticks). */
  yTickFormatter?: (value: number) => string
  /** Y-axis gutter width; defaults to 68 when yTickFormatter is set, otherwise 46. */
  yWidth?: number
  /** Formats values inside tooltips. */
  valueFormatter?: (value: number) => string
  stacked?: boolean
  horizontal?: boolean
}) {
  const formattedY = Boolean(yTickFormatter)
  return (
    <div style={{ width: '100%', height }}>
      <ResponsiveContainer>
        <BarChart
          data={data}
          layout={horizontal ? 'vertical' : 'horizontal'}
          margin={{ top: 6, right: 14, left: horizontal ? 8 : formattedY ? -4 : -18, bottom: 0 }}
          barCategoryGap="24%"
        >
          <CartesianGrid strokeDasharray="3 3" stroke={GRID_STROKE} vertical={horizontal} horizontal={!horizontal} />
          {horizontal ? (
            <>
              <XAxis type="number" {...axisProps} />
              <YAxis type="category" dataKey={xKey} {...axisProps} width={124} tickFormatter={xFormatter} />
            </>
          ) : (
            <>
              <XAxis dataKey={xKey} {...axisProps} tickFormatter={xFormatter} minTickGap={16} />
              <YAxis {...axisProps} width={yWidth ?? (formattedY ? 68 : 46)} tickFormatter={yTickFormatter} />
            </>
          )}
          <Tooltip contentStyle={tooltipStyle} labelStyle={labelStyle} itemStyle={itemStyle} labelFormatter={xFormatter ? (value) => xFormatter(String(value)) : undefined} formatter={valueFormatter ? (value) => valueFormatter(Number(value)) : undefined} cursor={{ fill: 'rgba(30,61,90,0.045)' }} />
          {series.length > 1 && <Legend formatter={legendFormatter} iconType="circle" iconSize={8} />}
          {series.map((s) => (
            <Bar
              key={s.key}
              dataKey={s.key}
              name={s.name}
              fill={ink(s.color)}
              radius={horizontal ? [0, 5, 5, 0] : [5, 5, 0, 0]}
              stackId={stacked ? 'stack' : undefined}
              maxBarSize={horizontal ? 18 : 42}
            />
          ))}
        </BarChart>
      </ResponsiveContainer>
    </div>
  )
}

export function LineSeriesChart({
  data,
  xKey = 'date',
  series,
  height = 260,
  xFormatter,
  yTickFormatter,
  yWidth,
  valueFormatter,
  referenceY,
  dualAxis = false,
}: {
  data: any[]
  xKey?: string
  series: SeriesDef[]
  height?: number
  xFormatter?: (value: string) => string
  /** Formats the left numeric Y axis (for example compact currency ticks). */
  yTickFormatter?: (value: number) => string
  /** Left Y-axis gutter width; defaults to 68 when yTickFormatter is set, otherwise 46. */
  yWidth?: number
  /** Formats values inside tooltips. */
  valueFormatter?: (value: number) => string
  referenceY?: number
  dualAxis?: boolean
}) {
  const formattedY = Boolean(yTickFormatter)
  return (
    <div style={{ width: '100%', height }}>
      <ResponsiveContainer>
        <LineChart data={data} margin={{ top: 6, right: dualAxis ? 4 : 14, left: formattedY ? -4 : -18, bottom: 0 }}>
          <CartesianGrid strokeDasharray="3 3" stroke={GRID_STROKE} vertical={false} />
          <XAxis dataKey={xKey} {...axisProps} tickFormatter={xFormatter} minTickGap={24} />
          <YAxis yAxisId="left" {...axisProps} width={yWidth ?? (formattedY ? 68 : 46)} tickFormatter={yTickFormatter} />
          {dualAxis && <YAxis yAxisId="right" orientation="right" {...axisProps} width={44} />}
          <Tooltip contentStyle={tooltipStyle} labelStyle={labelStyle} itemStyle={itemStyle} labelFormatter={xFormatter ? (value) => xFormatter(String(value)) : undefined} formatter={valueFormatter ? (value) => valueFormatter(Number(value)) : undefined} />
          {series.length > 1 && <Legend formatter={legendFormatter} iconType="circle" iconSize={8} />}
          {referenceY !== undefined && <ReferenceLine y={referenceY} stroke="#94651b" strokeDasharray="4 4" yAxisId="left" />}
          {series.map((s) => (
            <Line
              key={s.key}
              type="monotone"
              dataKey={s.key}
              name={s.name}
              stroke={ink(s.color)}
              strokeWidth={2.2}
              dot={false}
              activeDot={{ r: 4 }}
              yAxisId={s.yAxisId || 'left'}
              connectNulls
            />
          ))}
        </LineChart>
      </ResponsiveContainer>
    </div>
  )
}

export function FinanceComposedChart({
  data,
  height = 280,
  currency = 'NPR',
}: {
  data: { month: string; income: number; expenses: number; savings: number }[]
  height?: number
  currency?: string
}) {
  const formatted = data.map((row) => ({ ...row, label: row.month.slice(2) }))
  return (
    <div style={{ width: '100%', height }}>
      <ResponsiveContainer>
        <ComposedChart data={formatted} margin={{ top: 6, right: 6, left: -6, bottom: 0 }}>
          <CartesianGrid strokeDasharray="3 3" stroke={GRID_STROKE} vertical={false} />
          <XAxis dataKey="label" {...axisProps} minTickGap={12} />
          <YAxis {...axisProps} width={72} tickFormatter={moneyAxisTick(currency)} />
          <Tooltip contentStyle={tooltipStyle} labelStyle={labelStyle} itemStyle={itemStyle} formatter={(value) => formatCurrency(Number(value), currency)} />
          <Legend formatter={legendFormatter} iconType="circle" iconSize={8} />
          <Bar dataKey="income" name="Income" fill="#2d6a5e" radius={[2, 2, 0, 0]} maxBarSize={28} />
          <Bar dataKey="expenses" name="Expenses" fill="#963b45" radius={[2, 2, 0, 0]} maxBarSize={28} />
          <Line type="monotone" dataKey="savings" name="Savings" stroke="#1e3d5a" strokeWidth={2.2} dot={{ r: 2.5 }} />
        </ComposedChart>
      </ResponsiveContainer>
    </div>
  )
}

export function DonutChart({
  data,
  height = 240,
  centerLabel,
  valueFormatter,
}: {
  data: { name: string; value: number; color?: string }[]
  height?: number
  centerLabel?: ReactNode
  /** Formats slice values in the tooltip; defaults to a plain number. */
  valueFormatter?: (value: number) => string
}) {
  const total = data.reduce((sum, item) => sum + item.value, 0)
  const formatValue = valueFormatter || ((value: number) => Number(value).toLocaleString('en-IN'))
  return (
    <div className="relative" style={{ width: '100%', height }}>
      <ResponsiveContainer>
        <PieChart>
          <Pie data={data} dataKey="value" nameKey="name" innerRadius="62%" outerRadius="86%" paddingAngle={2} stroke="none">
            {data.map((entry, index) => (
              <Cell key={entry.name} fill={ink(entry.color || CHART_COLORS[index % CHART_COLORS.length])} />
            ))}
          </Pie>
          <Tooltip contentStyle={tooltipStyle} labelStyle={labelStyle} itemStyle={itemStyle} formatter={(value, name) => [`${formatValue(Number(value))} (${total ? Math.round((Number(value) / total) * 100) : 0}%)`, String(name)]} />
        </PieChart>
      </ResponsiveContainer>
      {centerLabel && <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">{centerLabel}</div>}
    </div>
  )
}
