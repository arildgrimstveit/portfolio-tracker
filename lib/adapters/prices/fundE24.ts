type Point = { t: string; p: number }

function toIso(msOrSec: number): string {
  const ms = msOrSec > 10_000_000_000 ? msOrSec : msOrSec * 1000
  return new Date(ms).toISOString().slice(0,10)
}

async function tryEndpoint(url: URL): Promise<Point[] | null> {
  try {
    const res = await fetch(url.toString(), { headers: { 'accept': 'application/json' } as any, next: { revalidate: 60 * 60 * 6 } })
    if (!res.ok) return null
    const data: any = await res.json()
    // Heuristics: handle a few common shapes
    // 1) { prices: [ [ms, price], ... ] }
    if (Array.isArray(data?.prices)) {
      const arr: any[] = data.prices
      return arr.map((x:any)=>({ t: toIso(Array.isArray(x)?x[0]:x.t), p: Array.isArray(x)?x[1]:x.p })).filter((p: Point)=>Number.isFinite(p.p))
    }
    // 2) { data: [ { time|t: number|string, close|price|p: number }, ... ] }
    if (Array.isArray(data?.data)) {
      return data.data.map((x:any)=>({ t: typeof x.time!=="undefined"? toIso(x.time): (x.t?.slice?.(0,10) ?? String(x.date).slice(0,10)), p: x.close ?? x.price ?? x.p })).filter((p: Point)=>Number.isFinite(p.p))
    }
    // 3) direct array [ [ms, price], ... ]
    if (Array.isArray(data) && Array.isArray(data[0])) {
      return (data as any[]).map((x:any[])=>({ t: toIso(x[0]), p: x[1] })).filter((p: Point)=>Number.isFinite(p.p))
    }
    return null
  } catch { return null }
}

// Tries a handful of likely E24 endpoints for KR-KINGL NAV. Returns daily points in NOK.
async function fetchKronGlobalYahoo(from: string, to: string): Promise<{ points: Point[]; currency?: string }> {
  // Yahoo symbol for Storebrand Kron Indeks Global (KR-KINGL)
  const yahooSymbol = '0P0001NZPA.IR'
  const url = new URL(`https://query1.finance.yahoo.com/v8/finance/chart/${yahooSymbol}`)
  url.searchParams.set('interval', '1d')
  url.searchParams.set('period1', String(Math.floor(new Date(from).getTime()/1000)))
  url.searchParams.set('period2', String(Math.floor(new Date(to).getTime()/1000)))
  const res = await fetch(url, { cache: 'force-cache' })
  if (!res.ok) return { points: [] }
  const j = await res.json()
  const r = j?.chart?.result?.[0]
  const currency: string | undefined = r?.meta?.currency
  const timestamps: number[] = r?.timestamp ?? []
  const closes: number[] = r?.indicators?.quote?.[0]?.close ?? []
  const points: Point[] = timestamps.map((ts: number, i: number) => ({ t: new Date(ts*1000).toISOString().slice(0,10), p: closes[i] as number }))
  return { points: points.filter((p: Point) => Number.isFinite(p.p)), currency }
}

async function fetchKronGlobalE24(from: string, to: string): Promise<Point[]> {
  const candidates: URL[] = []
  const base = 'https://bors.e24.no/api/instrument/KR-KINGL'
  const add = (path: string, params: Record<string,string>) => {
    const u = new URL(base + path)
    Object.entries(params).forEach((entry)=>{
      const k = entry[0] as string
      const v = entry[1] as string
      u.searchParams.set(k, v)
    })
    candidates.push(u)
  }
  // Common patterns seen on similar Nordic sites
  add('/chart', { interval: 'day', from, to })
  add('/history', { interval: 'day', from, to })
  add('/ohlc', { resolution: 'D', from: String(Math.floor(new Date(from).getTime()/1000)), to: String(Math.floor(new Date(to).getTime()/1000)) })

  for (const u of candidates) {
    const pts = await tryEndpoint(u)
    if (pts && pts.length > 0) return pts
  }
  return []
}

async function fetchKronGlobalEodhd(from: string, to: string): Promise<Point[]> {
  const token = process.env.EODHD_API_KEY || process.env.NEXT_PUBLIC_EODHD_KEY
  if (!token) return []
  const url = new URL('https://eodhd.com/api/eod/NO0011101545.EUFUND')
  url.searchParams.set('from', from)
  url.searchParams.set('to', to)
  url.searchParams.set('fmt', 'json')
  url.searchParams.set('api_token', token)
  const res = await fetch(url)
  if (!res.ok) return []
  const rows = await res.json() as any[]
  return (rows ?? []).map((d:any)=>({ t: String(d.date).slice(0,10), p: Number(d.close) })).filter((p: Point)=>Number.isFinite(p.p))
}

export async function fetchKronGlobalNAVWithMeta(from: string, to: string): Promise<{ points: Point[]; currency?: string }> {
  // Try Yahoo (free), then E24, then EODHD
  const y = await fetchKronGlobalYahoo(from, to)
  if (y.points.length > 0) return y
  const e24 = await fetchKronGlobalE24(from, to)
  if (e24.length > 0) return { points: e24, currency: 'NOK' }
  const eod = await fetchKronGlobalEodhd(from, to)
  return { points: eod, currency: 'EUR' }
}

export async function fetchKronGlobalNAV(from: string, to: string): Promise<Point[]> {
  const { points } = await fetchKronGlobalNAVWithMeta(from, to)
  return points
}


