import ogManifest from 'app/lib/og-manifest.generated.json'

const DEFAULT_TITLE = 'ToLearn Blog'
const MAX_TITLE_LENGTH = 96

function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

function normalizeTitle(rawTitle: string | null): string {
  if (!rawTitle) return DEFAULT_TITLE
  const trimmed = rawTitle.trim().replace(/\s+/g, ' ')
  if (!trimmed) return DEFAULT_TITLE
  if (trimmed.length <= MAX_TITLE_LENGTH) return trimmed
  return `${trimmed.slice(0, MAX_TITLE_LENGTH - 3).trimEnd()}...`
}

function detectContentType(title: string): 'ai' | 'seo' | 'coding' | 'guide' | 'default' {
  const lower = title.toLowerCase()
  if (lower.includes('ai') || lower.includes('llm') || lower.includes('gpt') || lower.includes('claude')) {
    return 'ai'
  }
  if (lower.includes('seo') || lower.includes('search') || lower.includes('ranking')) {
    return 'seo'
  }
  if (lower.includes('code') || lower.includes('programming') || lower.includes('benchmark') || lower.includes('developer')) {
    return 'coding'
  }
  if (lower.includes('guide') || lower.includes('tutorial') || lower.includes('how to')) {
    return 'guide'
  }
  return 'default'
}

function getThemeColors(type: ReturnType<typeof detectContentType>) {
  const themes = {
    ai: { gradientStart: '#0A0F1C', gradientEnd: '#1E1B4B', accent: '#8B5CF6', label: 'AI' },
    seo: { gradientStart: '#0F172A', gradientEnd: '#1E3A5F', accent: '#22C55E', label: 'SEO' },
    coding: { gradientStart: '#0C0C0C', gradientEnd: '#1A1A2E', accent: '#6366F1', label: 'DEV' },
    guide: { gradientStart: '#0F172A', gradientEnd: '#1E293B', accent: '#F59E0B', label: 'GUIDE' },
    default: { gradientStart: '#0A0F1C', gradientEnd: '#1E293B', accent: '#6366F1', label: 'TL' },
  }
  return themes[type]
}

function wrapTitleLines(title: string, maxCharsPerLine: number): string[] {
  const words = title.split(' ')
  const lines: string[] = []
  let current = ''

  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word
    if (candidate.length <= maxCharsPerLine || !current) {
      current = candidate
    } else {
      lines.push(current)
      current = word
      if (lines.length === 3) break
    }
  }
  if (current && lines.length < 3) {
    lines.push(current)
  }
  return lines
}

export async function GET(request: Request) {
  const url = new URL(request.url)
  const rawTitle = url.searchParams.get('title')
  const category = (url.searchParams.get('category') || '').trim().slice(0, 24)

  if (!rawTitle || !rawTitle.trim()) {
    return Response.redirect(new URL('/og/default.png', url.origin), 308)
  }

  const normalized = normalizeTitle(rawTitle)
  const staticPath = (ogManifest.byTitle as Record<string, string>)[normalized.toLowerCase()]
  if (staticPath) {
    return Response.redirect(new URL(staticPath, url.origin), 308)
  }

  // Fallback for arbitrary custom titles: lightweight zero-WASM SVG card (avoids bundling 2.7MB resvg.wasm).
  const theme = getThemeColors(detectContentType(`${normalized} ${category}`))
  const fontSize = normalized.length > 64 ? 46 : normalized.length > 42 ? 54 : 62
  const maxChars = normalized.length > 64 ? 34 : normalized.length > 42 ? 28 : 24
  const lines = wrapTitleLines(normalized, maxChars)
  const lineHeight = Math.round(fontSize * 1.24)
  const startY = Math.round(335 - ((lines.length - 1) * lineHeight) / 2)

  const titleMarkup = lines
    .map(
      (line, index) =>
        `<text x="72" y="${startY + index * lineHeight}" fill="#FFFFFF" font-family="system-ui, -apple-system, sans-serif" font-size="${fontSize}" font-weight="700">${escapeXml(line)}</text>`
    )
    .join('\n  ')

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630">
  <defs>
    <linearGradient id="bg" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="${theme.gradientStart}"/>
      <stop offset="100%" stop-color="${theme.gradientEnd}"/>
    </linearGradient>
  </defs>
  <rect width="1200" height="630" fill="url(#bg)"/>
  <rect x="72" y="60" width="56" height="56" rx="14" fill="${theme.accent}"/>
  <text x="100" y="96" text-anchor="middle" fill="#FFFFFF" font-family="system-ui, sans-serif" font-size="22" font-weight="800">${escapeXml(theme.label)}</text>
  <text x="146" y="96" fill="#F8FAFC" font-family="system-ui, sans-serif" font-size="26" font-weight="700">ToLearn Blog</text>
  ${titleMarkup}
  <text x="72" y="566" fill="#94A3B8" font-family="system-ui, sans-serif" font-size="22">tolearn.blog</text>
  <rect x="0" y="624" width="1200" height="6" fill="${theme.accent}"/>
</svg>`

  return new Response(svg, {
    headers: {
      'Content-Type': 'image/svg+xml; charset=utf-8',
      'Cache-Control': 'public, max-age=86400, immutable',
      'X-Robots-Tag': 'noindex, nofollow, noimageindex',
    },
  })
}
