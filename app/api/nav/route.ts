
import { NextRequest, NextResponse } from 'next/server'
import { transactions } from '@/lib/data/transactions'
import { instrumentMeta } from '@/lib/data/instrumentMeta'
import { fetchKronGlobalNAVWithMeta } from '@/lib/adapters/prices/fundE24'
import { buildSymbolPriceMapNok } from '@/lib/calc/valuation'
import { daysBetween } from '@/lib/calc/dates'
import { getUsdNokMap, getEurNokMap } from '@/lib/calc/fx'
// overrides removed from NAV totals per user preference

type SeriesPoint = { t: string; p: number }

// Simple in-memory cache for NAV
type CacheEntry = { expires: number; data: any }
const NAV_CACHE_TTL_MS = 5 * 60 * 1000
const NAV_CACHE_VERSION = 'v3'
const navCache = new Map<string, CacheEntry>()

function sumContributions(symbol: string) {
  return transactions.filter(t=>t.symbol===symbol && t.currency==='NOK').reduce((s,t)=>s+(t.price*(t.quantity||1)),0)
}

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url)
  const rawFrom = searchParams.get('from')!
  let from = rawFrom
  const to = searchParams.get('to')!
  // Normalize special AUTO/ALL to earliest transaction across all symbols
  if (rawFrom === 'AUTO' || rawFrom === 'ALL') {
    const earliestTx = transactions.reduce((min, t) => t.date < min ? t.date : min, to)
    from = earliestTx
  }

  const cacheKey = `${NAV_CACHE_VERSION}:${from}:${to}`
  const now = Date.now()
  const cached = navCache.get(cacheKey)
  if (cached && cached.expires > now) return NextResponse.json(cached.data)
  // Respect the requested range; do not force rewind past user's earliest transaction unless AUTO/ALL was used above
  const days = daysBetween(from, to)

  const symbols = Array.from(new Set(transactions.map(t=>t.symbol))) as string[]
  // Build per-day holdings for each symbol (0 before first transaction)
  const txsBySymbol: Record<string, { date: string; quantity: number }[]> = {}
  for (const t of transactions) {
    if (!txsBySymbol[t.symbol]) txsBySymbol[t.symbol] = []
    txsBySymbol[t.symbol].push({ date: t.date, quantity: t.quantity })
  }
  Object.values(txsBySymbol).forEach(arr => arr.sort((a,b)=>a.date.localeCompare(b.date)))
  const qtyBySymbolByDate: Record<string, Record<string, number>> = {}
  function buildQtyMap(symbol: string): Record<string, number> {
    const entries = txsBySymbol[symbol] ?? []
    let running = 0
    let i = 0
    const isValueSeries = symbol==='BSU' || symbol==='KRON_GLOBAL' || symbol==='CS_KNIFE'
    const map: Record<string, number> = {}
    for (const d of days) {
      while (i < entries.length && entries[i].date <= d) { running += entries[i].quantity; i++ }
      map[d] = isValueSeries ? (running > 0 ? 1 : 0) : running
    }
    return map
  }
  for (const s of symbols) qtyBySymbolByDate[s] = buildQtyMap(s)

  // fetch USDNOK once
  const usdSymbols = symbols.filter((s) => {
    const meta: any = (instrumentMeta as any)[s]
    return meta?.quoteCurrency === 'USD'
  })
  const needUsd = usdSymbols.length > 0 || ['BTC','SOLANA'].some(s=>symbols.includes(s)) // crypto we fetch in NOK below
  const usdNok = needUsd ? await getUsdNokMap(from, to) : {}

  // helper carry-forward
  function carryForward(points: SeriesPoint[]): Record<string, number> {
    const map: Record<string, number> = {}
    for (const p of points) map[p.t] = p.p
    let last: number | undefined = undefined
    for (const d of days) {
      if (map[d] !== undefined) last = map[d]
      else if (last !== undefined) map[d] = last
    }
    // ensure leading: fill from first known forward
    let firstKnown: number | undefined = undefined
    for (const d of days) { if (map[d] !== undefined) { firstKnown = map[d]; break } }
    if (firstKnown !== undefined) {
      for (const d of days) if (map[d] === undefined) map[d] = firstKnown
    }
    return map
  }

  // build per-symbol NOK price maps using shared valuation
  const priceNokBySymbol: Record<string, Record<string, number>> = {}
  await Promise.all(symbols.map(async (s) => {
    try {
      const earliestTx = (txsBySymbol[s] && txsBySymbol[s][0]?.date) || from
      const start = earliestTx < from ? earliestTx : from
      const { priceMap } = await buildSymbolPriceMapNok(s, start, to)
      priceNokBySymbol[s] = priceMap
    } catch (e) {
      priceNokBySymbol[s] = carryForward([])
    }
  }))

  // Build NAV snapshots
  const snapshots = days.map(d => {
    const bySymbol: Record<string, number> = {}
    let total = 0
    for (const s of symbols) {
      const q = (qtyBySymbolByDate[s] ?? {})[d] ?? 0
      const priceMap = priceNokBySymbol[s] ?? {}
      let v = (priceMap[d] ?? 0) * (s==='BSU' || s==='KRON_GLOBAL' || s==='CS_KNIFE' ? (q > 0 ? 1 : 0) : q)
      const vr = Math.round(v)
      bySymbol[s] = vr
      total += vr
    }
    // Enforce floor at zero to avoid negative drift from missing data
    return { t: d, totalValueNok: Math.max(0, Math.round(total)), bySymbol }
  })

  const payload = { snapshots }
  navCache.set(cacheKey, { expires: now + NAV_CACHE_TTL_MS, data: payload })
  return NextResponse.json(payload)
}
