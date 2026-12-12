import { NextRequest, NextResponse } from 'next/server'
import { baseUrl } from 'app/sitemap'
import { defaultLocale, locales } from 'app/lib/i18n-paths'
import { verifyBearerSecret } from 'app/lib/api-auth'

interface SEOCheckResult {
  name: string
  passed: boolean
  message: string
  details?: unknown
}

function authorizeSeoHealth(request: NextRequest): NextResponse | null {
  if (process.env.NODE_ENV !== 'production') {
    return null
  }

  const secret = process.env.CRON_SECRET || process.env.INTERNAL_ADMIN_SECRET
  if (!secret) {
    return NextResponse.json({ error: 'Server misconfigured' }, { status: 500 })
  }

  if (!verifyBearerSecret(request.headers.get('authorization'), secret)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  return null
}

async function runSeoChecks(): Promise<SEOCheckResult[]> {
  // Fetch the homepage once and share the response across homepage-based checks
  // to avoid hammering our own Worker with 4 redundant requests per check.
  let homepageResult:
    | { ok: true; html: string; responseTime: number; contentEncoding: string | null }
    | { ok: false; error: string }

  try {
    const startTime = Date.now()
    const response = await fetch(baseUrl, { signal: AbortSignal.timeout(10_000) })
    const responseTime = Date.now() - startTime
    const html = await response.text()
    homepageResult = {
      ok: true,
      html,
      responseTime,
      contentEncoding: response.headers.get('content-encoding'),
    }
  } catch (error) {
    homepageResult = {
      ok: false,
      error: error instanceof Error ? error.message : 'Unknown error',
    }
  }

  const [sitemapCheck, robotsCheck] = await Promise.all([
    (async (): Promise<SEOCheckResult> => {
      try {
        const sitemapUrls = [
          `${baseUrl}/sitemap.xml`,
          ...locales
            .filter((locale) => locale !== defaultLocale)
            .map((locale) => `${baseUrl}/sitemap/${locale}.xml`),
        ]
        const responses = await Promise.all(
          sitemapUrls.map((url) => fetch(url, { signal: AbortSignal.timeout(10_000) }))
        )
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
    (async (): Promise<SEOCheckResult> => {
      try {
        const response = await fetch(`${baseUrl}/robots.txt`, {
          signal: AbortSignal.timeout(10_000),
        })
        return {
          name: 'Robots.txt Accessibility',
          passed: response.ok,
          message: response.ok
            ? 'Robots.txt is accessible'
            : `Robots.txt returned ${response.status}`,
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
  ])

  if (!homepageResult.ok) {
    const failedDetail = { error: homepageResult.error }
    return [
      sitemapCheck,
      robotsCheck,
      { name: 'Homepage Meta Tags', passed: false, message: 'Failed to fetch homepage', details: failedDetail },
      { name: 'Structured Data Validation', passed: false, message: 'Failed to fetch homepage', details: failedDetail },
      { name: 'Page Speed Basics', passed: false, message: 'Failed to fetch homepage', details: failedDetail },
      { name: 'Mobile Friendliness', passed: false, message: 'Failed to fetch homepage', details: failedDetail },
    ]
  }

  const { html, responseTime, contentEncoding } = homepageResult

  const metaChecks = {
    title: html.includes('<title>'),
    description: html.includes('<meta name="description"'),
    canonical: html.includes('<link rel="canonical"'),
    ogImage: html.includes('<meta property="og:image"'),
  }
  const metaPassed = Object.values(metaChecks).filter(Boolean).length

  const jsonLdScripts = html.match(/<script[^>]*type="application\/ld\+json"[^>]*>[\s\S]*?<\/script>/gi) || []
  let validJsonCount = 0
  const jsonErrors: string[] = []
  jsonLdScripts.forEach((script, index) => {
    try {
      const jsonContent = script.replace(/<script[^>]*>/, '').replace(/<\/script>/, '').trim()
      JSON.parse(jsonContent)
      validJsonCount++
    } catch (error) {
      jsonErrors.push(`Script ${index + 1}: ${error instanceof Error ? error.message : 'Unknown error'}`)
    }
  })

  const speedChecks = {
    responseTime: responseTime < 3000,
    lazyLoading: html.includes('loading="lazy"') || html.includes('fetchpriority="high"'),
    preconnect: html.includes('rel="preconnect"') || html.includes('rel="dns-prefetch"'),
    compression: contentEncoding === 'gzip' || contentEncoding === 'br',
  }
  const speedPassed = Object.values(speedChecks).filter(Boolean).length

  const mobileChecks = {
    viewport: html.includes('<meta name="viewport"'),
    responsiveImages: html.includes('srcset=') || html.includes('sizes='),
    touchIcons: html.includes('apple-touch-icon'),
  }
  const mobilePassed = Object.values(mobileChecks).filter(Boolean).length

  return [
    sitemapCheck,
    robotsCheck,
    {
      name: 'Homepage Meta Tags',
      passed: metaPassed === Object.keys(metaChecks).length,
      message: `Meta tags check: ${metaPassed}/${Object.keys(metaChecks).length} passed`,
      details: metaChecks,
    },
    {
      name: 'Structured Data Validation',
      passed: jsonLdScripts.length > 0 && validJsonCount === jsonLdScripts.length && jsonErrors.length === 0,
      message:
        jsonLdScripts.length === 0
          ? 'No structured data found'
          : `Structured data: ${validJsonCount}/${jsonLdScripts.length} valid`,
      details: { validCount: validJsonCount, totalCount: jsonLdScripts.length, errors: jsonErrors },
    },
    {
      name: 'Page Speed Basics',
      passed: speedPassed >= Object.keys(speedChecks).length * 0.75,
      message: `Performance basics: ${speedPassed}/${Object.keys(speedChecks).length} passed`,
      details: { ...speedChecks, responseTime: `${responseTime}ms` },
    },
    {
      name: 'Mobile Friendliness',
      passed: mobileChecks.viewport,
      message: `Mobile friendliness: ${mobilePassed}/${Object.keys(mobileChecks).length} passed`,
      details: mobileChecks,
    },
  ]
}

export async function GET(request: NextRequest) {
  const authError = authorizeSeoHealth(request)
  if (authError) return authError

  const results = await runSeoChecks()
  const passedCount = results.filter((r) => r.passed).length
  const totalCount = results.length
  const overallScore = Math.round((passedCount / totalCount) * 100)

  return NextResponse.json(
    {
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
    },
    {
      headers: {
        'Cache-Control': 'no-store, max-age=0',
      },
    }
  )
}

export async function POST(request: NextRequest) {
  const authError = authorizeSeoHealth(request)
  if (authError) return authError

  try {
    const body = await request.json().catch(() => ({}))
    const webhook = Boolean(body && typeof body === 'object' && body.webhook)

    if (webhook && process.env.SEO_WEBHOOK_URL) {
      const results = await runSeoChecks()
      const passedCount = results.filter((r) => r.passed).length
      const totalCount = results.length

      await fetch(process.env.SEO_WEBHOOK_URL, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        signal: AbortSignal.timeout(10_000),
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
