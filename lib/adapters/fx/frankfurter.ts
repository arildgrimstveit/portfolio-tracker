
export async function fetchFxSeries(base: string, symbols: string, from: string, to: string) {
  const url = `https://api.frankfurter.app/${from}..${to}?from=${base}&to=${symbols}`
  const res = await fetch(url, { next: { revalidate: 60 * 60 * 6 } }) // 6h cache
  if (!res.ok) throw new Error('FX fetch failed')
  const data = await res.json()
  // data.rates: { '2024-01-01': { NOK: 10.5 }, ... }
  return data.rates as Record<string, Record<string, number>>
}

export async function fetchUsdNok(from: string, to: string) {
  return fetchFxSeries('USD', 'NOK', from, to)
}
