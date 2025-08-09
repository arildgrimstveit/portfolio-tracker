'use client'

import { ResponsiveContainer, Treemap } from 'recharts'

type Item = { symbol: string; valueNok: number; weight: number }

export default function AllocationTreemap({ data }: { data: Item[] }) {
  // Build flat nodes array expected by Recharts Treemap and drop zero-sized entries
  const nodes = (data || [])
    .map(d => ({ name: d.symbol, size: Math.max(0, Math.round(d.valueNok)) }))
    .filter(n => n.size > 0)

  // Color: blend from near-black (small) to button orange (largest)
  // Button accent: #A86F00
  const BUTTON_ORANGE = { r: 0xA8, g: 0x6F, b: 0x00 }
  const maxVal = Math.max(1, ...nodes.map(n => n.size))
  const totalVal = nodes.reduce((s, n) => s + n.size, 0) || 1
  const orangeShadeFor = (v: number) => {
    const ratio = Math.min(1, v / maxVal)
    // Keep a small floor so the tiniest tiles are very dark but not pure black
    const t = 0.12 + 0.88 * ratio
    const r = Math.round(BUTTON_ORANGE.r * t)
    const g = Math.round(BUTTON_ORANGE.g * t)
    const b = Math.round(BUTTON_ORANGE.b * t)
    return `rgb(${r},${g},${b})`
  }

  const CellContent = (props: any) => {
    const { x, y, width, height, name, size } = props
    const ratio = Math.min(1, size / maxVal)
    const t = 0.12 + 0.88 * ratio
    const r = Math.round(BUTTON_ORANGE.r * t)
    const g = Math.round(BUTTON_ORANGE.g * t)
    const b = Math.round(BUTTON_ORANGE.b * t)
    const fill = `rgb(${r},${g},${b})`
    // Relative luminance heuristic for contrasting text
    const luminance = 0.2126 * r + 0.7152 * g + 0.0722 * b
    const bgIsDark = luminance < 120
    const textColor = bgIsDark ? '#ffffff' : '#0b0b0b'
    const outline = bgIsDark ? 'rgba(0,0,0,0.55)' : 'rgba(255,255,255,0.95)'
    const percent = (size / totalVal) * 100
    const amount = new Intl.NumberFormat('no-NO', { style: 'currency', currency: 'NOK', maximumFractionDigits: 0 }).format(size)
    const area = width * height
    // Visibility thresholds guard against narrow/small tiles
    const showName = area > 1200 && width >= 48 && height >= 18
    // Loosened rule: allow value (amount) on smaller tiles as long as there is reasonable room
    const showAmount = area > 4200 && width >= 90 && height >= 32
    const showPct = area > 3500 && width >= 60 && height >= 20
    // Fallback: for very narrow but tall tiles (e.g., NVDA, AAPL), stack ticker vertically
    const showVerticalTicker = !showName && width >= 14 && width < 48 && height >= 48 && area > 700
    const pad = 8
    // Scale font sizes with position size
    const nameFont = Math.max(11, Math.min(20, Math.round(11 + 9 * ratio)))
    const amountFont = Math.max(10, Math.min(18, Math.round(10 + 8 * ratio)))
    const pctFont = Math.max(10, Math.min(16, Math.round(10 + 6 * ratio)))
    const lineGap = Math.round(6 + 6 * ratio)
    // Vertical ticker font based on available width
    const vPad = 4
    const verticalFont = Math.max(9, Math.min(14, Math.floor(width - vPad - 2)))
    // Unique clip-path per tile to ensure text never bleeds outside its rectangle
    const clipId = `clip-${String(name).replace(/[^a-zA-Z0-9_-]/g,'')}-${Math.round(x)}-${Math.round(y)}`
    const yName = y + pad
    const yAmount = yName + nameFont + lineGap
    // compute y for percent depending on whether amount is shown
    const yPct = (showAmount ? (yAmount + amountFont + lineGap) : (yName + nameFont + lineGap))
    return (
      <g>
        <defs>
          <clipPath id={clipId}>
            <rect x={x} y={y} width={width} height={height} />
          </clipPath>
        </defs>
        <rect x={x} y={y} width={width} height={height} style={{ fill, stroke: '#1f2937', strokeWidth: 1 }} />
        {showName ? (
          <g clipPath={`url(#${clipId})`}>
            <text
              x={x + pad}
              y={yName}
              textAnchor="start"
              dominantBaseline="hanging"
              fill={textColor}
              stroke={outline}
              strokeWidth={0.5}
              style={{ fontSize: nameFont, fontWeight: 800, paintOrder: 'stroke fill', textRendering: 'geometricPrecision' }}
            >
              {name}
            </text>
            {showAmount ? (
              <text
                x={x + pad}
                y={yAmount}
                textAnchor="start"
                dominantBaseline="hanging"
                fill={textColor}
                stroke={outline}
                strokeWidth={0.5}
                style={{ fontSize: amountFont, fontWeight: 700, paintOrder: 'stroke fill', textRendering: 'geometricPrecision' }}
              >
                {amount}
              </text>
            ) : null}
            {showPct ? (
              <text
                x={x + pad}
                y={yPct}
                textAnchor="start"
                dominantBaseline="hanging"
                fill={textColor}
                stroke={outline}
                strokeWidth={0.5}
                style={{ fontSize: pctFont, fontWeight: 700, opacity: 0.95, paintOrder: 'stroke fill', textRendering: 'geometricPrecision' }}
              >
                {percent.toFixed(1)}%
              </text>
            ) : null}
          </g>
        ) : showVerticalTicker ? (
          <g clipPath={`url(#${clipId})`}>
            <text
              x={x + vPad}
              y={y + vPad}
              textAnchor="start"
              dominantBaseline="hanging"
              fill={textColor}
              stroke={outline}
              strokeWidth={0.4}
              style={{ fontSize: verticalFont, fontWeight: 800, paintOrder: 'stroke fill', textRendering: 'geometricPrecision' }}
            >
              {String(name).split('').map((ch, i) => (
                <tspan key={i} x={x + vPad} dy={i === 0 ? 0 : verticalFont + 2}>{ch}</tspan>
              ))}
            </text>
          </g>
        ) : null}
      </g>
    )
  }

  return (
    <div className="w-full h-80">
      <ResponsiveContainer>
        <Treemap
          data={nodes as any}
          dataKey="size"
          nameKey="name"
          aspectRatio={4 / 3}
          stroke="#262626"
          isAnimationActive={false}
          animationDuration={0}
          content={<CellContent />}
        />
      </ResponsiveContainer>
    </div>
  )
}


