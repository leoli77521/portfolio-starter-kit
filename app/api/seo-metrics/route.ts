import { NextRequest, NextResponse } from 'next/server'
import store from 'data/seo-monitoring.json'
import { verifyBearerSecret } from 'app/lib/api-auth'

export async function GET(request: NextRequest) {
  if (process.env.NODE_ENV === 'production') {
    const secret = process.env.INTERNAL_ADMIN_SECRET || process.env.CRON_SECRET
    if (!verifyBearerSecret(request.headers.get('authorization'), secret)) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }
  }

  try {
    const latest = store.snapshots?.at(-1) || null

    return NextResponse.json(
      {
        property: store.property,
        timezone: store.timezone,
        updatedAt: store.updatedAt,
        latest,
        snapshotCount: store.snapshots?.length || 0,
        notes: store.notes || [],
      },
      { headers: { 'Cache-Control': 'no-store, max-age=0' } }
    )
  } catch {
    return NextResponse.json(
      { error: 'Unable to read SEO metrics' },
      { status: 500 }
    )
  }
}
