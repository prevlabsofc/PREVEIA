import { privateRobotsMetadata } from '@/lib/seo/private-metadata'

export const metadata = privateRobotsMetadata

export default function PrivateSegmentLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return children
}
