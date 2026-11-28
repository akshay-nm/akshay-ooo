import type { Metadata } from 'next'
import { CanyonLab } from '@/components/sand/CanyonLab'

export const metadata: Metadata = { title: 'Canyon lab', robots: { index: false, follow: false } }

export default function CanyonLabPage() {
  return <CanyonLab />
}
