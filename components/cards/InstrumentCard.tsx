
/* eslint-disable */
'use client'
// @ts-nocheck
import Sparkline from '@/components/charts/Sparkline'
import { transactions } from '@/lib/data/transactions'
import { useEffect, useMemo, useState } from 'react'
import type { RangeKey } from '@/lib/state/store'

export default function InstrumentCard({ symbol, name, valueNok, plNok, plPct, data, lastPrice, lastPriceCurrency, ticker }: { symbol: string; name: string; valueNok: number; plNok: number; plPct: number; data: {t:string;p:number}[]; lastPrice?: number; lastPriceCurrency?: 'USD'|'NOK'; ticker?: string }) {
  const pos = plNok >= 0
  const [range, setRange] = useState<RangeKey>('1Y')
  const [allSeries, setAllSeries] = useState(data)
  const [series, setSeries] = useState(data)

  function downsampleSeries(
    arr: { t: string; p: number }[],
    maxPoints = 420,
    keepDates?: Set<string>
  ) {
    if (!Array.isArray(arr) || arr.length <= maxPoints) return arr
    const step = Math.ceil(arr.length / maxPoints)
    const out: { t: string; p: number }[] = []
    for (let i = 0; i < arr.length; i += step) out.push(arr[i])
    if (out[out.length-1]?.t !== arr[arr.length-1]?.t) out.push(arr[arr.length-1])
    // Ensure important dates (e.g., buy transactions) are present even if skipped by sampling
    if (keepDates && keepDates.size > 0) {
      const existing = new Set(out.map(p=>p.t))
      for (const p of arr) {
        if (keepDates.has(p.t) && !existing.has(p.t)) {
          out.push(p)
          existing.add(p.t)
        }
      }
      out.sort((a,b)=>a.t.localeCompare(b.t))
    }
    return out
  }

  function todayISO(){ return new Date().toISOString().slice(0,10) }
  function addDays(d: Date, n: number){ const x = new Date(d); x.setDate(x.getDate()+n); return x }
  function fromForRange(r: RangeKey): string {
    const end = new Date()
    switch(r){
      case '7D': return addDays(end, -7).toISOString().slice(0,10)
      case '1M': return addDays(end, -30).toISOString().slice(0,10)
      case '3M': return addDays(end, -90).toISOString().slice(0,10)
      case '6M': return addDays(end, -180).toISOString().slice(0,10)
      case '1Y': { const d=new Date(end); d.setFullYear(d.getFullYear()-1); return d.toISOString().slice(0,10) }
      case '3Y': { const d=new Date(end); d.setFullYear(d.getFullYear()-3); return d.toISOString().slice(0,10) }
      case '5Y': { const d=new Date(end); d.setFullYear(d.getFullYear()-5); return d.toISOString().slice(0,10) }
      case '10Y': { const d=new Date(end); d.setFullYear(d.getFullYear()-10); return d.toISOString().slice(0,10) }
      default: return addDays(end, -365).toISOString().slice(0,10)
    }
  }

  const to = useMemo(()=>todayISO(),[])

  // Lazy-fetch extended history only when user selects 3Y/5Y/10Y, to avoid overriding a correct 1Y view on load
  useEffect(()=>{
    if (!(range === '3Y' || range === '5Y' || range === '10Y')) return
    const ctrl = new AbortController()
    // If 10Y and earliest transaction exists, fetch exactly from that earliest date for this symbol
    const wantFrom = (()=>{
      if (range !== '10Y') return fromForRange(range)
      try {
        const txs = (transactions as readonly any[]).filter(t=>t.symbol===symbol)
        if (txs.length === 0) return fromForRange(range)
        return txs.reduce((min:any,t:any)=> t.date < min ? t.date : min, txs[0].date)
      } catch { return fromForRange(range) }
    })()
    const prev = (allSeries && allSeries.length > 0) ? allSeries : (data || [])
    const haveFrom = prev && prev.length > 0 ? prev[0].t : undefined
    const needFetch = !haveFrom || (haveFrom > wantFrom)
    if (!needFetch) return
    fetch(`/api/instrument?symbol=${symbol}&from=${wantFrom}&to=${to}`, { signal: ctrl.signal })
      .then(r=>r.json())
      .then(json => {
        if (!json?.series) return
        const basePrev = (allSeries && allSeries.length > 0) ? allSeries : (data || [])
        if (basePrev && basePrev.length > 0) {
          const map = new Map<string, number>()
          for (const p of json.series as any[]) map.set(p.t, p.p)
          for (const p of basePrev as any[]) map.set(p.t, p.p) // prefer previous on overlap
          const merged = Array.from(map.entries()).map(([t,p])=>({ t, p })).sort((a,b)=>a.t.localeCompare(b.t))
          setAllSeries(merged as any)
        } else {
          setAllSeries(json.series)
        }
      })
      .catch(()=>{})
    return () => ctrl.abort()
  }, [symbol, to, range, allSeries, data])

  // Update displayed series when range or data sources change
  useEffect(()=>{
    const base = (allSeries && allSeries.length > 0) ? allSeries : (data || [])
    const from = fromForRange(range)
    let next = base.filter((d:any)=> d.t >= from && d.t <= to)
    // Trim leading nulls, but DO NOT trim past the earliest transaction's nearest priced day within the window
    if (next.length > 0) {
      let k = 0
      while (k < next.length && (next[k] == null || next[k].p == null)) k++
      // Find earliest tx date for this symbol within [from, to]
      const earliestTxDate = (() => {
        try {
          const txs = (transactions as readonly any[]).filter(t => t.symbol === symbol && t.date >= from && t.date <= to)
          if (!txs || txs.length === 0) return undefined
          return txs.reduce((min:any, t:any)=> t.date < min ? t.date : min, txs[0].date)
        } catch { return undefined }
      })()
      if (earliestTxDate) {
        const idxExact = next.findIndex((p:any)=>p && p.t === earliestTxDate)
        if (idxExact >= 0) {
          k = Math.min(k, idxExact)
        } else {
          // Find nearest available priced index to the earliest tx date
          let approx = -1
          for (let i = 0; i < next.length; i++) { if ((next as any)[i].t >= earliestTxDate) { approx = i; break } }
          if (approx === -1) approx = next.length - 1
          let best: number | null = null
          let radius = 0
          const maxSpan = 120
          while (radius <= maxSpan && best == null) {
            const left = approx - radius
            const right = approx + radius
            if (left >= 0) { const v = (next as any)[left]?.p; if (Number.isFinite(v)) best = left }
            if (best == null && right < next.length) { const v = (next as any)[right]?.p; if (Number.isFinite(v)) best = right }
            radius++
          }
          if (best != null) k = Math.min(k, best)
        }
      }
      next = next.slice(k)
    }
    let view = next.length > 0 ? next : base
    // BTC 10Y: ensure earliest BTC transaction date exists in the series so markers have a valid X category
    if (symbol === 'BTC' && range === '10Y') {
      try {
        const txAll = (transactions as readonly any[]).filter(t=>t.symbol==='BTC')
        if (txAll.length > 0) {
          const earliest = txAll.reduce((min:any,t:any)=> t.date < min ? t.date : min, txAll[0].date)
          if (earliest >= from && earliest <= to) {
            const firstValIdx = view.findIndex((p:any)=>Number.isFinite(p?.p))
            if (firstValIdx >= 0) {
              const leftMostT = (view as any)[firstValIdx].t
              const leftMostP = (view as any)[firstValIdx].p
              // Ensure both the earliest tx date and left-most priced day exist for stable alignment
              if (!view.some((p:any)=>p.t === earliest)) {
                view = [...view, { t: earliest, p: leftMostP }]
              }
              if (!view.some((p:any)=>p.t === leftMostT)) {
                view = [...view, { t: leftMostT, p: leftMostP }]
              }
              view = view.sort((a:any,b:any)=>a.t.localeCompare(b.t))
            }
          }
        }
      } catch {}
    }
    // Build set of important dates, and ensure each tx date exists in the view by injecting a point at the nearest priced day
    const txsInWindow = (transactions as readonly any[])
      .filter(t => t.symbol === symbol && t.date >= from && t.date <= to)
    let indexByDateView = new Map<string, number>()
    for (let i = 0; i < view.length; i++) indexByDateView.set((view as any)[i].t, i)
    function findNearestIndexInView(dateISO: string): number | null {
      if (indexByDateView.has(dateISO)) return indexByDateView.get(dateISO) as number
      // first index with t >= dateISO
      let approx = -1
      for (let i = 0; i < view.length; i++) { if ((view as any)[i].t >= dateISO) { approx = i; break } }
      if (approx === -1) approx = view.length - 1
      let best: number | null = null
      let radius = 0
      const maxSpan = 30
      while (radius <= maxSpan && best == null) {
        const left = approx - radius
        const right = approx + radius
        if (left >= 0) { const v = (view as any)[left]?.p; if (Number.isFinite(v)) best = left }
        if (best == null && right < view.length) { const v = (view as any)[right]?.p; if (Number.isFinite(v)) best = right }
        radius++
      }
      return best
    }
    // Inject missing tx dates into the view so X axis contains exact tx dates
    for (const tx of txsInWindow) {
      if (!indexByDateView.has(tx.date)) {
        const idx = findNearestIndexInView(tx.date)
        if (idx != null && idx >= 0) {
          const nearest = (view as any)[idx]
          const price = nearest?.p
          if (Number.isFinite(price)) {
            view = [...view, { t: tx.date, p: price }].sort((a:any,b:any)=>a.t.localeCompare(b.t))
            // rebuild index map after injection
            indexByDateView = new Map<string, number>()
            for (let i = 0; i < view.length; i++) indexByDateView.set((view as any)[i].t, i)
          }
        }
      }
    }
    // Also, if BTC 10Y and earliest BTC tx date is within window, ensure it exists even if not in txsInWindow due to earlier trim
    if (symbol==='BTC' && range==='10Y') {
      try {
        const txAll = (transactions as readonly any[]).filter(t=>t.symbol==='BTC')
        if (txAll.length > 0) {
          const earliest = txAll.reduce((min:any,t:any)=> t.date < min ? t.date : min, txAll[0].date)
          if (earliest >= from && earliest <= to && !indexByDateView.has(earliest)) {
            const idx = findNearestIndexInView(earliest)
            if (idx != null && idx >= 0) {
              const nearest = (view as any)[idx]
              const price = nearest?.p
              if (Number.isFinite(price)) {
                view = [...view, { t: earliest, p: price }].sort((a:any,b:any)=>a.t.localeCompare(b.t))
                indexByDateView = new Map<string, number>()
                for (let i = 0; i < view.length; i++) indexByDateView.set((view as any)[i].t, i)
              }
            }
          }
        }
      } catch {}
    }
    const keepDates = new Set<string>()
    for (const tx of txsInWindow) {
      const idx = findNearestIndexInView(tx.date)
      if (idx != null && idx >= 0) keepDates.add((view as any)[idx].t)
    }
    // On 10Y, also keep the nearest priced day to the earliest historical tx (e.g., 2018) so downsampling never drops it
    if (range === '10Y') {
      try {
        const btcT = (transactions as readonly any[]).filter(t=>t.symbol===symbol)
        if (btcT.length > 0) {
          const earliest = btcT.reduce((min:any,t:any)=> t.date < min ? t.date : min, btcT[0].date)
          const idx = findNearestIndexInView(earliest)
          if (idx != null && idx >= 0) keepDates.add((view as any)[idx].t)
        }
      } catch {}
    }
    const isBTC10Y = symbol === 'BTC' && range === '10Y'
    const maxPts = range === '10Y' ? 4000 : 420
    const finalSeries = isBTC10Y ? view : downsampleSeries(view, maxPts, keepDates)
    setSeries(finalSeries)

    // If requested range predates what we have locally, fetch that specific window for faster feedback
    const needMoreHistory = base.length > 0 && base[0].t > from
    if (needMoreHistory) {
      const ctrl = new AbortController()
      // Add a cache-busting query to avoid 304s returning a shorter cached range
      fetch(`/api/instrument?symbol=${symbol}&from=${from}&to=${to}&v=range`, { signal: ctrl.signal })
        .then(r=>r.json())
        .then(json => {
          if (!json?.series) return
          // Merge into allSeries if it extends earlier
          try {
            const mergedMap = new Map<string, number>()
            for (const p of json.series as any[]) mergedMap.set(p.t, p.p)
            for (const p of allSeries || []) mergedMap.set(p.t, p.p)
            const merged = Array.from(mergedMap.entries()).map(([t,p])=>({ t, p })).sort((a,b)=>a.t.localeCompare(b.t))
            setAllSeries(merged as any)
          } catch {}
        })
        .catch(()=>{})
      return () => ctrl.abort()
    }
  }, [range, allSeries, data, to])

  // If prop `data` changes (e.g., initial 1Y load from parent), reflect it until full history arrives
  useEffect(()=>{
    if (!allSeries || allSeries.length === 0) {
      setSeries(Array.isArray(data) && data.length ? data : [])
    }
  }, [data])

  const btn = (key: RangeKey) => (
    <button
      key={key}
      onClick={()=>setRange(key)}
      className={
        `px-2 py-1 rounded-md text-xs transition-colors border border-neutral-700/40 ${range===key ? 'bg-[#A86F00] text-black' : 'text-neutral-400 hover:bg-[#F2A900] hover:text-black/90 hover:bg-opacity-20'}`
      }
    >{key}</button>
  )

  // Build buy markers from transactions matching this symbol within current series window
  const markers = useMemo(()=>{
    try {
      const base = series || []
      if (!Array.isArray(base) || base.length === 0) return [] as any[]
      const dates = new Set(base.map((p:any)=>p.t))
      const seriesStart: string | undefined = (base as any[])[0]?.t
      const seriesEnd: string | undefined = (base as any[])[(base as any[]).length - 1]?.t
      const txAll = (transactions as readonly any[]).filter(t=>t.symbol===symbol)
      // For BTC 10Y, include all BTC txs so earliest 2018 is considered even if seriesStart is slightly later during async load
      const txs = (symbol==='BTC' && range==='10Y')
        ? txAll
        : txAll.filter(t => (!seriesStart || t.date >= seriesStart) && (!seriesEnd || t.date <= seriesEnd))
      const indexByDate = new Map<string, number>()
      for (let i = 0; i < base.length; i++) indexByDate.set((base as any)[i].t, i)
      
      function findNearestIndexFor(dateISO: string): number | null {
        if (indexByDate.has(dateISO)) return indexByDate.get(dateISO) as number
        // Find the first index with t >= dateISO (simple linear scan is fine for small arrays)
        let approx = -1
        for (let i = 0; i < base.length; i++) { if ((base as any)[i].t >= dateISO) { approx = i; break } }
        if (approx === -1) approx = base.length - 1
        // Search around approx up to 30 points each direction for a finite price
        const maxSpan = 30
        let best: number | null = null
        let radius = 0
        while (radius <= maxSpan && best == null) {
          const left = approx - radius
          const right = approx + radius
          if (left >= 0) { const v = (base as any)[left]?.p; if (Number.isFinite(v)) best = left }
          if (best == null && right < base.length) { const v = (base as any)[right]?.p; if (Number.isFinite(v)) best = right }
          radius++
        }
        return best
      }
      const byDate: Record<string, { t: string; p: number; quantity?: number; txPrice?: number; currency?: string }> = {}
      for (const tx of txs) {
        const d = tx.date
        // Choose a placement index aligned to the series X-axis
        let placeIdx: number | null = null
        if (dates.has(d)) placeIdx = indexByDate.get(d) as number
        else placeIdx = findNearestIndexFor(d)
        // Clamp placement to visible window to avoid markers being drawn at the extreme right when outside view
        if (placeIdx != null) {
          if (placeIdx < 0) placeIdx = 0
          if (placeIdx >= base.length) placeIdx = base.length - 1
        }
        if (placeIdx == null) continue
        const placePoint = (base as any)[placeIdx]
        const placeT = placePoint?.t
        const placeP = placePoint?.p
        if (!Number.isFinite(placeP)) continue
        const key = d // use the exact transaction date as the marker key/position
        if (!byDate[key]) byDate[key] = { t: d, p: placeP as number, quantity: 0, txPrice: tx.price, currency: tx.currency }
        byDate[key].quantity = (byDate[key].quantity ?? 0) + (tx.quantity ?? 0)
        // keep last txPrice/currency for the date
        byDate[key].txPrice = tx.price
        byDate[key].currency = tx.currency
      }
      // Ensure each original transaction date results in one plotted marker at its exact date (now injected into the series if missing)
      // No extra fallback placement: markers are positioned at the nearest available date to their transaction date
      return Object.values(byDate)
    } catch { return [] as any[] }
  }, [series, symbol, range])

  return (
    <div className="rounded-xl border p-4 space-y-2">
      <div className="flex items-start justify-between">
        <div>
          <div className="font-semibold text-base">{symbol}</div>
          {typeof lastPrice === 'number' && lastPrice > 0 ? (
            <div className="text-sm text-neutral-400 mt-1">{new Intl.NumberFormat('no-NO', { maximumFractionDigits: 2 }).format(lastPrice)} {lastPriceCurrency || 'USD'}</div>
          ) : null}
        </div>
        <div className="text-right">
          <div className="text-base font-bold">{new Intl.NumberFormat('no-NO', { style:'currency', currency:'NOK', maximumFractionDigits:0 }).format(valueNok)}</div>
          <div className={`${pos ? 'pos' : 'neg'} text-sm mt-1`}>{pos?'+':''}{new Intl.NumberFormat('no-NO', { style:'currency', currency:'NOK', maximumFractionDigits:0 }).format(plNok)} ({pos?'+':''}{new Intl.NumberFormat('no-NO', { maximumFractionDigits:2 }).format(plPct)}%)</div>
        </div>
      </div>
      <Sparkline data={series} markers={markers} />
      <div className="flex flex-wrap gap-1 justify-center">
        {['7D','1M','3M','6M','1Y','3Y','5Y', ...(symbol==='BTC' ? ['10Y'] : [])].map(k=>btn(k as RangeKey))}
      </div>
    </div>
  )
}
