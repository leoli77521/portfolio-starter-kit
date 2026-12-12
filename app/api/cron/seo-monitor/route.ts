import { NextRequest, NextResponse } from 'next/server'
import { POST as triggerSeoHealth } from 'app/api/seo-health/route'
import { verifyBearerSecret } from 'app/lib/api-auth'

export async function GET(request: NextRequest) {
  const authHeader = request.headers.get('authorization')
  const cronSecret = process.env.CRON_SECRET

  if (!cronSecret) {
    console.error('Missing CRON_SECRET for seo-monitor route')
    return NextResponse.json({ error: 'Server misconfigured' }, { status: 500 })
  }

  if (!verifyBearerSecret(authHeader, cronSecret)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  try {
    const response = await triggerSeoHealth(
      new NextRequest(`${request.nextUrl.origin}/api/seo-health`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          authorization: `Bearer ${cronSecret}`,
        },
        body: JSON.stringify({ webhook: true }),
      })
    )

    if (!response.ok) {
      throw new Error(`SEO health check failed: ${response.status}`)
    }

    const result = await response.json()

    return NextResponse.json({
      success: true,
      timestamp: new Date().toISOString(),
      message: 'SEO monitoring completed',
      result,
    })
  } catch (error) {
    console.error('Cron job failed:', error)

    return NextResponse.json(
      {
        success: false,
        timestamp: new Date().toISOString(),
        error: 'SEO monitoring job failed',
      },
      { status: 500 }
    )
  }
}

export async function POST(request: NextRequest) {
  return GET(request)
}
