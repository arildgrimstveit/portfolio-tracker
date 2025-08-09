
import { symbolMapFinnhub } from '@/lib/data/instrumentMeta'

function toUnix(dateIso: string) {
  return Math.floor(new Date(dateIso).getTime() / 1000)
}

function fetchWithTimeout(input: RequestInfo | URL, init: RequestInit = {}, ms = 6000): Promise<Response> {
  const ctrl = new AbortController()
  const id = setTimeout(() => ctrl.abort(), ms)
  return fetch(input, { ...init, signal: ctrl.signal }).finally(() => clearTimeout(id))
}

async function fetchYahooCandles(symbol: string, from: string, to: string) {
  const mapped = symbolMapFinnhub[symbol] ?? symbol
  const url = new URL(`https://query1.finance.yahoo.com/v8/finance/chart/${mapped}`)
  url.searchParams.set('interval', '1d')
  url.searchParams.set('period1', String(toUnix(from)))
  url.searchParams.set('period2', String(toUnix(to)))
  // Cache for 6h to avoid repeated long-range fetches on 3Y/5Y
  const res = await fetchWithTimeout(url, { next: { revalidate: 60 * 60 * 6 } })
  if (!res.ok) throw new Error('Yahoo fetch failed')
  const j = await res.json()
  const r = j?.chart?.result?.[0]
  const timestamps: number[] = r?.timestamp ?? []
  const closes: number[] = r?.indicators?.quote?.[0]?.close ?? []
  // Deduplicate by date and drop NaNs, keep last close per day to avoid gaps
  const map = new Map<string, number>()
  for (let i=0;i<timestamps.length;i++) {
    const key = new Date(timestamps[i] * 1000).toISOString().slice(0,10)
    const val = closes[i]
    if (Number.isFinite(val)) map.set(key, val)
  }
  return Array.from(map.entries()).map(([t,p])=>({ t, p }))
}

export async function fetchStockCandles(symbol: string, from: string, to: string) {
  const mapped = symbolMapFinnhub[symbol] ?? symbol
  const token = process.env.FINNHUB_API_KEY || process.env.NEXT_PUBLIC_FINNHUB_API_KEY || process.env.FINNHUB_TOKEN || process.env.FINNHUB_KEY
  const finnhub = async () => {
    if (!token) throw new Error('no token')
    const url = new URL('https://finnhub.io/api/v1/stock/candle')
    url.searchParams.set('symbol', mapped)
    url.searchParams.set('resolution', 'D')
    url.searchParams.set('from', String(toUnix(from)))
    url.searchParams.set('to', String(toUnix(to)))
    url.searchParams.set('token', token)
    const res = await fetchWithTimeout(url, { next: { revalidate: 60 * 60 * 6 } })
    if (!res.ok) throw new Error('Finnhub fetch failed')
    const data = await res.json()
    if (data.s !== 'ok') throw new Error('Finnhub returned non-ok')
    return (data.t as number[]).map((t:number, i:number) => ({ t: new Date(t * 1000).toISOString().slice(0,10), p: data.c[i] as number }))
  }
  // Prefer first successful response across available providers without failing fast on early rejection
  const candidates: Array<Promise<{t:string;p:number}[]>> = []
  if (token) candidates.push(finnhub())
  candidates.push(fetchYahooCandles(symbol, from, to))
  try {
    // Use Promise.any so we wait for the first fulfilled provider
    return await Promise.any(candidates)
  } catch {
    // As a final fallback, try Yahoo once more
    try { return await fetchYahooCandles(symbol, from, to) } catch {}
    return []
  }
}
