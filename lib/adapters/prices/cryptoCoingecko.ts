
const idMap: Record<string, string> = { BTC: 'bitcoin', SOLANA: 'solana' }

function fetchWithTimeout(input: RequestInfo | URL, init: RequestInit = {}, ms = 3500): Promise<Response> {
  const ctrl = new AbortController()
  const id = setTimeout(() => ctrl.abort(), ms)
  // CoinGecko increasingly requires a demo/pro key header. Use env key if provided; otherwise use demo header.
  const demoKey = process.env.COINGECKO_DEMO_KEY || 'CG-DATA-API'
  const proKey = process.env.COINGECKO_API_KEY || process.env.NEXT_PUBLIC_COINGECKO_API_KEY
  const headers: Record<string, string> = {
    ...(init.headers as any),
    ...(proKey ? { 'x-cg-pro-api-key': proKey } : { 'x-cg-demo-api-key': demoKey }),
  }
  return fetch(input, { ...init, headers, signal: ctrl.signal }).finally(() => clearTimeout(id))
}

export async function fetchCryptoSeries(symbol: string, vs: 'nok'|'usd', days: number | 'max') {
  const id = idMap[symbol]
  if (!id) throw new Error('Unknown crypto symbol')
  const url = new URL(`https://api.coingecko.com/api/v3/coins/${id}/market_chart`)
  url.searchParams.set('vs_currency', vs)
  url.searchParams.set('days', String(days))
  const res = await fetchWithTimeout(url, { next: { revalidate: 60 * 60 * 1 } }) // 1h cache
  if (!res.ok) throw new Error('CoinGecko fetch failed')
  const data = await res.json()
  // data.prices => [ [ms, price], ... ]
  const points = (data.prices as [number, number][])?.map(([ms, price]) => ({
    t: new Date(ms).toISOString().slice(0,10),
    p: price
  })) ?? []
  return points
}

export async function fetchCryptoRangeSeries(symbol: string, vs: 'nok'|'usd', fromIso: string, toIso: string) {
  const id = idMap[symbol]
  if (!id) throw new Error('Unknown crypto symbol')
  const from = Math.floor(new Date(fromIso).getTime()/1000)
  const to = Math.floor(new Date(toIso).getTime()/1000)
  const url = new URL(`https://api.coingecko.com/api/v3/coins/${id}/market_chart/range`)
  url.searchParams.set('vs_currency', vs)
  url.searchParams.set('from', String(from))
  url.searchParams.set('to', String(to))
  const res = await fetchWithTimeout(url, { next: { revalidate: 60 * 60 * 1 } })
  if (!res.ok) throw new Error('CoinGecko range fetch failed')
  const data = await res.json()
  const points = (data.prices as [number, number][])?.map(([ms, price]) => ({
    t: new Date(ms).toISOString().slice(0,10),
    p: price
  })) ?? []
  return points
}
