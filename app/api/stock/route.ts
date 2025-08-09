
import { NextRequest, NextResponse } from 'next/server'
import { fetchStockCandles } from '@/lib/adapters/prices/stocksFinnhub'

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url)
  const symbol = searchParams.get('symbol')!
  const from = searchParams.get('from')!
  const to = searchParams.get('to')!
  try {
    const points = await fetchStockCandles(symbol, from, to)
    return NextResponse.json({ symbol, points })
  } catch (e:any) {
    return NextResponse.json({ error: e.message }, { status: 500 })
  }
}
