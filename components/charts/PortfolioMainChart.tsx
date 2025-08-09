

'use client'
import { useEffect, useRef } from 'react'
import { createChart, IChartApi, LineData, Time, ColorType } from 'lightweight-charts'

export default function PortfolioMainChart({ points, visibleFrom, visibleTo }: { points: { t: string; p: number }[]; visibleFrom?: string; visibleTo?: string }) {
  const ref = useRef<HTMLDivElement>(null)
  const chartRef = useRef<IChartApi | null>(null)

  useEffect(() => {
    if (!ref.current) return
    const chart = createChart(ref.current, {
      height: 400,
      rightPriceScale: { borderVisible: false },
      timeScale: { borderVisible: false },
      layout: {
        background: { type: ColorType.Solid, color: '#0a0a0a' },
        textColor: '#a3a3a3',
        fontSize: 12,
      },
      grid: {
        vertLines: { color: 'rgba(255,255,255,0.06)' },
        horzLines: { color: 'rgba(255,255,255,0.06)' },
      },
    })
    const series = chart.addAreaSeries({
      lineColor: '#22ab94',
      topColor: 'rgba(34,171,148,0.20)',
      bottomColor: 'rgba(34,171,148,0.05)',
      priceLineVisible: true,
    })
    // Allow extremely deep zoom-out
    chart.timeScale().applyOptions({ minBarSpacing: 0.01 })
    // Ensure data is strictly increasing by time with no duplicates
    const sorted = [...points].sort((a,b)=>a.t.localeCompare(b.t))
    const data: LineData[] = []
    let prev: string | null = null
    for (const p of sorted) {
      if (!Number.isFinite(p.p)) continue
      if (prev === p.t) {
        data[data.length-1] = { time: p.t as Time, value: p.p }
      } else {
        data.push({ time: p.t as Time, value: p.p })
        prev = p.t
      }
    }
    // Render only the actual data range to avoid unrealistic timeline stretch
    series.setData(data as any)
    // If we have no data yet, avoid applying a visible window
    if (data.length === 0) {
      chart.timeScale().fitContent()
    } else {
      // Clamp requested range to data bounds
      const first = data[0]?.time as unknown as string | undefined
      const last = data[data.length-1]?.time as unknown as string | undefined
      const wantFromStr = (visibleFrom && visibleFrom !== 'AUTO') ? visibleFrom : first
      const wantToStr = visibleTo ?? last
      const clampedFrom = (first && wantFromStr) ? ((wantFromStr < first ? first : wantFromStr) as Time) : (first as unknown as Time)
      const clampedTo = (last && wantToStr) ? ((wantToStr > last ? last : wantToStr) as Time) : (last as unknown as Time)
      try {
        if (clampedFrom && clampedTo) {
          chart.timeScale().setVisibleRange({ from: clampedFrom, to: clampedTo })
        } else {
          chart.timeScale().fitContent()
        }
      } catch {
        chart.timeScale().fitContent()
      }
    }
    chartRef.current = chart
    const handle = () => chart.resize(ref.current!.clientWidth, 400)
    window.addEventListener('resize', handle)
    return () => { window.removeEventListener('resize', handle); chart.remove() }
  }, [points, visibleFrom, visibleTo])

  return <div ref={ref} className="w-full" />
}
