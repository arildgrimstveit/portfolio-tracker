
import { NextRequest, NextResponse } from 'next/server'
import { fetchUsdNok } from '@/lib/adapters/fx/frankfurter'

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url)
  const from = searchParams.get('from')!
  const to = searchParams.get('to')!
  try {
    const rates = await fetchUsdNok(from, to)
    return NextResponse.json({ base: 'USD', quote: 'NOK', rates })
  } catch (e:any) {
    return NextResponse.json({ error: e.message }, { status: 500 })
  }
}
