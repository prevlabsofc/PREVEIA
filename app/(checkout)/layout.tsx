import type { Metadata } from 'next'
import { privateRobotsMetadata } from '@/lib/seo/private-metadata'

/**
 * Checkout fora do dashboard: sem sidebar / menu.
 */
export const metadata: Metadata = privateRobotsMetadata

export default function CheckoutLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return <>{children}</>
}
