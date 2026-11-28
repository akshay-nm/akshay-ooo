import type { Metadata } from 'next'
import { SandLab } from '@/components/sand/SandLab'

export const metadata: Metadata = { title: 'Sand lab', robots: { index: false, follow: false } }

export default function SandLabPage() {
  return <SandLab />
}
