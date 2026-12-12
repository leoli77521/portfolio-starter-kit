import { NextRequest, NextResponse } from 'next/server'

const ALLOWED_METRICS = new Set(['CLS', 'FCP', 'FID', 'INP', 'LCP', 'TTFB'])

export async function POST(req: NextRequest) {
  let payload: unknown
  try {
    payload = await req.json()
  } catch {
    return NextResponse.json({ error: 'Invalid JSON payload' }, { status: 400 })
  }

  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
    return NextResponse.json({ error: 'Invalid metric data' }, { status: 400 })
  }

  const record = payload as Record<string, unknown>
  const name = typeof record.name === 'string' ? record.name.trim().toUpperCase() : ''
  const value = typeof record.value === 'number' && Number.isFinite(record.value) ? record.value : null
  const id = typeof record.id === 'string' ? record.id.slice(0, 128) : undefined
  const rating = typeof record.rating === 'string' ? record.rating.slice(0, 32) : undefined
  const navigationType =
    typeof record.navigationType === 'string' ? record.navigationType.slice(0, 32) : undefined

  if (!ALLOWED_METRICS.has(name) || value === null || value < 0 || value > 3_600_000) {
    return NextResponse.json({ error: 'Invalid metric data' }, { status: 400 })
  }

  const sanitizedMetric = {
    name,
    value,
    ...(id ? { id } : {}),
    ...(rating ? { rating } : {}),
    ...(navigationType ? { navigationType } : {}),
    timestamp: new Date().toISOString(),
    url: (req.headers.get('referer') || 'unknown').slice(0, 512),
  }

  try {
    if (process.env.ANALYTICS_WEBHOOK_URL) {
      await fetch(process.env.ANALYTICS_WEBHOOK_URL, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        signal: AbortSignal.timeout(5_000),
        body: JSON.stringify(sanitizedMetric),
      })
    }

    return NextResponse.json({ success: true })
  } catch (error) {
    console.error('Error recording web vitals:', error)
    return NextResponse.json({ error: 'Failed to record metric' }, { status: 500 })
  }
}

export async function GET() {
  return NextResponse.json({ message: 'Web Vitals endpoint is active' })
}
