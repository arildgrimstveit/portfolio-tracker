
'use client'
import { create } from 'zustand'

export type RangeKey = '7D'|'1M'|'3M'|'6M'|'1Y'|'3Y'|'5Y'|'10Y'|'ALL'

interface AppState {
  range: RangeKey
  setRange: (r: RangeKey) => void
}

export const useAppStore = create<AppState>((set) => ({
  range: '1Y',
  setRange: (r) => set({ range: r }),
}))
