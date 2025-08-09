
import TitleSection from '@/components/sections/TitleSection'
import DevelopmentSection from '@/components/sections/DevelopmentSection'
import AllocationSection from '@/components/sections/AllocationSection'
import InstrumentsSection from '@/components/sections/InstrumentsSection'
import { buildInitial } from '@/lib/init'

export default async function Page() {
  // Server-side initial build (static for now); client will hydrate with live data via queries.
  const initial = await buildInitial()
  return (
    <main className="container py-6 space-y-6">
      <section className="section"><TitleSection initial={initial} /></section>
      <section className="section"><DevelopmentSection initial={initial} /></section>
      <section className="section"><AllocationSection initial={initial} /></section>
      <section className="section"><InstrumentsSection initial={initial} /></section>
    </main>
  )
}
