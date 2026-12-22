import type { Metadata } from 'next'
import AdminAccess from '@/features/admin/access'

export const metadata: Metadata = {
  title: 'Administração | Barba Grossa',
  robots: { index: false, follow: false },
  referrer: 'no-referrer',
}

export default function AdminPage() {
  return <AdminAccess />
}
