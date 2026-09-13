import { buildLocalizedSitemap } from 'app/lib/localized-sitemap'

export const dynamic = "force-static"

export function GET() {
  return buildLocalizedSitemap('zh')
}
