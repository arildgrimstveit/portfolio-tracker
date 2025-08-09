
import { transactions } from '@/lib/data/transactions'

function format(d: Date) { return d.toISOString().slice(0,10) }
function addDays(date: Date, n: number) { const d = new Date(date); d.setDate(d.getDate()+n); return d }

export function buildBsuSeries(from: string, to: string, rate = 0.066) {
  const start = new Date(from)
  const end = new Date(to)
  const inflows = transactions
    .filter(t => t.symbol==='BSU')
    .reduce<Record<string, number>>((acc, t) => {
      acc[t.date] = (acc[t.date] ?? 0) + (t.price) // NOK inflow
      return acc
    }, {})
  let d = start
  let bal = 0
  const pts: { t: string; p: number }[] = []
  while (d <= end) {
    const key = format(d)
    bal = (bal + (inflows[key] ?? 0)) * (1 + rate/365)
    pts.push({ t: key, p: Math.round(bal*100)/100 })
    d = addDays(d, 1)
  }
  return pts
}

// Manual override to force end balance if needed
export function adjustBsuSeriesToTarget(series: {t:string;p:number}[], target: number) {
  if (!series.length) return series
  const diff = target - (series.at(-1)?.p ?? 0)
  if (Math.abs(diff) < 1) return series
  // Distribute the difference by adding a synthetic inflow on the last day
  const last = series.at(-1)!
  const adjusted = [...series]
  adjusted[adjusted.length-1] = { t: last.t, p: target }
  return adjusted
}
