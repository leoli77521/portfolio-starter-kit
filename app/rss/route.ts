import { baseUrl } from 'app/sitemap'
import { getBlogPosts } from 'app/blog/utils'

function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;')
}

export async function GET() {
  const allBlogs = [...getBlogPosts()].sort(
    (a, b) =>
      new Date(b.metadata.publishedAt).getTime() - new Date(a.metadata.publishedAt).getTime()
  )

  const lastBuildDate = allBlogs[0]?.metadata.updatedAt || allBlogs[0]?.metadata.publishedAt
  const lastBuildDateXml = lastBuildDate
    ? `<lastBuildDate>${new Date(lastBuildDate).toUTCString()}</lastBuildDate>`
    : ''

  const itemsXml = allBlogs
    .map((post) => {
      const articleUrl = `${baseUrl}/blog/${encodeURIComponent(post.slug)}`
      const categoryXml = post.metadata.category
        ? `<category>${escapeXml(post.metadata.category)}</category>`
        : ''
      return `<item>
          <title>${escapeXml(post.metadata.title)}</title>
          <link>${articleUrl}</link>
          <description>${escapeXml(post.metadata.summary || '')}</description>
          ${categoryXml}
          <guid isPermaLink="true">${articleUrl}</guid>
          <pubDate>${new Date(post.metadata.publishedAt).toUTCString()}</pubDate>
        </item>`
    })
    .join('\n')

  const rssFeed = `<?xml version="1.0" encoding="UTF-8" ?>
  <rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">
    <channel>
        <title>ToLearn Blog - AI Systems, Coding Agents &amp; Technical SEO</title>
        <link>${baseUrl}</link>
        <description>Practical analysis of AI systems, coding agents, search visibility, and modern web execution.</description>
        <language>en-us</language>
        ${lastBuildDateXml}
        <atom:link href="${baseUrl}/rss" rel="self" type="application/rss+xml" />
        ${itemsXml}
    </channel>
  </rss>`

  return new Response(rssFeed, {
    headers: {
      'Content-Type': 'application/rss+xml; charset=utf-8',
      'Cache-Control': 'public, max-age=600, s-maxage=3600, stale-while-revalidate=86400',
      'X-Robots-Tag': 'noindex, follow',
    },
  })
}
