import { transactions } from '@/lib/data/transactions'
import { instrumentMeta } from '@/lib/data/instrumentMeta'
import { buildBsuSeries } from '@/lib/adapters/prices/cashBsu'
import { buildManualSeries } from '@/lib/adapters/prices/altManual'
import { fetchStockCandles } from '@/lib/adapters/prices/stocksFinnhub'
import { fetchCryptoSeries, fetchCryptoRangeSeries } from '@/lib/adapters/prices/cryptoCoingecko'
import { fetchKronGlobalNAVWithMeta } from '@/lib/adapters/prices/fundE24'
import { daysBetween } from '@/lib/calc/dates'
import { getUsdNokMap, getEurNokMap } from '@/lib/calc/fx'

type SeriesPoint = { t: string; p: number }

function carryForwardToDays(points: SeriesPoint[], days: string[]): Record<string, number> {
  const map: Record<string, number> = {}
  for (const p of points) map[p.t] = p.p
  let last: number | undefined = undefined
  for (const d of days) {
    if (map[d] !== undefined) last = map[d]
    else if (last !== undefined) map[d] = last
  }
  // fill leading from first known
  let firstKnown: number | undefined = undefined
  for (const d of days) { if (map[d] !== undefined) { firstKnown = map[d]; break } }
  if (firstKnown !== undefined) {
    for (const d of days) if (map[d] === undefined) map[d] = firstKnown
  }
  return map
}

