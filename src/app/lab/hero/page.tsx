import type { Metadata } from 'next'
import { HeroLab } from '@/components/sand/HeroLab'
import '../../home.css'

export const metadata: Metadata = { title: 'Hero lab', robots: { index: false, follow: false } }

export default function HeroLabPage() {
  return <HeroLab />
}
