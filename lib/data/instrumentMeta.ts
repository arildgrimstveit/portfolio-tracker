
import { InstrumentMeta } from '@/lib/types'

export const instrumentMeta: Record<string, InstrumentMeta> = {
  NVDA: { symbol: 'NVDA', name: 'NVIDIA', assetClass: 'STOCK', quoteCurrency: 'USD' },
  AAPL: { symbol: 'AAPL', name: 'Apple', assetClass: 'STOCK', quoteCurrency: 'USD' },
  AMD:  { symbol: 'AMD',  name: 'AMD', assetClass: 'STOCK', quoteCurrency: 'USD' },
  GOOG: { symbol: 'GOOG', name: 'Alphabet', assetClass: 'STOCK', quoteCurrency: 'USD' },
  HOOD: { symbol: 'HOOD', name: 'Robinhood', assetClass: 'STOCK', quoteCurrency: 'USD' },
  KOG:  { symbol: 'KOG',  name: 'Kongsberg Gruppen', assetClass: 'STOCK', quoteCurrency: 'NOK' },
  BTC:  { symbol: 'BTC',  name: 'Bitcoin', assetClass: 'CRYPTO', quoteCurrency: 'USD' },
  SOLANA:{ symbol: 'SOLANA', name: 'Solana', assetClass: 'CRYPTO', quoteCurrency: 'USD' },
  BSU:  { symbol: 'BSU',  name: 'BSU Account', assetClass: 'CASH', quoteCurrency: 'NOK' },
  KRON_GLOBAL: { symbol: 'KRON_GLOBAL', name: 'KR-KINGL', assetClass: 'FUND', quoteCurrency: 'NOK' },
  CS_KNIFE: { symbol: 'CS_KNIFE', name: 'Karambit Black Laminate', assetClass: 'ALT', quoteCurrency: 'NOK' },
}

export const symbolMapFinnhub: Record<string, string> = {
  NVDA: 'NVDA',
  AAPL: 'AAPL',
  AMD: 'AMD',
  GOOG: 'GOOG',
  HOOD: 'HOOD',
  // Oslo Børs uses .OL on Finnhub
  KOG: 'KOG.OL',
}
