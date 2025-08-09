
import { transactions } from '@/lib/data/transactions'
import { instrumentMeta } from '@/lib/data/instrumentMeta'
import type { Transaction } from '@/lib/types'

export function investedNokFor(symbol: string, usdNokByDate: Record<string, number>) {
  let total = 0
  for (const t of transactions as unknown as Transaction[]) {
    if (t.symbol !== symbol) continue
    const meta = instrumentMeta[t.symbol]
    if (t.currency === 'NOK') {
      // For crypto and some NOK-denominated contributions (fund/alt/cash), the price is the NOK amount paid
      if (meta?.assetClass === 'CRYPTO' || t.symbol === 'KRON_GLOBAL' || t.symbol === 'CS_KNIFE' || t.symbol === 'BSU') {
        total += t.price
      } else {
        total += t.price * (t.quantity || 1)
      }
    } else if (t.currency === 'USD') {
      const rate = usdNokByDate[t.date]
      if (rate) total += t.price * (t.quantity || 1) * rate
    } else {
      // default: treat as NOK cash amount
      total += t.price
    }
  }
  return total
}

export function quantityFor(symbol: string) {
  return transactions.filter(t=>t.symbol===symbol).reduce((s,t)=>s+t.quantity,0)
}
