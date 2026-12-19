import type { Metadata, Viewport } from 'next'
import { Geist, Playfair_Display } from 'next/font/google'

import './globals.css'

const sans = Geist({ variable: '--font-sans', subsets: ['latin'] })
const display = Playfair_Display({ variable: '--font-display', subsets: ['latin'] })

export const metadata: Metadata = {
  title: { default: 'Navalha & Co. | Barbearia por assinatura', template: '%s | Navalha & Co.' },
  description:
    'Barbearia por assinatura: agende online, escolha seu barbeiro e mantenha o visual em dia pagando um valor mensal.',
}

export const viewport: Viewport = {
  themeColor: '#0b0b0c',
}

export default function RootLayout({ children }: LayoutProps<'/'>) {
  return (
    <html lang="pt-BR" className={`${sans.variable} ${display.variable} h-full antialiased`}>
      <body className="flex min-h-full flex-col">{children}</body>
    </html>
  )
}
