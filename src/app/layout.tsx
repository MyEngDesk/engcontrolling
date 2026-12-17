import type { Metadata } from 'next'
import { Inter, Source_Serif_4 } from 'next/font/google'
import './globals.css'

const sans = Inter({ subsets: ['latin', 'latin-ext'], variable: '--font-sans' })
const serif = Source_Serif_4({ subsets: ['latin', 'latin-ext'], weight: ['600', '700'], variable: '--font-serif' })

export const metadata: Metadata = {
  title: 'EngControlling',
  description: 'Controlling pro malé inženýrské firmy: ekonomika projektů, vytížení lidí, hodiny a náklady.',
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="cs" className={`${sans.variable} ${serif.variable}`}>
      <body>{children}</body>
    </html>
  )
}
