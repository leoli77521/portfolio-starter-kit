const fs = require('node:fs')

// Read captures of the original response, never hydrated document.outerHTML.
// No network requests or Google Search Console mutations are performed here.
function decodeEntities(value) {
  const named = {amp: '&', quot: '"', apos: "'", lt: '<', gt: '>'}
  return value.replace(/&(#x[0-9a-f]+|#\d+|amp|quot|apos|lt|gt);/gi, (entity, name) => {
    if (name.startsWith('#')) {
      const code = name[1].toLowerCase() === 'x'
        ? parseInt(name.slice(2), 16) : parseInt(name.slice(1), 10)
      return code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : entity
    }
    return named[name.toLowerCase()]
  })
}

function attributes(source) {
  const result = {}
  const pattern = /([^\s=/'"<>]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g
  for (const match of source.matchAll(pattern)) {
    const name = match[1].toLowerCase()
    if (!Object.hasOwn(result, name)) result[name] = decodeEntities(match[2] ?? match[3] ?? match[4] ?? '')
  }
  return result
}

function htmlSignals(html) {
  const canonicals = []
  const robots = []
  let inHead = false
  let hasHead = false
  let ignoredElement = null
  // Tokens respect quoted attributes, comments and raw text. This deliberately
  // inspects the explicit Next.js SSR head; it is not a browser DOM repairer.
  const tags = /<!--[\s\S]*?(?:-->|$)|<![^>]*>|<(\/?[a-z][\w:-]*)\b((?:[^"'<>]|"[^"]*"|'[^']*')*)>/gi
  for (const match of html.matchAll(tags)) {
    if (!match[1]) continue
    const tag = match[1].toLowerCase()
    if (ignoredElement) {
      if (tag === `/${ignoredElement}`) ignoredElement = null
      continue
    }
    if (['script', 'style', 'textarea', 'title', 'template', 'noscript'].includes(tag)) {
      ignoredElement = tag
      continue
    }
    if (tag === 'head') {inHead = true; hasHead = true}
    if (tag === '/head' || tag === 'body') inHead = false
    if (tag !== 'link' && tag !== 'meta') continue
    const attrs = attributes(match[2])
    if (tag === 'link' && (attrs.rel || '').toLowerCase().split(/\s+/).includes('canonical')) {
      canonicals.push({href: attrs.href || '', inHead})
    }
    if (tag === 'meta' && ['robots', 'googlebot'].includes((attrs.name || '').toLowerCase())) {
      robots.push({name: attrs.name.toLowerCase(), content: attrs.content || '', inHead})
    }
  }
  return {hasHead, canonicals, robots}
}

function headerValues(headers, name) {
  const entries = Array.isArray(headers) ? headers : Object.entries(headers || {})
  return entries.filter(([key]) => key.toLowerCase() === name)
    .flatMap(([, value]) => Array.isArray(value) ? value : [value]).map(String)
}

function httpCanonicals(values) {
  // A Link URI or quoted parameter may contain a comma.
  return values.flatMap((value) => {
    const links = []
    let start = 0
    let quoted = false
    let uri = false
    for (let index = 0; index <= value.length; index++) {
      const char = value[index]
      if (char === '"' && value[index - 1] !== '\\') quoted = !quoted
      if (!quoted && char === '<') uri = true
      if (!quoted && char === '>') uri = false
      if (index !== value.length && (char !== ',' || quoted || uri)) continue
      const link = value.slice(start, index).trim()
      start = index + 1
      const match = link.match(/^<([^>]+)>([\s\S]*)$/)
      if (!match) continue
      const rel = match[2].match(/;\s*rel\s*=\s*(?:"([^"]*)"|([^;\s]+))/i)
      if ((rel?.[1] || rel?.[2] || '').toLowerCase().split(/\s+/).includes('canonical')) links.push(match[1])
    }
    return links
  })
}

function hasGoogleNoindex(value, scoped = false) {
  const valueDirectives = new Set(['max-snippet', 'max-image-preview', 'max-video-preview', 'unavailable_after'])
  let agent = null
  return value.toLowerCase().split(',').some((part) => {
    const match = scoped && part.trim().match(/^([\w-]+)\s*:\s*(.*)$/)
    // A directive's colon (for example unavailable_after: date) does not
    // introduce a crawler scope. Keep the current scope for following rules.
    const hasAgentPrefix = match && !valueDirectives.has(match[1])
    const directive = hasAgentPrefix ? match[2] : part.trim()
    if (hasAgentPrefix) agent = match[1]
    return (!agent || agent === 'googlebot') && /^(?:noindex|none)(?:\s|$)/.test(directive)
  })
}

function auditResponse(capture) {
  const issues = []
  const fail = (code, message) => issues.push({code, message})
  if (typeof capture.html !== 'string') throw new Error('Capture must include original response html as a string')
  const expected = new URL(capture.expectedCanonical)
  if (expected.protocol !== 'https:' || expected.hash || expected.search) {
    throw new Error('expectedCanonical must be a clean absolute HTTPS URL')
  }
  const expectedCanonical = expected.href
  const signals = htmlSignals(capture.html)
  const headers = capture.headers || {}
  const contentType = headerValues(headers, 'content-type').join(', ')
  const headerCanonicals = httpCanonicals(headerValues(headers, 'link'))
  const xRobots = headerValues(headers, 'x-robots-tag')
  if (capture.status !== 200) fail('http-status', `Expected final HTTP 200; received ${capture.status}`)
  if (!/\btext\/html\b/i.test(contentType)) fail('content-type', `Expected text/html; received ${contentType || 'no Content-Type'}`)
  if (!signals.hasHead) fail('missing-head', 'Original response has no explicit HTML head')
  if (signals.canonicals.length !== 1) fail('canonical-count', `Expected one HTML canonical; received ${signals.canonicals.length}`)
  for (const canonical of signals.canonicals) {
    if (!canonical.inHead) fail('canonical-outside-head', 'HTML canonical is outside the explicit SSR head')
    if (canonical.href !== expectedCanonical) fail('html-canonical-mismatch', `HTML canonical ${canonical.href || '(empty)'} differs from ${expectedCanonical}`)
  }
  for (const canonical of headerCanonicals) {
    if (canonical !== expectedCanonical) fail('http-canonical-mismatch', `HTTP Link canonical ${canonical} differs from ${expectedCanonical}`)
  }
  const noindex = signals.robots.some((robot) => hasGoogleNoindex(robot.content)) || xRobots.some((value) => hasGoogleNoindex(value, true))
  const expectedIndexable = capture.expectedIndexable !== false
  if (noindex === expectedIndexable) fail('robots-policy-mismatch', expectedIndexable
    ? 'A robots meta or X-Robots-Tag excludes Google indexing'
    : 'Expected a noindex directive for this intentionally excluded page')
  return {
    requestedUrl: capture.requestedUrl || null,
    responseUrl: capture.url || null,
    status: capture.status,
    expectedCanonical,
    expectedIndexable,
    contentType,
    htmlCanonicals: signals.canonicals,
    httpCanonicals: headerCanonicals,
    robots: signals.robots,
    xRobots,
    issues,
    passed: issues.length === 0,
  }
}

function auditCaptures(input) {
  const captures = Array.isArray(input) ? input : [input]
  if (!captures.length) throw new Error('Capture list is empty')
  const responses = captures.map(auditResponse)
  return {
    auditedAt: new Date().toISOString(),
    passed: responses.every((response) => response.passed),
    responses,
    limits: 'Checks captured HTTP responses and explicit SSR metadata only. Does not verify robots.txt, historical Googlebot responses, Google-selected canonical, redirect chains, or indexing recovery. A preview response URL may differ from its production canonical.',
  }
}

if (require.main === module) {
  try {
    const filename = process.argv[2]
    if (!filename || filename.startsWith('--')) throw new Error('Usage: node scripts/audit-canonical-responses.js capture.json [--strict]')
    const report = auditCaptures(JSON.parse(fs.readFileSync(filename, 'utf8')))
    console.log(JSON.stringify(report, null, 2))
    if (process.argv.includes('--strict') && !report.passed) process.exitCode = 1
  } catch (error) {
    console.error(error.message)
    process.exitCode = 1
  }
}

module.exports = {auditCaptures, auditResponse}
