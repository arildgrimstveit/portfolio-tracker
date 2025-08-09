
import { Transaction, Position, PositionLot } from '@/lib/types'

export function buildPositions(txs: readonly Transaction[]): Record<string, Position> {
  const grouped: Record<string, Position> = {}
  for (const t of txs) {
    const nokCost = t.currency === 'NOK' ? (t.price * (t.quantity || 1)) : 0 // FX handled elsewhere later
    if (!grouped[t.symbol]) grouped[t.symbol] = { symbol: t.symbol, qty: 0, avgCostNok: 0, lots: [] }
    const lot: PositionLot = { qty: t.quantity, costNok: nokCost, date: t.date }
    grouped[t.symbol].lots.push(lot)
    grouped[t.symbol].qty += t.quantity
  }
  // avg cost in NOK from lots that have NOK cost (USD lots averaged later after FX)
  for (const p of Object.values(grouped)) {
    const nokLots = p.lots.filter(l => l.costNok>0)
    const cost = nokLots.reduce((s,l)=>s+l.costNok,0)
    const qty = nokLots.reduce((s,l)=>s+l.qty,0) || 1
    p.avgCostNok = cost/qty
  }
  return grouped
}
