import { timingSafeEqual } from 'node:crypto'
import { NextRequest, NextResponse } from 'next/server'
import { baseUrl } from 'app/sitemap'
import { defaultLocale, locales } from 'app/lib/i18n-paths'

interface CheckResult {
  name: string
  passed: boolean
  message: string
  details?: Record<string, unknown>
}

interface HomepageSnapshot {
  ok: boolean
  html: string
  responseTime: number
  contentEncoding: string | null
  error?: string
}

function isAuthorized(authHeader: string | null, secret: string) {
  const expected = `Bearer ${secret}`
  if (!authHeader || authHeader.length !== expected.length) {
    return false
  }
  return timingSafeEqual(Buffer.from(authHeader), Buffer.from(expected))
}

async function fetchHomepageSnapshot(): Promise<HomepageSnapshot> {
  try {
    const startTime = Date.now()
    const response = await fetch(baseUrl)
    const responseTime = Date.now() - startTime
    const html = await response.text()
    return {
      ok: response.ok,
      html,
      responseTime,
      contentEncoding: response.headers.get('content-encoding'),
    }
  } catch (error) {
    return {
      ok: false,
      html: '',
      responseTime: 0,
      contentEncoding: null,
      error: error instanceof Error ? error.message : 'Unknown error',
    }
  }
}

async function runSeoChecks(): Promise<CheckResult[]> {
  const [sitemapCheck, robotsCheck, homepage] = await Promise.all([
    (async (): Promise<CheckResult> => {
      try {
        const sitemapUrls = [
          `${baseUrl}/sitemap.xml`,
          ...locales
            .filter((locale) => locale !== defaultLocale)
            .map((locale) => `${baseUrl}/sitemap/${locale}.xml`),
        ]
        const responses = await Promise.all(sitemapUrls.map((url) => fetch(url)))
        const failed = responses
          .map((response, index) => ({ response, url: sitemapUrls[index] }))
          .filter(({ response }) => !response.ok)
        return {
          name: 'Sitemap Accessibility',
          passed: failed.length === 0,
          message:
            failed.length === 0
              ? `${sitemapUrls.length} sitemaps are accessible`
              : `${failed.length} sitemap(s) returned an error`,
          details: {
            urls: sitemapUrls,
            failed: failed.map(({ response, url }) => ({ url, status: response.status })),
          },
        }
      } catch (error) {
        return {
          name: 'Sitemap Accessibility',
          passed: false,
          message: 'Failed to fetch sitemap',
          details: { error: error instanceof Error ? error.message : 'Unknown error' },
        }
      }
    })(),
    (async (): Promise<CheckResult> => {
      try {
        const response = await fetch(`${baseUrl}/robots.txt`)
        return {
          name: 'Robots.txt Accessibility',
          passed: response.ok,
          message: response.ok ? 'Robots.txt is accessible' : `Robots.txt returned ${response.status}`,
          details: { status: response.status, url: `${baseUrl}/robots.txt` },
        }
      } catch (error) {
        return {
          name: 'Robots.txt Accessibility',
          passed: false,
          message: 'Failed to fetch robots.txt',
          details: { error: error instanceof Error ? error.message : 'Unknown error' },
        }
      }
    })(),
    fetchHomepageSnapshot(),
  ])

  const homepageFailed = (name: string, message: string): CheckResult => ({
    name,
    passed: false,
    message,
    details: { error: homepage.error || 'Homepage request failed' },
  })

  // 1. Homepage Meta Tags
  const metaCheck: CheckResult = !homepage.ok
    ? homepageFailed('Homepage Meta Tags', 'Failed to check homepage meta tags')
    : (() => {
        const checks = {
          title: homepage.html.includes('<title>'),
          description: homepage.html.includes('<meta name="description"'),
          canonical: homepage.html.includes('<link rel="canonical"'),
          ogImage: homepage.html.includes('<meta property="og:image"'),
        }
        const passedCount = Object.values(checks).filter(Boolean).length
        const totalCount = Object.keys(checks).length
        return {
          name: 'Homepage Meta Tags',
          passed: passedCount === totalCount,
          message: `Meta tags check: ${passedCount}/${totalCount} passed`,
          details: checks,
        }
      })()

  // 2. Structured Data Validation
  const structuredDataCheck: CheckResult = !homepage.ok
    ? homepageFailed('Structured Data Validation', 'Failed to validate structured data')
    : (() => {
        const jsonLdScripts = homepage.html.match(
          /<script[^>]*type="application\/ld\+json"[^>]*>[\s\S]*?<\/script>/gi
        )
        if (!jsonLdScripts) {
          return {
            name: 'Structured Data Validation',
            passed: false,
            message: 'No structured data found',
            details: { count: 0 },
          }
        }
        let validJsonCount = 0
        const errors: string[] = []
        jsonLdScripts.forEach((script, index) => {
          try {
            const jsonContent = script.replace(/<script[^>]*>/, '').replace(/<\/script>/, '').trim()
            JSON.parse(jsonContent)
            validJsonCount++
          } catch (error) {
            const errorMessage = error instanceof Error ? error.message : 'Unknown error'
            errors.push(`Script ${index + 1}: ${errorMessage}`)
          }
        })
        return {
          name: 'Structured Data Validation',
          passed: validJsonCount === jsonLdScripts.length && errors.length === 0,
          message: `Structured data: ${validJsonCount}/${jsonLdScripts.length} valid`,
          details: { validCount: validJsonCount, totalCount: jsonLdScripts.length, errors },
        }
      })()

  // 3. Page Speed Basics
  const speedCheck: CheckResult = !homepage.ok
    ? homepageFailed('Page Speed Basics', 'Failed to check page speed basics')
    : (() => {
        const checks = {
          responseTime: homepage.responseTime < 3000,
          lazyLoading: homepage.html.includes('loading="lazy"'),
          preconnect:
            homepage.html.includes('rel="preconnect"') || homepage.html.includes('rel="dns-prefetch"'),
          compression:
            homepage.contentEncoding === 'gzip' || homepage.contentEncoding === 'br',
        }
        const passedCount = Object.values(checks).filter(Boolean).length
        const totalCount = Object.keys(checks).length
        return {
          name: 'Page Speed Basics',
          passed: passedCount >= totalCount * 0.75,
          message: `Performance basics: ${passedCount}/${totalCount} passed`,
          details: { ...checks, responseTime: `${homepage.responseTime}ms` },
        }
      })()

  // 4. Mobile Friendliness
  const mobileCheck: CheckResult = !homepage.ok
    ? homepageFailed('Mobile Friendliness', 'Failed to check mobile friendliness')
    : (() => {
        const checks = {
          viewport: homepage.html.includes('<meta name="viewport"'),
          responsiveImages: homepage.html.includes('srcset=') || homepage.html.includes('sizes='),
          icon: homepage.html.includes('rel="icon"') || homepage.html.includes('apple-touch-icon'),
        }
        const passedCount = Object.values(checks).filter(Boolean).length
        const totalCount = Object.keys(checks).length
        return {
          name: 'Mobile Friendliness',
          passed: checks.viewport,
          message: `Mobile friendliness: ${passedCount}/${totalCount} passed`,
          details: checks,
        }
      })()

  return [sitemapCheck, robotsCheck, metaCheck, structuredDataCheck, speedCheck, mobileCheck]
}

