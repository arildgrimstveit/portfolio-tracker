
'use client'
import { useEffect, useMemo, useState } from 'react'
import { useAppStore, type RangeKey } from '@/lib/state/store'

function todayISO(){ return new Date().toISOString().slice(0,10) }
function yearsAgoISO(n:number){ const d=new Date(); d.setFullYear(d.getFullYear()-n); return d.toISOString().slice(0,10) }

  function fromForRange(r: RangeKey): string {
  const end = new Date()
  switch(r){
    case '7D': return yearsAgoISO(0) && new Date(end.setDate(end.getDate()-7)).toISOString().slice(0,10)
    case '1M': return new Date(new Date().setDate(new Date().getDate()-30)).toISOString().slice(0,10)
    case '3M': return new Date(new Date().setDate(new Date().getDate()-90)).toISOString().slice(0,10)
    case '6M': return new Date(new Date().setDate(new Date().getDate()-180)).toISOString().slice(0,10)
    case '1Y': return yearsAgoISO(1)
    case '3Y': return yearsAgoISO(3)
    case '5Y': return yearsAgoISO(5)
    case 'ALL': return 'ALL'
    default: return yearsAgoISO(10)
  }
}

export default function TitleSection({ initial }: { initial: any }) {
  const { range, setRange } = useAppStore(s=>({ range: s.range, setRange: s.setRange }))
  const [snapshots, setSnapshots] = useState<{t:string; totalValueNok:number}[]>(initial.snapshots ?? [])
  const [total, setTotal] = useState<number>(initial.snapshots?.at(-1)?.totalValueNok ?? 0)
  const [deltaPct, setDeltaPct] = useState<number>(0)
  const [deltaNok, setDeltaNok] = useState<number>(0)
  const pos = deltaNok >= 0
  const symbols: string[] = Object.keys(initial.positions || {})

  // Load once with long range; reuse for fast button updates
  useEffect(()=>{
    const to = todayISO()
    // Always load full history so totals and deltas can reference any range
    fetch(`/api/nav?from=AUTO&to=${to}&v=3`)
      .then(r=>r.json())
      .then(({ snapshots })=>{
        const snaps = snapshots || []
        setSnapshots(snaps)
        const lastTotal = snaps.at(-1)?.totalValueNok ?? 0
        setTotal(lastTotal)
      })
      .catch(()=>{})
  }, [])

  // Recompute deltas when range or snapshots change
  useEffect(()=>{
    if (!snapshots || snapshots.length === 0) { setDeltaNok(0); setDeltaPct(0); return }
    const toIdx = snapshots.length - 1
    const toVal = snapshots[toIdx].totalValueNok
    const fromDate = fromForRange(range)
    const fromIdx = range === 'ALL' ? 0 : Math.max(0, snapshots.findIndex(s => s.t >= fromDate))
    const fromVal = fromIdx >= 0 ? snapshots[fromIdx].totalValueNok : snapshots[0].totalValueNok
    const dN = toVal - fromVal
    setDeltaNok(dN)
    const dP = fromVal !== 0 ? (dN / fromVal) * 100 : 0
    setDeltaPct(dP)
  }, [range, snapshots])

  const btn = (key: RangeKey) => (
    <button
      key={key}
      onClick={()=>setRange(key)}
      className={`px-2 py-1 rounded-md text-xs transition-colors border border-neutral-700/40 ${range===key ? 'bg-[#A86F00] text-black' : 'text-neutral-400 hover:bg-[#F2A900] hover:text-black/90 hover:bg-opacity-20'}`}
    >{key}</button>
  )

  return (
    <div>
      <div>
        <h1 className="h1">Total Value</h1>
        <div className="flex items-baseline gap-3">
          <div className="text-3xl font-bold">{new Intl.NumberFormat('no-NO', { style:'currency', currency:'NOK', maximumFractionDigits:0 }).format(total)}</div>
          <div className={`${pos ? 'pos' : 'neg'} text-sm font-medium`}>
            {pos ? '+' : ''}{new Intl.NumberFormat('no-NO', { style:'currency', currency:'NOK', maximumFractionDigits:0 }).format(deltaNok)} ({pos ? '+' : ''}{new Intl.NumberFormat('no-NO', { maximumFractionDigits: 2 }).format(deltaPct)}%)
          </div>
        </div>
      </div>
      <div className="flex flex-wrap gap-1 mt-3">{['7D','1M','3M','6M','1Y','3Y','5Y','ALL'].map(k=>btn(k as RangeKey))}</div>
    </div>
  )
}
