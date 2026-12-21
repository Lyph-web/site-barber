import type { Metadata } from 'next'
import './globals.css'
export const metadata: Metadata = {
  title: 'Barba Grossa | Barbearia por assinatura',
  robots: { index: false },
  icons: { icon: '/leao.png' },
}
export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="pt-BR">
      <body>{children}</body>
    </html>
  )
}
