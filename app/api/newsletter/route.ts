import { NextResponse } from 'next/server'

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

export async function POST(request: Request) {
  let payload: { email?: unknown; website?: unknown }

  try {
    payload = await request.json()
  } catch {
    return NextResponse.json({ error: 'Invalid request payload' }, { status: 400 })
  }

  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
    return NextResponse.json({ error: 'Invalid request payload' }, { status: 400 })
  }

  // Honeypot trap: silently accept bot submissions without hitting ConvertKit.
  if (typeof payload.website === 'string' && payload.website.trim().length > 0) {
    return NextResponse.json({ error: '' }, { status: 200 })
  }

  const normalizedEmail = typeof payload.email === 'string' ? payload.email.trim() : ''

  if (!normalizedEmail) {
    return NextResponse.json({ error: 'Email is required' }, { status: 400 })
  }

  if (normalizedEmail.length > 254 || !EMAIL_PATTERN.test(normalizedEmail)) {
    return NextResponse.json(
      { error: 'Please enter a valid email address' },
      { status: 400 }
    )
  }

  const apiKey = process.env.CONVERTKIT_API_KEY
  const formId =
    process.env.CONVERTKIT_FORM_ID || process.env.NEXT_PUBLIC_CONVERTKIT_FORM_ID

  if (!apiKey || !formId) {
    return NextResponse.json(
      { error: 'Newsletter service is temporarily unavailable' },
      { status: 503 }
    )
  }

  try {
    const response = await fetch(`https://api.convertkit.com/v3/forms/${encodeURIComponent(formId)}/subscribe`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      signal: AbortSignal.timeout(10_000),
      body: JSON.stringify({
        email: normalizedEmail,
        api_key: apiKey,
      }),
    })

    if (response.status >= 400) {
      return NextResponse.json(
        { error: 'Unable to complete subscription. Please try again later.' },
        { status: response.status >= 500 ? 502 : 400 }
      )
    }

    return NextResponse.json({ error: '' }, { status: 200 })
  } catch {
    return NextResponse.json(
      { error: 'Unable to complete subscription. Please try again later.' },
      { status: 502 }
    )
  }
}
