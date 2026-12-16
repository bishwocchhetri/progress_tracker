import type { ReactNode } from 'react'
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

export const CHART_COLORS = ['#6d7cff', '#22c7b8', '#f5b84b', '#fb7185', '#a78bfa', '#34d399', '#38bdf8', '#f472b6']

const tooltipStyle = {
  backgroundColor: '#111b27',
  border: '1px solid #2b3d52',
  borderRadius: '12px',
  color: '#e9eff7',
  fontSize: '12px',
  boxShadow: '0 20px 50px -20px rgba(0,0,0,0.9)',
}
const labelStyle = { color: '#e9eff7', fontWeight: 700, marginBottom: '4px' }
const itemStyle = { color: '#c3cfdd', fontSize: '12px' }

const axisProps = {
  tick: { fill: '#8b9db2', fontSize: 11 },
  axisLine: false,
  tickLine: false,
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
  return <span style={{ color: '#c3cfdd', fontSize: 11 }}>{value}</span>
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
                <stop offset="5%" stopColor={s.color} stopOpacity={0.38} />
                <stop offset="95%" stopColor={s.color} stopOpacity={0.02} />
              </linearGradient>
            ))}
          </defs>
          <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.06)" vertical={false} />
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
              stroke={s.color}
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
  stacked = false,
  horizontal = false,
}: {
  data: any[]
  xKey?: string
  series: SeriesDef[]
  height?: number
  xFormatter?: (value: string) => string
  stacked?: boolean
  horizontal?: boolean
}) {
  return (
    <div style={{ width: '100%', height }}>
      <ResponsiveContainer>
        <BarChart
          data={data}
          layout={horizontal ? 'vertical' : 'horizontal'}
          margin={{ top: 6, right: 14, left: horizontal ? 8 : -18, bottom: 0 }}
          barCategoryGap="24%"
        >
          <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.06)" vertical={horizontal} horizontal={!horizontal} />
          {horizontal ? (
            <>
              <XAxis type="number" {...axisProps} />
              <YAxis type="category" dataKey={xKey} {...axisProps} width={124} tickFormatter={xFormatter} />
            </>
          ) : (
            <>
              <XAxis dataKey={xKey} {...axisProps} tickFormatter={xFormatter} minTickGap={16} />
              <YAxis {...axisProps} width={46} />
            </>
          )}
          <Tooltip contentStyle={tooltipStyle} labelStyle={labelStyle} itemStyle={itemStyle} labelFormatter={xFormatter ? (value) => xFormatter(String(value)) : undefined} cursor={{ fill: 'rgba(255,255,255,0.035)' }} />
          {series.length > 1 && <Legend formatter={legendFormatter} iconType="circle" iconSize={8} />}
          {series.map((s) => (
            <Bar
              key={s.key}
              dataKey={s.key}
              name={s.name}
              fill={s.color}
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
  referenceY,
  dualAxis = false,
}: {
  data: any[]
  xKey?: string
  series: SeriesDef[]
  height?: number
  xFormatter?: (value: string) => string
  referenceY?: number
  dualAxis?: boolean
}) {
  return (
    <div style={{ width: '100%', height }}>
      <ResponsiveContainer>
        <LineChart data={data} margin={{ top: 6, right: dualAxis ? 4 : 14, left: -18, bottom: 0 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.06)" vertical={false} />
          <XAxis dataKey={xKey} {...axisProps} tickFormatter={xFormatter} minTickGap={24} />
          <YAxis yAxisId="left" {...axisProps} width={46} />
          {dualAxis && <YAxis yAxisId="right" orientation="right" {...axisProps} width={44} />}
          <Tooltip contentStyle={tooltipStyle} labelStyle={labelStyle} itemStyle={itemStyle} labelFormatter={xFormatter ? (value) => xFormatter(String(value)) : undefined} />
          {series.length > 1 && <Legend formatter={legendFormatter} iconType="circle" iconSize={8} />}
          {referenceY !== undefined && <ReferenceLine y={referenceY} stroke="#f5b84b" strokeDasharray="4 4" yAxisId="left" />}
          {series.map((s) => (
            <Line
              key={s.key}
              type="monotone"
              dataKey={s.key}
              name={s.name}
              stroke={s.color}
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
}: {
  data: { month: string; income: number; expenses: number; savings: number }[]
  height?: number
}) {
  const formatted = data.map((row) => ({ ...row, label: row.month.slice(2) }))
  return (
    <div style={{ width: '100%', height }}>
      <ResponsiveContainer>
        <ComposedChart data={formatted} margin={{ top: 6, right: 6, left: -14, bottom: 0 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.06)" vertical={false} />
          <XAxis dataKey="label" {...axisProps} minTickGap={12} />
          <YAxis {...axisProps} width={56} tickFormatter={(value) => `₹${Math.round(Number(value) / 1000)}k`} />
          <Tooltip contentStyle={tooltipStyle} labelStyle={labelStyle} itemStyle={itemStyle} formatter={(value) => `₹${Number(value).toLocaleString('en-IN')}`} />
          <Legend formatter={legendFormatter} iconType="circle" iconSize={8} />
          <Bar dataKey="income" name="Income" fill="#22c7b8" radius={[5, 5, 0, 0]} maxBarSize={28} />
          <Bar dataKey="expenses" name="Expenses" fill="#fb7185" radius={[5, 5, 0, 0]} maxBarSize={28} />
          <Line type="monotone" dataKey="savings" name="Savings" stroke="#6d7cff" strokeWidth={2.4} dot={{ r: 2.5 }} />
        </ComposedChart>
      </ResponsiveContainer>
    </div>
  )
}

export function DonutChart({
  data,
  height = 240,
  centerLabel,
}: {
  data: { name: string; value: number; color?: string }[]
  height?: number
  centerLabel?: ReactNode
}) {
  const total = data.reduce((sum, item) => sum + item.value, 0)
  return (
    <div className="relative" style={{ width: '100%', height }}>
      <ResponsiveContainer>
        <PieChart>
          <Pie data={data} dataKey="value" nameKey="name" innerRadius="62%" outerRadius="86%" paddingAngle={2} stroke="none">
            {data.map((entry, index) => (
              <Cell key={entry.name} fill={entry.color || CHART_COLORS[index % CHART_COLORS.length]} />
            ))}
          </Pie>
          <Tooltip contentStyle={tooltipStyle} labelStyle={labelStyle} itemStyle={itemStyle} formatter={(value, name) => [`${Number(value).toLocaleString('en-IN')} (${total ? Math.round((Number(value) / total) * 100) : 0}%)`, String(name)]} />
        </PieChart>
      </ResponsiveContainer>
      {centerLabel && <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">{centerLabel}</div>}
    </div>
  )
}
