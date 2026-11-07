import type { Metadata } from 'next'
import { Analytics } from '@vercel/analytics/next'
import './globals.css'

export const dynamic = 'force-dynamic'

export const metadata: Metadata = {
  title: 'Orbite — Assistente Fiscal',
  description: 'Assistente fiscal com IA para a Reforma Tributária. Respostas baseadas na legislação vigente, sempre com fonte.',
  icons: { icon: '/orbite.svg' },
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="pt-BR">
      <body>
        {children}
        <Analytics />
      </body>
    </html>
  )
}
