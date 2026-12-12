const slugMappings = Object.freeze({
  SEO: 'seo-optimization-guide',
  'AI生成PPT': 'ai-generated-presentations',
  'AI-Revolution-Finance': 'ai-revolution-finance',
  'AI-Revolution-American-Workplaces': 'ai-revolution-american-workplaces',
})

const CJK_CHAR_REGEX = /[\u3040-\u30FF\u3400-\u4DBF\u4E00-\u9FFF\uAC00-\uD7AF]/g
const THAI_CHAR_REGEX = /[\u0E00-\u0E7F]/g

/**
 * Convert a string to a URL-friendly slug.
 */
function slugify(str) {
  return String(str || '')
    .toLowerCase()
    .trim()
    .replace(/\s+/g, '-')
    .replace(/&/g, '-and-')
    .replace(/[^\w-]+/g, '')
    .replace(/--+/g, '-')
    .replace(/^-|-$/g, '')
}

/**
 * Create a clean SEO-friendly slug from a filename or raw slug.
 */
function createCleanSlug(filename) {
  const slug = String(filename || '').replace(/\.[^/.]+$/, '').trim()

  if (Object.hasOwn(slugMappings, slug)) {
    return slugMappings[slug]
  }

  return slug
    .toLowerCase()
    .replace(/[^a-z0-9-]/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
}

/**
 * Extract markdown headings for table of contents generation.
 */
function extractHeadings(content) {
  const headings = []
  const lines = String(content || '').split('\n')
  let inCodeBlock = false

  for (const line of lines) {
    if (line.trim().startsWith('```')) {
      inCodeBlock = !inCodeBlock
      continue
    }
    if (inCodeBlock) continue

    const lineMatch = line.match(/^(#{1,6})\s+(.+)$/)
    if (lineMatch) {
      const level = lineMatch[1].length
      const text = lineMatch[2].trim()
      headings.push({ level, text, slug: slugify(text) })
    }
  }

  return headings
}

/**
 * Count words accurately across Latin, CJK, and Thai content.
 */
function countWords(content) {
  const text = String(content || '').trim()
  if (!text) return 0

  const cjkMatches = text.match(CJK_CHAR_REGEX)
  const thaiMatches = text.match(THAI_CHAR_REGEX)
  const cjkCount = cjkMatches ? cjkMatches.length : 0
  const thaiCount = thaiMatches ? thaiMatches.length : 0

  const remaining = text
    .replace(CJK_CHAR_REGEX, ' ')
    .replace(THAI_CHAR_REGEX, ' ')
    .trim()
  const latinWords = remaining ? remaining.split(/\s+/).filter(Boolean).length : 0

  return latinWords + cjkCount + Math.ceil(thaiCount / 5)
}

/**
 * Estimate reading time in minutes across Latin, CJK, and Thai content.
 */
function calculateReadingTime(content, wordsPerMinute = 225) {
  const text = String(content || '').trim()
  if (!text) return 1

  const cjkMatches = text.match(CJK_CHAR_REGEX)
  const thaiMatches = text.match(THAI_CHAR_REGEX)
  const cjkCount = cjkMatches ? cjkMatches.length : 0
  const thaiCount = thaiMatches ? thaiMatches.length : 0

  const remaining = text
    .replace(CJK_CHAR_REGEX, ' ')
    .replace(THAI_CHAR_REGEX, ' ')
    .trim()
  const latinWords = remaining ? remaining.split(/\s+/).filter(Boolean).length : 0

  // Normalize CJK (~400 chars/min) and Thai (~1500 chars/min) to Latin WPM.
  const normalizedWords = latinWords + cjkCount / 1.8 + thaiCount / 6.5
  return Math.max(1, Math.ceil(normalizedWords / wordsPerMinute))
}

module.exports = {
  slugMappings,
  slugify,
  createCleanSlug,
  extractHeadings,
  countWords,
  calculateReadingTime,
}
