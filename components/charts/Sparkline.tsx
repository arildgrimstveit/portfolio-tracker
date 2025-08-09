// @ts-nocheck
/* eslint-disable */
'use client'
import { ResponsiveContainer, ComposedChart, Area, XAxis, YAxis, Scatter } from 'recharts'
import { useId, useMemo, useState } from 'react'

type Marker = { t: string; p: number; quantity?: number; txPrice?: number; currency?: string }

export default function Sparkline({ data, markers }: { data: { t: string; p: number }[]; markers?: Marker[] }) {
  const id = useId()
  const [hoveredIndex, setHoveredIndex] = useState<number | null>(null)
  const [hoveredInfo, setHoveredInfo] = useState<null | { x: number; y: number; date: string; qty?: number; price?: number; ccy?: string }>(null)
  // Trim leading nulls so instruments that don't have full 5Y history (e.g., SOLANA) don't render a flat baseline
  const trimmed = useMemo(() => {
    if (!Array.isArray(data)) return [] as any[]
    let i = 0
    while (i < data.length && (data[i] == null || data[i].p == null)) i++
    return data.slice(i)
  }, [data])

  const filtered = useMemo(() => trimmed.filter((d:any) => d && d.p != null), [trimmed])

  const color = useMemo(() => {
    const arr: any[] = filtered
    if (!arr?.length) return '#8884d8'
    const firstValid = arr.find((d:any) => Number.isFinite(d.p) && d.p > 0)?.p ?? arr[0].p
    const lastValid = [...arr].reverse().find((d:any) => Number.isFinite(d.p) && d.p > 0)?.p ?? arr[arr.length-1].p
    return lastValid >= firstValid ? '#089981' : '#f23645'
  }, [filtered])
  const markerData = Array.isArray(markers) ? markers.filter(m=>m && m.t && Number.isFinite(m.p)) : []
  const markerByDate = new Map<string, any>(markerData.map(m => [m.t, m]))
  // Build augmented data so Scatter can use dataKey to align with XAxis categories
  const augmented = useMemo(() => {
    return (filtered as any[]).map((d:any) => {
      const mk = markerByDate.get(d.t)
      if (mk) {
        const priceForMarker = Number.isFinite(mk.p) ? mk.p : d.p
        return { ...d, markerP: priceForMarker, markerQ: mk.quantity, markerPrice: mk.txPrice, markerCurrency: mk.currency }
      }
      return { ...d, markerP: null }
    })
  }, [filtered, markers])

  // Custom marker shape: small visible dot with a larger invisible hit area to improve hoverability
  const renderMarker = (props: any) => {
    const {
      cx,
      cy,
      fill,
      onMouseEnter,
      onMouseLeave,
      onMouseOver,
      onMouseOut,
      onMouseMove,
      onClick,
      index,
    } = props || {}
    if (cx == null || cy == null) return null
    const isHovered = hoveredIndex === index
    const r = isHovered ? 3.5 : 2.5
    const payload = (props && props.payload) || {}
    const qty = payload.markerQ
    const price = payload.markerPrice
    const ccy = payload.markerCurrency
    const date = payload.t
    const showable = typeof qty !== 'undefined' || typeof price !== 'undefined'
    const handleEnter = (e: any) => {
      setHoveredIndex(index ?? null)
      if (showable && cx != null && cy != null) setHoveredInfo({ x: cx, y: cy, date, qty, price, ccy })
      if (onMouseEnter) onMouseEnter(e)
    }
    const handleLeave = (e: any) => {
      setHoveredIndex(null)
      setHoveredInfo(null)
      if (onMouseLeave) onMouseLeave(e)
    }
    const handleOver = (e: any) => { if (onMouseOver) onMouseOver(e) }
    const handleOut = (e: any) => { if (onMouseOut) onMouseOut(e) }
    const handleMove = (e: any) => {
      // Avoid re-setting state on every mouse move to prevent flicker
      if (onMouseMove) onMouseMove(e)
    }
    return (
      <g>
        <circle cx={cx} cy={cy} r={r} fill={fill} stroke="#000000" strokeWidth={1.25} style={{ transition: 'r 120ms ease-out' }} />
        <circle
          cx={cx}
          cy={cy}
          r={36}
          fill="transparent"
          stroke="transparent"
          onMouseEnter={handleEnter}
          onMouseLeave={handleLeave}
          onMouseOver={handleOver}
          onMouseOut={handleOut}
          onMouseMove={handleMove}
          onClick={onClick}
          pointerEvents="all"
          style={{ cursor: 'pointer' }}
        />
      </g>
    )
  }

  return (
    <div className="w-full h-24 relative">
      <ResponsiveContainer>
        <ComposedChart data={augmented as any}>
          <XAxis dataKey="t" hide />
          <YAxis hide domain={[ 'dataMin', 'dataMax' ]} />
          <Area
            type="monotone"
            dataKey="p"
            stroke={color}
            strokeWidth={2}
            fill="none"
            isAnimationActive={false}
            animationDuration={220}
            animationEasing="ease-out"
            dot={false}
            activeDot={false}
            connectNulls={false}
          />
          {markerData.length > 0 ? (
            <Scatter
              name="Buys"
              dataKey="markerP"
              fill="#F2A900"
              shape={renderMarker}
              isAnimationActive={false}
            />
          ) : null}
        </ComposedChart>
      </ResponsiveContainer>
      {hoveredInfo ? (
        <div
          className="absolute z-10 rounded-md bg-black/80 text-xs text-neutral-200 px-2 py-1 border border-neutral-700/40"
          style={{ left: hoveredInfo.x, top: hoveredInfo.y - 16, transform: 'translate(-50%, -100%)', pointerEvents: 'none' }}
        >
          <div>{(() => { try { const [y,m,d] = (hoveredInfo.date || '').split('-'); return `${d}/${m}/${(y||'').slice(2)}` } catch { return hoveredInfo.date } })()}</div>
          {typeof hoveredInfo.qty !== 'undefined' ? (<div>Qty: {hoveredInfo.qty}</div>) : null}
          {typeof hoveredInfo.price !== 'undefined' ? (
            <div>{new Intl.NumberFormat('no-NO', { minimumFractionDigits: 1, maximumFractionDigits: 1 }).format(hoveredInfo.price)} {hoveredInfo.ccy || ''}</div>
          ) : null}
        </div>
      ) : null}
    </div>
  )
}
