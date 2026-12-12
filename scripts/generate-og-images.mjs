import crypto from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import {createRequire} from 'node:module'
import sharp from 'sharp'

const require = createRequire(import.meta.url)
const root = process.cwd()

const DEFAULT_TITLE = 'ToLearn Blog'
const MAX_TITLE_LENGTH = 96

function escapeXml(value) {
  return String(value || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

function normalizeTitle(rawTitle) {
  if (!rawTitle) return DEFAULT_TITLE
  const trimmed = String(rawTitle).trim().replace(/\s+/g, ' ')
  if (!trimmed) return DEFAULT_TITLE
  if (trimmed.length <= MAX_TITLE_LENGTH) return trimmed
  return `${trimmed.slice(0, MAX_TITLE_LENGTH - 3).trimEnd()}...`
}

function detectContentType(title) {
  const lower = title.toLowerCase()
  if (lower.includes('ai') || lower.includes('llm') || lower.includes('gpt') || lower.includes('claude') || lower.includes('agent')) {
    return 'ai'
  }
  if (lower.includes('seo') || lower.includes('search') || lower.includes('ranking') || lower.includes('geo')) {
    return 'seo'
  }
  if (lower.includes('code') || lower.includes('programming') || lower.includes('benchmark') || lower.includes('developer') || lower.includes('rust')) {
    return 'coding'
  }
  if (lower.includes('guide') || lower.includes('tutorial') || lower.includes('how to')) {
    return 'guide'
  }
  return 'default'
}

function getThemeColors(type) {
  const themes = {
    ai: {gradientStart: '#0A0F1C', gradientEnd: '#1E1B4B', accent: '#8B5CF6', label: 'AI'},
    seo: {gradientStart: '#0F172A', gradientEnd: '#1E3A5F', accent: '#22C55E', label: 'SEO'},
    coding: {gradientStart: '#0C0C0C', gradientEnd: '#1A1A2E', accent: '#6366F1', label: 'DEV'},
    guide: {gradientStart: '#0F172A', gradientEnd: '#1E293B', accent: '#F59E0B', label: 'GUIDE'},
    default: {gradientStart: '#0A0F1C', gradientEnd: '#1E293B', accent: '#6366F1', label: 'TL'},
  }
  return themes[type] || themes.default
}

function wrapTitleLines(title, maxCharsPerLine) {
  const words = title.split(' ')
  const lines = []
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
  if (lines.length === 3 && words.join(' ').length > lines.join(' ').length) {
    lines[2] = `${lines[2].replace(/[.…]+$/, '').slice(0, maxCharsPerLine - 3).trimEnd()}...`
  }
  return lines
}

function buildOgSvg(title, category = '') {
  const normalized = normalizeTitle(title)
  const theme = getThemeColors(detectContentType(`${normalized} ${category}`))
  const fontSize = normalized.length > 64 ? 46 : normalized.length > 42 ? 54 : 62
  const maxChars = normalized.length > 64 ? 34 : normalized.length > 42 ? 28 : 24
  const lines = wrapTitleLines(normalized, maxChars)
  const lineHeight = Math.round(fontSize * 1.24)
  const startY = Math.round(335 - ((lines.length - 1) * lineHeight) / 2)

  const titleMarkup = lines
    .map(
      (line, index) =>
        `<text x="72" y="${startY + index * lineHeight}" fill="#FFFFFF" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif" font-size="${fontSize}" font-weight="700" letter-spacing="-0.02em">${escapeXml(line)}</text>`
    )
    .join('\n  ')

  const categoryBadge = category
    ? `<g transform="translate(880, 66)">
    <rect x="0" y="0" width="248" height="44" rx="22" fill="${theme.accent}" fill-opacity="0.22" stroke="${theme.accent}" stroke-opacity="0.45"/>
    <text x="124" y="28" text-anchor="middle" fill="#E2E8F0" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif" font-size="18" font-weight="600">${escapeXml(category.slice(0, 22))}</text>
  </g>`
    : ''

  return `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630">
  <defs>
    <linearGradient id="bg" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="${theme.gradientStart}"/>
      <stop offset="100%" stop-color="${theme.gradientEnd}"/>
    </linearGradient>
    <radialGradient id="orb1" cx="50%" cy="50%" r="50%">
      <stop offset="0%" stop-color="${theme.accent}" stop-opacity="0.32"/>
      <stop offset="100%" stop-color="${theme.accent}" stop-opacity="0"/>
    </radialGradient>
    <radialGradient id="orb2" cx="50%" cy="50%" r="50%">
      <stop offset="0%" stop-color="${theme.accent}" stop-opacity="0.20"/>
      <stop offset="100%" stop-color="${theme.accent}" stop-opacity="0"/>
    </radialGradient>
    <linearGradient id="accentBar" x1="0%" y1="0%" x2="100%" y2="0%">
      <stop offset="0%" stop-color="${theme.accent}" stop-opacity="0"/>
      <stop offset="50%" stop-color="${theme.accent}" stop-opacity="1"/>
      <stop offset="100%" stop-color="${theme.accent}" stop-opacity="0"/>
    </linearGradient>
  </defs>
  <rect width="1200" height="630" fill="url(#bg)"/>
  <circle cx="1060" cy="110" r="280" fill="url(#orb1)"/>
  <circle cx="140" cy="540" r="320" fill="url(#orb2)"/>

  <rect x="72" y="60" width="56" height="56" rx="14" fill="${theme.accent}"/>
  <text x="100" y="96" text-anchor="middle" fill="#FFFFFF" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif" font-size="22" font-weight="800">${escapeXml(theme.label)}</text>
  <text x="146" y="96" fill="#F8FAFC" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif" font-size="26" font-weight="700">ToLearn Blog</text>
  ${categoryBadge}

  ${titleMarkup}

  <text x="72" y="566" fill="#94A3B8" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif" font-size="22" font-weight="500">tolearn.blog · AI Systems, Coding Agents &amp; Technical SEO</text>
  <rect x="980" y="556" width="148" height="6" rx="3" fill="${theme.accent}" fill-opacity="0.75"/>
  <rect x="0" y="624" width="1200" height="6" fill="url(#accentBar)"/>
</svg>`
}

function buildBrandIconSvg(size) {
  const radius = Math.round(size * 0.22)
  const fontSize = Math.round(size * 0.44)
  const y = Math.round(size * 0.65)
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}">
  <defs>
    <linearGradient id="iconBg" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#0F172A"/>
      <stop offset="100%" stop-color="#1E1B4B"/>
    </linearGradient>
  </defs>
  <rect width="${size}" height="${size}" rx="${radius}" fill="url(#iconBg)"/>
  <circle cx="${Math.round(size * 0.8)}" cy="${Math.round(size * 0.22)}" r="${Math.round(size * 0.16)}" fill="#6366F1" fill-opacity="0.35"/>
  <text x="50%" y="${y}" text-anchor="middle" fill="#818CF8" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif" font-size="${fontSize}" font-weight="800" letter-spacing="-0.04em">TL</text>
</svg>`
}

async function renderPngIfChanged(svg, targetPath, hashMap, key) {
  const digest = crypto.createHash('sha1').update(svg).digest('hex').slice(0, 12)
  if (hashMap[key] === digest && fs.existsSync(targetPath)) {
    return false
  }
  await sharp(Buffer.from(svg))
    .png({compressionLevel: 9, palette: true, quality: 90})
    .toFile(targetPath)
  hashMap[key] = digest
  return true
}

async function generateBrandIcons(hashMap) {
  const icons = [
    {file: 'apple-touch-icon.png', size: 180},
    {file: 'icon-192.png', size: 192},
    {file: 'icon-512.png', size: 512},
    {file: 'logo-512.png', size: 512},
  ]
  let generated = 0
  for (const icon of icons) {
    const targetPath = path.join(root, 'public', icon.file)
    const svg = buildBrandIconSvg(icon.size)
    if (await renderPngIfChanged(svg, targetPath, hashMap, `icon:${icon.file}`)) {
      generated++
    }
  }
  return generated
}

async function convertPublicPngsToWebp() {
  const imagesDir = path.join(root, 'public', 'images')
  if (!fs.existsSync(imagesDir)) return 0
  let converted = 0
  for (const file of fs.readdirSync(imagesDir)) {
    if (!file.endsWith('.png')) continue
    const sourcePath = path.join(imagesDir, file)
    const targetPath = path.join(imagesDir, file.replace(/\.png$/, '.webp'))
    const sourceStat = fs.statSync(sourcePath)
    if (fs.existsSync(targetPath) && fs.statSync(targetPath).mtimeMs >= sourceStat.mtimeMs) {
      continue
    }
    await sharp(sourcePath).webp({quality: 82, effort: 5}).toFile(targetPath)
    converted++
  }
  return converted
}

function extractTitleFromOgQuery(image) {
  if (!image || !image.startsWith('/og')) return null
  try {
    const parsed = new URL(image, 'https://tolearn.blog')
    return parsed.searchParams.get('title')
  } catch {
    return null
  }
}

async function main() {
  const blogIndex = require('../app/lib/blog-index.generated.json')
  const ogDir = path.join(root, 'public', 'og')
  fs.mkdirSync(ogDir, {recursive: true})

  const cacheFile = path.join(root, 'app', 'lib', 'og-manifest.generated.json')
  const hashCacheFile = path.join(root, 'app', 'lib', '.og-hashes.generated.json')
  const hashes = fs.existsSync(hashCacheFile)
    ? JSON.parse(fs.readFileSync(hashCacheFile, 'utf8'))
    : {}

  const bySlug = {}
  const byTitle = {}
  let generatedCount = 0

  // Default homepage/fallback OG card
  const defaultSvg = buildOgSvg('ToLearn Blog — AI Systems, Coding Agents & Technical SEO', 'AI & SEO')
  if (await renderPngIfChanged(defaultSvg, path.join(ogDir, 'default.png'), hashes, 'og:default')) {
    generatedCount++
  }

  for (const [slug, entry] of Object.entries(blogIndex.sources)) {
    const ogQueryTitle = extractTitleFromOgQuery(entry.metadata?.image)
    const cardTitle = ogQueryTitle || entry.metadata?.title || slug
    const category = entry.metadata?.category || ''
    const outputFile = `${slug}.png`
    const publicPath = `/og/${outputFile}`
    const svg = buildOgSvg(cardTitle, category)

    if (await renderPngIfChanged(svg, path.join(ogDir, outputFile), hashes, `og:${slug}`)) {
      generatedCount++
    }

    bySlug[slug] = publicPath
    for (const candidate of [cardTitle, entry.metadata?.title, entry.metadata?.seoTitle]) {
      if (candidate) {
        byTitle[normalizeTitle(candidate).toLowerCase()] = publicPath
      }
    }
  }

  const iconCount = await generateBrandIcons(hashes)
  const webpCount = await convertPublicPngsToWebp()

  // Keep runtime manifest minimal; store build hashes separately for incremental runs.
  fs.writeFileSync(cacheFile, JSON.stringify({bySlug, byTitle}))
  fs.writeFileSync(hashCacheFile, JSON.stringify(hashes))

  // Write build-version hash for automatic Cloudflare Edge Cache invalidation on deploy
  const buildHash = crypto
    .createHash('sha1')
    .update(JSON.stringify(hashes))
    .update(String(Object.keys(blogIndex.sources).length))
    .digest('hex')
    .slice(0, 10)
  fs.writeFileSync(
    path.join(root, 'app', 'lib', 'cache-version.generated.js'),
    `// Generated by scripts/generate-og-images.mjs\nexport const EDGE_CACHE_VERSION = ${JSON.stringify(buildHash)}\n`
  )

  console.log(
    `Prepared static OG images (${Object.keys(bySlug).length} posts, ${generatedCount} updated), ${iconCount} brand icons, ${webpCount} WebP conversions (cache v=${buildHash}).`
  )
}

main().catch((error) => {
  console.error('Failed to generate static OG images/icons:', error)
  process.exit(1)
})
