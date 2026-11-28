import type { Metadata } from 'next'
import { SurfacesLab } from '@/components/sand/SurfacesLab'

export const metadata: Metadata = { title: 'Surfaces lab', robots: { index: false, follow: false } }

export default function SurfacesLabPage() {
  return <SurfacesLab />
}
