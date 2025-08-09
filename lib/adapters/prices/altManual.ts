
export function buildManualSeries(from: string, to: string, valueNok = 15000, overrides?: { t: string; p: number }[]) {
  // flat line between from..to with optional dated overrides
  const start = new Date(from); const end = new Date(to)
  const byDate: Record<string, number> = {}
  if (overrides) {
    for (const o of overrides) byDate[o.t] = o.p
  }
  const pts: { t: string; p: number }[] = []
  for (let d = new Date(start); d <= end; d.setDate(d.getDate()+1)) {
    const key = d.toISOString().slice(0,10)
    pts.push({ t: key, p: byDate[key] ?? valueNok })
  }
  return pts
}
