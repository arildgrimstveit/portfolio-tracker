
export function fmt(d: Date) { return d.toISOString().slice(0,10) }
export function addDays(d: Date, n: number) { const x = new Date(d); x.setDate(x.getDate()+n); return x }
export function daysBetween(from: string, to: string) {
  const start = new Date(from); const end = new Date(to)
  const out: string[] = []
  for (let d = new Date(start); d <= end; d.setDate(d.getDate()+1)) out.push(fmt(d))
  return out
}
