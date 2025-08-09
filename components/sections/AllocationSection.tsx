
'use client'
import { useEffect, useState } from 'react'
import AllocationTreemap from '@/components/charts/AllocationTreemap'

function todayISO(){ return new Date().toISOString().slice(0,10) }
function yearsAgoISO(n:number){ const d=new Date(); d.setFullYear(d.getFullYear()-n); return d.toISOString().slice(0,10) }

export default function AllocationSection({ initial }: { initial: any }) {
  const [data, setData] = useState<any[]>(initial.allocation ?? [])
  useEffect(()=>{
    // Always compute allocation from the latest snapshot of the full history
    const from = 'AUTO'
    const to = todayISO()
    fetch(`/api/nav?from=${from}&to=${to}`).then(r=>r.json()).then(({ snapshots })=>{
      const last = snapshots?.at(-1)
      if (!last) return
      const entries = Object.entries(last.bySymbol || {}) as [string, number][]
      const total = entries.reduce((s, [,v])=>s+v, 0) || 1
      const arr = entries.map(([symbol, valueNok])=>({ symbol, valueNok, weight: (valueNok/total)*100 }))
      arr.sort((a,b)=>b.valueNok - a.valueNok)
      setData(arr)
    }).catch(()=>{})
  },[])
  return (
    <div>
      <h2 className="h1 mb-4">Allocation</h2>
      <AllocationTreemap data={data} />
    </div>
  )
}
