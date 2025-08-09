
'use client'
import { useEffect, useState } from 'react'
import PortfolioMainChart from '@/components/charts/PortfolioMainChart'
import { useAppStore, type RangeKey } from '@/lib/state/store'

function todayISO(){ return new Date().toISOString().slice(0,10) }
  function yearsAgoISO(n:number){ const d=new Date(); d.setFullYear(d.getFullYear()-n); return d.toISOString().slice(0,10) }
function fromForRange(r: RangeKey): string {
  const end = new Date()
  switch(r){
    case '7D': { const d=new Date(end); d.setDate(d.getDate()-7); return d.toISOString().slice(0,10) }
    case '1M': { const d=new Date(end); d.setDate(d.getDate()-30); return d.toISOString().slice(0,10) }
    case '3M': { const d=new Date(end); d.setDate(d.getDate()-90); return d.toISOString().slice(0,10) }
    case '6M': { const d=new Date(end); d.setDate(d.getDate()-180); return d.toISOString().slice(0,10) }
    case '1Y': return yearsAgoISO(1)
    case '3Y': return yearsAgoISO(3)
    case '5Y': return yearsAgoISO(5)
    default: return 'AUTO'
  }
}

export default function DevelopmentSection({ initial }: { initial: any }) {
  const range = useAppStore(s=>s.range)
  const [points, setPoints] = useState<{t:string;p:number}[]>([])
  useEffect(()=>{
    // Always fetch full history for the Performance graph so users can zoom back to the first investment.
    const from = 'AUTO'
    const to = todayISO()
    // Abort previous request if range changes quickly
    const ctrl = new AbortController()
    fetch(`/api/nav?from=${from}&to=${to}&v=3`, { signal: ctrl.signal }).then(r=>r.json()).then(data=>{
      const pts = (data.snapshots ?? []).map((s:any)=>({ t: s.t, p: s.totalValueNok }))
      setPoints(pts)
    }).catch(()=>{})
    return () => ctrl.abort()
  },[range])
  // Compute visible window based on current range without changing the underlying data (always all-time)
  function computeVisibleFrom(r: RangeKey): string | undefined {
    const end = new Date()
    const to = todayISO()
    const go = (days:number) => { const d = new Date(end); d.setDate(d.getDate()-days); return d.toISOString().slice(0,10) }
    switch(r){
      case '7D': return go(7)
      case '1M': return go(30)
      case '3M': return go(90)
      case '6M': return go(180)
      case '1Y': return go(365)
      case '3Y': return go(365*3)
      case '5Y': return go(365*5)
      default: return undefined
    }
  }
  const visibleFrom = computeVisibleFrom(range)
  const visibleTo = todayISO()

  return (
    <div>
      <h2 className="h1 mb-4">Performance</h2>
      <PortfolioMainChart points={points} visibleFrom={visibleFrom} visibleTo={visibleTo} />
    </div>
  )
}
