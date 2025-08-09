
import type { Metadata } from 'next'
import './globals.css'
import { ReactNode } from 'react'
export const metadata: Metadata = { title: 'Portfolio Tracker', description: 'Next.js + TS portfolio app' }
export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  )
}
