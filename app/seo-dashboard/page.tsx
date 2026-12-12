import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import SeoMetricsDashboard from 'app/components/seo-metrics-dashboard'

export const metadata: Metadata = {
  title: 'SEO Metrics Dashboard',
  description: 'Internal SEO performance and experiment monitoring dashboard.',
  robots: {index: false, follow: false},
}

export default function SeoDashboardPage() {
  if (
    process.env.NODE_ENV === 'production' &&
    process.env.ENABLE_INTERNAL_SEO_PAGES !== 'true'
  ) {
    notFound()
  }

  return <SeoMetricsDashboard />
}
