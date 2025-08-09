
import { NextRequest, NextResponse } from 'next/server'
import { fetchCryptoSeries } from '@/lib/adapters/prices/cryptoCoingecko'
import { getUsdNokMap } from '@/lib/calc/fx'
import { daysBetween } from '@/lib/calc/dates'

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url)
  const symbol = searchParams.get('symbol')! // BTC or SOLANA
  const vs = (searchParams.get('vs') ?? 'nok') as 'nok'|'usd'
  const days = Number(searchParams.get('days') ?? '365')
  try {
    // primary: CoinGecko
    const points = await fetchCryptoSeries(symbol, vs, days)
    return NextResponse.json({ symbol, points })
  } catch (e:any) {
    // fallback: Finnhub crypto candles in USD, convert to NOK when requested
    try {
      const token = process.env.FINNHUB_API_KEY || process.env.NEXT_PUBLIC_FINNHUB_API_KEY || process.env.FINNHUB_TOKEN || process.env.FINNHUB_KEY
      if (!token) throw new Error('Missing token for fallback')
      // Finnhub crypto endpoint expects BINANCE:BTCUSDT style symbols
      const map: Record<string,string> = { BTC: 'BINANCE:BTCUSDT', SOLANA: 'BINANCE:SOLUSDT' }
      const ticker = map[symbol]
      if (!ticker) throw new Error('Unknown crypto symbol')
      const end = new Date()
      const start = new Date(); start.setDate(end.getDate()-days)
      const to = Math.floor(end.getTime()/1000)
      const from = Math.floor(start.getTime()/1000)
      const url = new URL('https://finnhub.io/api/v1/crypto/candle')
      url.searchParams.set('symbol', ticker)
      url.searchParams.set('resolution', 'D')
      url.searchParams.set('from', String(from))
      url.searchParams.set('to', String(to))
      url.searchParams.set('token', token)
      const res = await fetch(url)
      if (!res.ok) throw new Error('Finnhub crypto failed')
      const data = await res.json()
      if (data.s !== 'ok') throw new Error('Finnhub crypto non-ok')
      const usdPoints = (data.t as number[]).map((t:number, i:number)=>({ t: new Date(t*1000).toISOString().slice(0,10), p: data.c[i] as number }))
      if (vs === 'usd') return NextResponse.json({ symbol, points: usdPoints })
      // convert to NOK
      const fromIso = usdPoints[0]?.t ?? new Date(start).toISOString().slice(0,10)
      const toIso = usdPoints.at(-1)?.t ?? new Date(end).toISOString().slice(0,10)
      const usdNok = await getUsdNokMap(fromIso, toIso)
      const nokPoints = usdPoints.map(p => ({ t: p.t, p: p.p * (usdNok[p.t] ?? Object.values(usdNok)[0] ?? 0) }))
      return NextResponse.json({ symbol, points: nokPoints })
    } catch (ee:any) {
      return NextResponse.json({ error: e.message || ee.message }, { status: 500 })
    }
  }
}
