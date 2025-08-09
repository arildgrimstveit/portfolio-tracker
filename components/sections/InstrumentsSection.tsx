
'use client'
import InstrumentCard from '@/components/cards/InstrumentCard'
import { useEffect, useState } from 'react'
import { instrumentMeta } from '@/lib/data/instrumentMeta'

function todayISO(){ return new Date().toISOString().slice(0,10) }
function yearsAgoISO(n:number){ const d=new Date(); d.setFullYear(d.getFullYear()-n); return d.toISOString().slice(0,10) }

export default function InstrumentsSection({ initial }: { initial: any }) {
  const symbols = Object.keys(initial.positions || {})
  const [cards, setCards] = useState<any[]>(
    symbols.map(s => ({
      symbol: s,
      ticker: null,
      name: instrumentMeta[s]?.name ?? s,
      valueNok: 0,
      plNok: 0,
      plPct: 0,
      data: [],
    }))
  )

  useEffect(()=>{
    const from = yearsAgoISO(1); const to = todayISO()
    // Fire requests concurrently but update each card as soon as its data arrives
    symbols.forEach(async (s) => {
      try {
        const res = await fetch(`/api/instrument?symbol=${s}&from=${from}&to=${to}`)
        const data = await res.json()
        if (data.error) throw new Error(data.error)
        const payload = {
          symbol: s,
          ticker: null,
          name: instrumentMeta[s]?.name ?? s,
          valueNok: Math.round(data.valueNok),
          plNok: Math.round(data.plNok),
          plPct: data.plPct,
          data: data.series,
          lastPrice: data.lastPrice,
          lastPriceCurrency: data.lastPriceCurrency,
        }
        setCards(prev => prev.map(c => c.symbol === s ? payload : c))
      } catch {
        // leave placeholder on failure
      }
    })
  },[])

  return (
    <div>
      <h2 className="h1 mb-4">Instruments</h2>
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {cards.map((c:any) => <InstrumentCard key={c.symbol} {...c} />)}
      </div>
    </div>
  )
}
