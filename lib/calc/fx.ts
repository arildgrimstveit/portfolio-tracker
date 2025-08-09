
import { fetchUsdNok, fetchFxSeries } from '@/lib/adapters/fx/frankfurter'

type FxMap = Record<string, Record<string, number>>
type CacheEntry<T> = { expires: number; data?: T; promise?: Promise<T> }
const FX_CACHE_TTL_MS = 12 * 60 * 60 * 1000 // 12h
const cache = new Map<string, CacheEntry<FxMap>>()

async function getWithCache(key: string, fetcher: () => Promise<FxMap>): Promise<FxMap> {
  const now = Date.now()
  const cached = cache.get(key)
  if (cached && cached.expires > now && cached.data) return cached.data
  if (cached && cached.expires > now && cached.promise) return await cached.promise
  const promise = (async () => {
    const data = await fetcher()
    cache.set(key, { expires: now + FX_CACHE_TTL_MS, data })
    return data
  })()
  cache.set(key, { expires: now + FX_CACHE_TTL_MS, promise })
  return await promise
}

export async function getUsdNokMap(from: string, to: string): Promise<Record<string, number>> {
  const key = `USDNOK:${from}:${to}`
  const raw = await getWithCache(key, () => fetchUsdNok(from, to))
  const map: Record<string, number> = {}
  Object.entries(raw).forEach(([date, obj]) => { map[date] = (obj as any).NOK })
  return map
}

export async function getEurNokMap(from: string, to: string): Promise<Record<string, number>> {
  const key = `EURNOK:${from}:${to}`
  const raw = await getWithCache(key, () => fetchFxSeries('EUR', 'NOK', from, to))
  const map: Record<string, number> = {}
  Object.entries(raw).forEach(([date, obj]) => { map[date] = (obj as any).NOK })
  return map
}
