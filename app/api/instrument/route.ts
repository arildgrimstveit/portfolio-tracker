
import { NextRequest, NextResponse } from 'next/server'
import { transactions } from '@/lib/data/transactions'
import { instrumentMeta } from '@/lib/data/instrumentMeta'
import { buildSymbolPriceMapNok } from '@/lib/calc/valuation'
import { daysBetween } from '@/lib/calc/dates'
import { getUsdNokMap, getEurNokMap } from '@/lib/calc/fx'
import { investedNokFor, quantityFor } from '@/lib/calc/invested'
// overrides removed per user preference to use raw series

type SeriesPoint = { t: string; p: number }

// Simple in-memory cache to avoid recomputing the same symbol+range repeatedly during navigation
type CacheEntry = { expires: number; data?: any; promise?: Promise<any> }
const CACHE_TTL_MS = 10 * 60 * 1000 // 10 minutes
const cacheMap: Map<string, CacheEntry> = new Map()

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url)
  const symbol = searchParams.get('symbol')!
  let from = searchParams.get('from')!
  const to = searchParams.get('to')!
  const meta = instrumentMeta[symbol]

  const days = daysBetween(from, to)

  function carryForward(points: SeriesPoint[]): Record<string, number> {
    const map: Record<string, number> = {}
    for (const p of points) map[p.t] = p.p
    let last: number | undefined = undefined
    for (const d of days) {
      if (map[d] !== undefined) last = map[d]
      else if (last !== undefined) map[d] = last
    }
    let firstKnown: number | undefined = undefined
    for (const d of days) { if (map[d] !== undefined) { firstKnown = map[d]; break } }
    if (firstKnown !== undefined) {
      for (const d of days) if (map[d] === undefined) map[d] = firstKnown
    }
    return map
  }

  // Backward compat: if client sent special value from a previous version, normalize to 10y window
  if (from === 'AUTO' || from === 'ALL') {
    const txs = transactions.filter(t=>t.symbol===symbol)
    if (txs.length > 0) {
      from = txs.reduce((min, t) => t.date < min ? t.date : min, txs[0].date)
    }
  }

  const cacheKey = `${symbol}:${from}:${to}`
  const now = Date.now()
  const cached = cacheMap.get(cacheKey)
  if (cached && cached.expires > now && cached.data) {
    return NextResponse.json(cached.data)
  }
  if (cached && cached.expires > now && cached.promise) {
    const data = await cached.promise
    return NextResponse.json(data)
  }

  try {
    const promise = buildSymbolPriceMapNok(symbol, from, to)
    cacheMap.set(cacheKey, { expires: now + CACHE_TTL_MS, promise })
    const { priceMap, lastPrice, lastPriceCurrency } = await promise

    // Use null for missing prices so charts can skip gaps (with connectNulls) instead of plotting zeros
    const series = days.map(d => {
      const val = (priceMap as any)[d]
      return { t: d, p: (val === undefined ? null : val) as any }
    })

    // valuation
    const qty = (symbol==='BSU' || symbol==='KRON_GLOBAL' || symbol==='CS_KNIFE') ? 1 : quantityFor(symbol)
    const usdNok = await getUsdNokMap(from, to) // for invested conversion of USD tx dates
    const investedNok = investedNokFor(symbol, usdNok)
    const last = series.at(-1)?.p ?? 0
    let valueNok = (symbol==='BSU' || symbol==='KRON_GLOBAL' || symbol==='CS_KNIFE') ? last : last * qty
    let plNok = valueNok - investedNok
    const plPct = investedNok !== 0 ? (plNok / investedNok) * 100 : 0

    const payload = { symbol, series, qty, investedNok, valueNok, plNok, plPct, lastPrice, lastPriceCurrency }
    cacheMap.set(cacheKey, { expires: now + CACHE_TTL_MS, data: payload })
    return NextResponse.json(payload)
  } catch (e:any) {
    return NextResponse.json({ error: e.message }, { status: 500 })
  }
}