export async function GET() {
  const results = await runSeoChecks()
  const passedCount = results.filter((r) => r.passed).length
  const totalCount = results.length
  const overallScore = Math.round((passedCount / totalCount) * 100)

  const report = {
    timestamp: new Date().toISOString(),
    overallScore,
    summary: {
      passed: passedCount,
      total: totalCount,
      status:
        overallScore >= 80
          ? 'excellent'
          : overallScore >= 60
            ? 'good'
            : overallScore >= 40
              ? 'needs-improvement'
              : 'poor',
    },
    checks: results,
  }

  return NextResponse.json(report, {
    headers: {
      'Cache-Control': 'public, s-maxage=300, stale-while-revalidate=600',
    },
  })
}

// POST endpoint for authenticated monitoring / cron jobs
export async function POST(request: NextRequest) {
  const secret = process.env.SEO_HEALTH_SECRET || process.env.CRON_SECRET
  if (!secret) {
    return NextResponse.json({ error: 'Server misconfigured' }, { status: 500 })
  }

  if (!isAuthorized(request.headers.get('authorization'), secret)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  try {
    const { webhook } = await request.json()

    if (webhook && process.env.SEO_WEBHOOK_URL) {
      const results = await runSeoChecks()
      const passedCount = results.filter((r) => r.passed).length
      const totalCount = results.length

      await fetch(process.env.SEO_WEBHOOK_URL, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          timestamp: new Date().toISOString(),
          site: baseUrl,
          score: Math.round((passedCount / totalCount) * 100),
          results,
        }),
      })
    }

    return NextResponse.json({ success: true, message: 'SEO monitoring triggered' })
  } catch {
    return NextResponse.json(
      { error: 'Failed to process monitoring request' },
      { status: 500 }
    )
  }
}
