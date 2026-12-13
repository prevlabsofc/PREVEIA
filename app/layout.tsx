import type { Metadata, Viewport } from 'next'
import { Inter, Playfair_Display } from 'next/font/google'
import './globals.css'
import { DisableMotionAppear } from '@/components/DisableMotionAppear'
import { PostHogProvider } from '@/components/providers/PostHogProvider'
import { CookieBanner } from '@/components/lgpd/CookieBanner'

const inter = Inter({ subsets: ['latin'], variable: '--font-inter' })
const playfair = Playfair_Display({ subsets: ['latin'], variable: '--font-playfair' })

export const metadata: Metadata = {
  title: 'Marple — Inteligência Jurídica Previdenciária',
  description:
    'Plataforma de IA para advogados previdenciários. Gere petições, gerencie clientes e jurisprudências com IA.',
  manifest: '/manifest.json',
  appleWebApp: {
    capable: true,
    statusBarStyle: 'black-translucent',
    title: 'Marple',
  },
  icons: {
    icon: '/logo.png',
    apple: '/logo.png',
    shortcut: '/logo.png',
  },
}

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  maximumScale: 1,
  viewportFit: 'cover',
  themeColor: '#D4AF37',
}

const themeBootScript = `(function(){try{var t=localStorage.getItem('theme');var light=t==='light'||(t!=='dark'&&window.matchMedia('(prefers-color-scheme: light)').matches);document.documentElement.classList.toggle('light',light);}catch(e){}})();`

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="pt-BR" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeBootScript }} />
        <link rel="manifest" href="/api/manifest"/>
        <meta name="theme-color" content="#D4AF37"/>
        <meta name="apple-mobile-web-app-capable" content="yes"/>
        <meta name="apple-mobile-web-app-status-bar-style" content="black-translucent"/>
        <meta name="apple-mobile-web-app-title" content="Marple"/>
      </head>
      <body className={`${inter.variable} ${playfair.variable} font-sans`}>
        <PostHogProvider>
          <DisableMotionAppear />
          {children}
          <CookieBanner />
        </PostHogProvider>
      </body>
    </html>
  )
}