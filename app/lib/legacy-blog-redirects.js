const nonDefaultLocalePattern = 'zh|de|fr|th|pt'

const legacyPathPrefixes = ['/blog', '/posts', '/articles', '/article', '/blog/post']
const legacyFileSuffixes = ['', '.html', '.htm', '.php', '.aspx']
const legacyLocalePrefix = new RegExp(`^/(en|${nonDefaultLocalePattern})(/.*)$`)

const legacyBlogRedirects = Object.freeze([
  {
    source: '/blog/claude-ai-now-executes-code',
    destination: '/blog/2026-03-09-gpt-5-4-codex-agent-stack',
  },
  {
    source: '/blog/2026-03-09-claude-firefox-ai-bug-hunters',
    destination: '/blog/2026-03-09-gpt-5-4-codex-agent-stack',
  },
  {
    source: '/topics/ai-model-comparisons',
    destination: '/ai-models',
  },
])

const legacyStaticRedirects = Object.freeze([
  {source: '/sitemap', destination: '/sitemap.xml'},
  {source: '/index.html', destination: '/'},
  {source: '/index.php', destination: '/'},
  {source: '/index.htm', destination: '/'},
])

function getLegacySources(source) {
  const articleSlug = source.startsWith('/blog/') ? source.slice('/blog/'.length) : null
  return articleSlug
    ? legacyPathPrefixes.flatMap((prefix) =>
        legacyFileSuffixes.map((suffix) => `${prefix}/${articleSlug}${suffix}`)
      )
    : [source]
}

function getLegacyBlogRedirects() {
  return legacyBlogRedirects.flatMap(({source, destination}) => {
    const isArticleRedirect = source.startsWith('/blog/')
    return getLegacySources(source).flatMap((redirectSource) => [
      {source: redirectSource, destination, permanent: true},
      {
        source: `/:locale(${nonDefaultLocalePattern})${redirectSource}`,
        destination: isArticleRedirect ? `/:locale${destination}` : destination,
        permanent: true,
      },
    ])
  })
}

const legacyDestinations = new Map(legacyBlogRedirects.flatMap(({source, destination}) =>
  getLegacySources(source).map((pathname) => [pathname, destination])
))
const legacyStaticDestinations = new Map(legacyStaticRedirects.map(({source, destination}) =>
  [source, destination]
))

// Middleware uses the original URL's search string. Config redirects on the
// Cloudflare adapter rebuild decoded query values and can corrupt click IDs.
function resolveLegacyRedirect(pathname) {
  // Next config's route matcher was case-insensitive; preserve that behavior.
  const normalizedPath = pathname.toLowerCase()
  const staticDestination = legacyStaticDestinations.get(normalizedPath)
  if (staticDestination) {
    return staticDestination
  }

  const localized = normalizedPath.match(legacyLocalePrefix)
  const destination = legacyDestinations.get(localized ? localized[2] : normalizedPath)
  if (!destination) {
    return null
  }

  return localized && localized[1] !== 'en' && destination.startsWith('/blog/')
    ? `/${localized[1]}${destination}`
    : destination
}

function isLegacyBlogSlug(slug) {
  return legacyBlogRedirects.some((redirect) => redirect.source === `/blog/${slug}`)
}

module.exports = {
  getLegacyBlogRedirects,
  resolveLegacyRedirect,
  legacyStaticRedirects,
  isLegacyBlogSlug,
  legacyBlogRedirects,
}
