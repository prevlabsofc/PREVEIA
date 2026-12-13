import type { Metadata, Viewport } from 'next'
import { Inter, Playfair_Display } from 'next/font/google'
import './globals.css'
import { DisableMotionAppear } from '@/components/DisableMotionAppear'
import { PostHogProvider } from '@/components/providers/PostHogProvider'
import { CookieBanner } from '@/components/lgpd/CookieBanner'
import { JsonLd } from '@/components/seo/JsonLd'
import { organizationSchema, websiteSchema } from '@/lib/seo/schemas'
import { SITE_ORIGIN } from '@/lib/seo/site'

const inter = Inter({ subsets: ['latin'], variable: '--font-inter' })
const playfair = Playfair_Display({ subsets: ['latin'], variable: '--font-playfair' })

const isProd = process.env.VERCEL_ENV === 'production'
const gsc = process.env.NEXT_PUBLIC_GSC_VERIFICATION?.trim()
const bing = process.env.NEXT_PUBLIC_BING_VERIFICATION?.trim()

export const metadata: Metadata = {
  metadataBase: new URL(SITE_ORIGIN),
  title: {
    default: 'Marple — IA Jurídica para Advogados Previdenciários',
    template: '%s | Marple',
  },
  description:
    'Plataforma de IA para advogado previdenciário: gere petições para revisão, organize clientes e processos e use modelos prontos de contrato e procuração.',
  alternates: { canonical: '/' },
  openGraph: {
    type: 'website',
    locale: 'pt_BR',
    siteName: 'Marple',
    url: SITE_ORIGIN,
    title: 'Marple — IA Jurídica para Advogados Previdenciários',
    description:
      'Plataforma de IA para advogado previdenciário: gere petições para revisão, organize clientes e processos e use modelos prontos de contrato e procuração.',
  },
  twitter: {
    card: 'summary_large_image',
    title: 'Marple — IA Jurídica para Advogados Previdenciários',
    description:
      'Plataforma de IA para advogado previdenciário: gere petições para revisão, organize clientes e processos e use modelos prontos de contrato e procuração.',
  },
  robots: isProd
    ? { index: true, follow: true }
    : { index: false, follow: false },
  verification: {
    ...(gsc ? { google: gsc } : {}),
    ...(bing ? { other: { 'msvalidate.01': bing } } : {}),
  },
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
        <JsonLd data={organizationSchema()} />
        <JsonLd data={websiteSchema()} />
        <PostHogProvider>
          <DisableMotionAppear />
          {children}
          <CookieBanner />
        </PostHogProvider>
      </body>
    </html>
  )
}