export async function buildSymbolPriceMapNok(symbol: string, from: string, to: string): Promise<{ priceMap: Record<string, number>; lastPrice: number; lastPriceCurrency: 'USD'|'NOK' }>{
  const days = daysBetween(from, to)
  const meta = instrumentMeta[symbol]
  let priceMap: Record<string, number> = {}
  let lastPrice = 0
  let lastPriceCurrency: 'USD'|'NOK' = 'NOK'

  if (symbol === 'BSU') {
    // Build from earliest BSU deposit, then calibrate to known end balance
    const bsuTxs = transactions.filter(t=>t.symbol==='BSU')
    const earliest = bsuTxs.length ? bsuTxs.reduce((min, t) => t.date < min ? t.date : min, from) : from
    const seriesFull = buildBsuSeries(earliest, to, 0.066)
    // Calibrate to actual known end balance to avoid drift
    const targetEnd = 58475
    const rawEnd = seriesFull.at(-1)?.p ?? 0
    const scale = rawEnd > 0 ? (targetEnd / rawEnd) : 1
    const adjusted = seriesFull.map(pt => ({ t: pt.t, p: Math.round(pt.p * scale) }))
    priceMap = carryForwardToDays(adjusted, days)
    lastPrice = targetEnd
    lastPriceCurrency = 'NOK'
  } else if (symbol === 'CS_KNIFE') {
    // Smooth 14-day linear drop from 15000 -> 14000 ending at 'to'
    const N = 14
    const toDate = new Date(to)
    const startDate = new Date(toDate); startDate.setDate(startDate.getDate() - N)
    const overrides: { t: string; p: number }[] = []
    for (let k = 0; k <= N; k++) {
      const d = new Date(startDate); d.setDate(d.getDate() + k)
      const tISO = d.toISOString().slice(0,10)
      const price = 15000 - ((15000 - 14000) * (k / N))
      overrides.push({ t: tISO, p: Math.round(price) })
    }
    priceMap = carryForwardToDays(buildManualSeries(from, to, 15000, overrides), days)
  } else if (symbol === 'KRON_GLOBAL') {
    const kronTxs = transactions.filter(t=>t.symbol==='KRON_GLOBAL' && t.currency==='NOK')
    const earliest = kronTxs.reduce((min, t) => t.date < min ? t.date : min, from)
    const navResp = await fetchKronGlobalNAVWithMeta(earliest, to)
    const navFull = navResp.points || []
    const navCurrency = navResp.currency || 'NOK'
    if (navFull.length > 0) {
      // Build cumulative units over time so value grows when contributions happen
      const allDays = daysBetween(earliest, to)
      const navMapFull = carryForwardToDays(navFull, allDays)
      const assumeNavIsEur = navCurrency === 'EUR'
      const eurNok = assumeNavIsEur ? await getEurNokMap(earliest, to) : {}
      const txsSorted = [...kronTxs].sort((a,b)=>a.date.localeCompare(b.date))
      let i = 0
      let cumulativeUnits = 0
      const unitsByDate: Record<string, number> = {}
      for (const d of allDays) {
        while (i < txsSorted.length && txsSorted[i].date <= d) {
          const t = txsSorted[i]
          const navAtTx = navMapFull[t.date] ?? 0
          if (navAtTx > 0) {
            const fxAtTx = assumeNavIsEur ? ((eurNok as any)[t.date] ?? Object.values(eurNok)[0] ?? 1) : 1
            const contribInNav = assumeNavIsEur ? (t.price / fxAtTx) : t.price
            cumulativeUnits += contribInNav / navAtTx
          }
          i++
        }
        unitsByDate[d] = cumulativeUnits
      }
      // Convert to NOK value per day using daily NAV and FX
      const valueByAllDays: Record<string, number> = {}
      for (const d of allDays) {
        const nav = navMapFull[d] ?? 0
        const fx = assumeNavIsEur ? ((eurNok as any)[d] ?? Object.values(eurNok)[0] ?? 1) : 1
        valueByAllDays[d] = nav * (unitsByDate[d] ?? 0) * fx
      }
      // Clip to requested range
      priceMap = days.reduce<Record<string, number>>((m, d) => { m[d] = Math.round(valueByAllDays[d] ?? 0); return m }, {})
      // Calibrate to requested end balance for KR-KINGL
      const targetEnd = 85272
      const currentEnd = priceMap[days[days.length-1]] ?? 0
      if (currentEnd > 0 && Math.abs(currentEnd - targetEnd) > 1) {
        const scale = targetEnd / currentEnd
        const adjusted: Record<string, number> = {}
        for (const d of days) adjusted[d] = Math.round((priceMap[d] ?? 0) * scale)
        priceMap = adjusted
      }
      const lastNav = navFull.at(-1)?.p ?? 0
      const fxLast = assumeNavIsEur ? (Object.values(eurNok)[Object.values(eurNok).length-1] ?? 1) : 1
      lastPrice = lastNav * fxLast
      lastPriceCurrency = 'NOK'
    } else {
      // fallback flat sum of contributions
      const base = kronTxs.reduce((s,t)=>s+t.price,0)
      const flat = days.map(d => ({ t: d, p: base }))
      priceMap = carryForwardToDays(flat, days)
      lastPrice = base
      lastPriceCurrency = 'NOK'
    }
  } else if (meta?.assetClass === 'CRYPTO') {
    async function getCryptoNokPoints(): Promise<SeriesPoint[]> {
      try {
        // Prefer CoinGecko market_chart daily series for the exact window length
        const daysParam = Math.max(1, days.length)
        const cg = await fetchCryptoSeries(symbol, 'nok', daysParam)
        if (cg && cg.length > 0) return cg.map(p=>({ t: p.t, p: p.p }))
      } catch {}
      try {
        // Fallback to precise range endpoint if daily series is unavailable
        const rangePts = await fetchCryptoRangeSeries(symbol, 'nok', from, to)
        if (rangePts && rangePts.length > 0) return rangePts.map(p => ({ t: p.t, p: p.p }))
      } catch {}
      return []
    }
    let points = await getCryptoNokPoints()
    // Sanitize: drop non-positive or non-finite prices which can flatten the chart to zero
    if (points && points.length > 0) {
      points = points.filter(p => Number.isFinite(p.p) && p.p > 0)
    }
    // Fallback to Finnhub daily candles in USD, converted to NOK, if CoinGecko fails
    if (!points || points.length === 0) {
      // Binance public fallback (no key required)
      try {
        const binanceMap: Record<string,string> = { BTC: 'BTCUSDT', SOLANA: 'SOLUSDT' }
        const pair = binanceMap[symbol]
        if (pair) {
          const fromMs = new Date(from).getTime()
          const toMs = new Date(to).getTime()
          const usdSeries: SeriesPoint[] = []
          let cursor = fromMs
          while (cursor <= toMs) {
            const url = new URL('https://api.binance.com/api/v3/klines')
            url.searchParams.set('symbol', pair)
            url.searchParams.set('interval', '1d')
            url.searchParams.set('limit', '1000')
            url.searchParams.set('startTime', String(cursor))
            url.searchParams.set('endTime', String(Math.min(cursor + 1000*24*60*60*1000, toMs)))
            const res = await fetch(url)
            if (!res.ok) break
            const data: any[] = await res.json()
            if (!Array.isArray(data) || data.length === 0) break
            for (const k of data) {
              const openTime = k[0] as number
              const close = parseFloat(k[4] as string)
              const tISO = new Date(openTime).toISOString().slice(0,10)
              usdSeries.push({ t: tISO, p: close })
              cursor = openTime + 24*60*60*1000
            }
            if (data.length < 1000) break
          }
          if (usdSeries.length > 0) {
            const fromIso = usdSeries[0].t
            const toIso = usdSeries.at(-1)!.t
            const usdNok = await getUsdNokMap(fromIso, toIso)
            const fxPoints: SeriesPoint[] = Object.entries(usdNok).map(([t,p])=>({ t, p: p as number }))
            const fxCF = carryForwardToDays(fxPoints, daysBetween(fromIso, toIso))
            points = usdSeries.map(p => ({ t: p.t, p: p.p * (fxCF[p.t] ?? 0) }))
          }
        }
      } catch {}
    }
    if (!points || points.length === 0) {
      // CoinGecko USD -> NOK conversion fallback
      try {
        const usdSeriesFull = days.length > 730
          ? await fetchCryptoSeries(symbol, 'usd', 'max')
          : await fetchCryptoSeries(symbol, 'usd', days.length)
        if (usdSeriesFull && usdSeriesFull.length > 0) {
          const fromIso = usdSeriesFull[0].t
          const toIso = usdSeriesFull.at(-1)!.t
          const usdNok = await getUsdNokMap(fromIso, toIso)
          const fxPoints: SeriesPoint[] = Object.entries(usdNok).map(([t,p])=>({ t, p: p as number }))
          const fxCF = carryForwardToDays(fxPoints, daysBetween(fromIso, toIso))
          points = usdSeriesFull.map(p => ({ t: p.t, p: p.p * (fxCF[p.t] ?? 0) }))
        }
      } catch {}
    }
    if (!points || points.length === 0) {
      try {
        const token = process.env.FINNHUB_API_KEY || process.env.NEXT_PUBLIC_FINNHUB_API_KEY || process.env.FINNHUB_TOKEN || process.env.FINNHUB_KEY
        if (!token) throw new Error('Missing Finnhub token')
        const map: Record<string,string> = { BTC: 'BINANCE:BTCUSDT', SOLANA: 'BINANCE:SOLUSDT' }
        const ticker = map[symbol]
        if (!ticker) throw new Error('Unknown crypto symbol')
        const end = new Date(to)
        const start = new Date(from)
        const toUnix = Math.floor(end.getTime()/1000)
        const fromUnix = Math.floor(start.getTime()/1000)
        const url = new URL('https://finnhub.io/api/v1/crypto/candle')
        url.searchParams.set('symbol', ticker)
        url.searchParams.set('resolution', 'D')
        url.searchParams.set('from', String(fromUnix))
        url.searchParams.set('to', String(toUnix))
        url.searchParams.set('token', token)
        const res = await fetch(url)
        if (res.ok) {
          const data: any = await res.json()
          if (data.s === 'ok') {
            const usdPoints: SeriesPoint[] = (data.t as number[]).map((tt:number, i:number)=>({ t: new Date(tt*1000).toISOString().slice(0,10), p: data.c[i] as number }))
            const fromIso = usdPoints[0]?.t ?? from
            const toIso = usdPoints.at(-1)?.t ?? to
            const usdNok = await getUsdNokMap(fromIso, toIso)
            points = usdPoints.map(p => ({ t: p.t, p: p.p * (usdNok[p.t] ?? Object.values(usdNok)[0] ?? 0) }))
          }
        }
      } catch {}
    }
    // Do not carry forward for crypto to avoid fake flat lines outside the asset's lifetime.
    // Only map exact available days; missing days will be returned as null by the API layer.
    const allowed = new Set(days)
    const exactMap: Record<string, number> = {}
    for (const p of points) if (allowed.has(p.t)) exactMap[p.t] = p.p
    priceMap = exactMap
    try {
      const daysCount = days.length
      const usdSeries = daysCount > 730 ? await fetchCryptoSeries(symbol, 'usd', 'max') : await fetchCryptoSeries(symbol, 'usd', daysCount)
      lastPrice = usdSeries.at(-1)?.p ?? 0
      lastPriceCurrency = 'USD'
    } catch { lastPrice = 0 }
  } else if (meta?.assetClass === 'STOCK') {
    // Fetch a bit earlier than 'from' to guarantee at least one leading data point for carry-forward
    const fromLead = (()=>{ const d=new Date(from); d.setDate(d.getDate()-5); return d.toISOString().slice(0,10) })()
    const close = await fetchStockCandles(symbol, fromLead, to)
    if (meta.quoteCurrency === 'USD') {
      const usdObj = await getUsdNokMap(from, to)
      const fxPoints: SeriesPoint[] = Object.entries(usdObj).map(([t,p])=>({ t, p: p as number }))
      const fx = carryForwardToDays(fxPoints, days)
      const conv: SeriesPoint[] = (close as SeriesPoint[]).map(p=>({ t: p.t, p: p.p * (fx[p.t] ?? 0) }))
      priceMap = carryForwardToDays(conv, days)
    } else {
      priceMap = carryForwardToDays(close as SeriesPoint[], days)
    }
    lastPrice = (close as SeriesPoint[]).at(-1)?.p ?? 0
    lastPriceCurrency = meta.quoteCurrency === 'USD' ? 'USD' : 'NOK'
  } else {
    priceMap = carryForwardToDays([], days)
  }

  return { priceMap, lastPrice, lastPriceCurrency }
}


