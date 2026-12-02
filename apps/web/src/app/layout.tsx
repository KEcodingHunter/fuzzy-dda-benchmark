import type { Metadata, Viewport } from 'next'
import { JetBrains_Mono, Plus_Jakarta_Sans, Space_Grotesk } from 'next/font/google'
import React from 'react'
import './globals.css'

const spaceGrotesk = Space_Grotesk({
  subsets: ['latin'],
  weight: ['500', '600', '700'],
  variable: '--font-display',
  display: 'swap',
})

const plusJakartaSans = Plus_Jakarta_Sans({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-sans',
  display: 'swap',
})

const jetbrainsMono = JetBrains_Mono({
  subsets: ['latin'],
  weight: ['400', '500', '600'],
  variable: '--font-mono',
  display: 'swap',
})

export const metadata: Metadata = {
  title: 'Fuzzy DDA Lab · Mamdani, Tsukamoto & Sugeno',
  description:
    'Studio kalibrasi interaktif dan eksplorasi permukaan kontrol 2D/3D Dynamic Difficulty Adjustment berbasis Fuzzy Mamdani, Tsukamoto, dan Sugeno Orde-Nol.',
  manifest: '/manifest.webmanifest',
  icons: {
    icon: '/icon.svg',
  },
  appleWebApp: {
    capable: true,
    title: 'Fuzzy DDA Lab',
    statusBarStyle: 'default',
  },
  openGraph: {
    title: 'Fuzzy DDA Lab · Mamdani, Tsukamoto & Sugeno',
    description:
      'Simulasi real-time penyesuaian kesulitan gim berbasis telemetri pemain pada grid aktif 100×101.',
    type: 'website',
  },
}

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  themeColor: [
    { media: '(prefers-color-scheme: dark)', color: '#14161A' },
    { media: '(prefers-color-scheme: light)', color: '#F4F1EA' },
  ],
}

const THEME_INIT_SCRIPT = `(function(){try{var s=localStorage.getItem('fuzzy-dda-theme');var t=(s==='light'||s==='dark')?s:(window.matchMedia('(prefers-color-scheme: light)').matches?'light':'dark');document.documentElement.setAttribute('data-theme',t);}catch(e){}})();`

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode
}>): React.JSX.Element {
  return (
    <html
      lang="id"
      data-theme="dark"
      className={`${spaceGrotesk.variable} ${plusJakartaSans.variable} ${jetbrainsMono.variable}`}
      suppressHydrationWarning
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
      </head>
      <body>
        <a
          href="#main-content"
          className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:px-4 focus:py-2 focus:rounded-control focus:bg-accent focus:text-accent-ink focus:font-semibold"
        >
          Langsung ke konten utama
        </a>
        {children}
      </body>
    </html>
  )
}
