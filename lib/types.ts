
export type Currency = 'NOK' | 'USD'
export type AssetClass = 'STOCK' | 'CRYPTO' | 'FUND' | 'CASH' | 'ALT'

export interface Transaction {
  date: string
  symbol: string
  quantity: number
  price: number
  currency: Currency | 'BTC' | 'SOL' // allow crypto labels in tx source
}

export interface InstrumentMeta {
  symbol: string
  name: string
  assetClass: AssetClass
  quoteCurrency: Currency | 'BTC' | 'SOL'
}

export interface PricePoint { t: string; p: number }
export interface PriceSeries { symbol: string; points: PricePoint[] }

export interface PositionLot { qty: number; costNok: number; date: string }
export interface Position { symbol: string; qty: number; avgCostNok: number; lots: PositionLot[] }

export interface PortfolioSnapshot {
  t: string
  totalValueNok: number
  bySymbol: Record<string, number>
}
