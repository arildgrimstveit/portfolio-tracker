
import { transactions } from '@/lib/data/transactions'
import { buildPositions } from '@/lib/calc/positions'
import type { PortfolioSnapshot } from '@/lib/types'
import { buildSymbolPriceMapNok } from '@/lib/calc/valuation'

function todayISO() { return new Date().toISOString().slice(0,10) }
function oneYearAgoISO() { const d = new Date(); d.setFullYear(d.getFullYear()-1); return d.toISOString().slice(0,10) }
function yearsAgoISO(n:number){ const d = new Date(); d.setFullYear(d.getFullYear()-n); return d.toISOString().slice(0,10) }

let PREFETCHED_5Y = false
async function prefetchFiveYearsForSymbols(symbols: string[]) {
  try {
    const from = yearsAgoISO(5)
    const to = todayISO()
    // Kick all at once; rely on provider-side caching and our FX cache.
    await Promise.allSettled(symbols.map(s => buildSymbolPriceMapNok(s, from, to)))
  } catch { /* ignore */ }
}

// Placeholder: build minimal initial state; client will fetch real series from APIs
export async function buildInitial() {
  const positions = buildPositions(transactions)
  const snapshots: PortfolioSnapshot[] = [{ t: oneYearAgoISO(), totalValueNok: 0, bySymbol: {} }, { t: todayISO(), totalValueNok: 0, bySymbol: {} }]
  const allocation = Object.keys(positions).map(s => ({ symbol: s, valueNok: 0, weight: 0 }))
  // Fire-and-forget warmup of 5Y for all instruments (first request only)
  if (!PREFETCHED_5Y) {
    PREFETCHED_5Y = true
    // Do not await to avoid blocking initial paint
    void prefetchFiveYearsForSymbols(Object.keys(positions))
  }
  return { positions, snapshots, allocation, lastUpdated: todayISO() }
}
