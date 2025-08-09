
'use client'
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer } from 'recharts'

export default function AllocationBars({ data }: { data: { symbol: string; weight: number; valueNok: number }[] }) {
  return (
    <div className="w-full h-64">
      <ResponsiveContainer>
        <BarChart data={data}>
          <XAxis dataKey="symbol" />
          <YAxis />
          <Tooltip />
          <Bar dataKey="valueNok" />
        </BarChart>
      </ResponsiveContainer>
    </div>
  )
}
