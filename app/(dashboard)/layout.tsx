import type { Metadata } from 'next'
import DashboardAppLayout from '@/components/layout/DashboardAppLayout'
import { privateRobotsMetadata } from '@/lib/seo/private-metadata'

export const metadata: Metadata = privateRobotsMetadata

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  return <DashboardAppLayout>{children}</DashboardAppLayout>
}
