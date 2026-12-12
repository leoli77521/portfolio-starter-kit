const fs = require('node:fs')
const path = require('node:path')
const blogIndex = require('../app/lib/blog-index.generated.json')

const baseUrl = process.env.NEXT_PUBLIC_URL || 'https://tolearn.blog'

const posts = Object.entries(blogIndex.sources)
  .map(([slug, entry]) => ({
    slug,
    title: entry.metadata?.title || slug,
    summary: entry.metadata?.summary || '',
    category: entry.metadata?.category || 'Technology',
    publishedAt: entry.metadata?.publishedAt || '',
    updatedAt: entry.metadata?.updatedAt || entry.metadata?.publishedAt || '',
  }))
  .sort((a, b) => new Date(b.updatedAt || b.publishedAt).getTime() - new Date(a.updatedAt || a.publishedAt).getTime())

const topPosts = posts.slice(0, 15)

const lines = [
  '# ToLearn Blog',
  '',
  '> Independent, signal-first technical analysis on AI systems, coding agents, LLM benchmarks, search visibility (SEO/GEO), and modern web engineering.',
  '',
  '## Core Entry Points',
  `- [Home](${baseUrl}/): Editorial overview, topic tracks, and featured AI series`,
  `- [Journal](${baseUrl}/blog): Full archive of ${posts.length} technical articles`,
  `- [AI Coding Agents Directory](${baseUrl}/ai-coding-agents): Architecture, permissions, hooks, MCP, and runtime analysis`,
  `- [AI Models & Benchmarks Directory](${baseUrl}/ai-models): Evidence-backed coding & reasoning model evaluations`,
  `- [AI Tools Directory](${baseUrl}/ai-tools): Practical comparison of AI developer workflows and tools`,
  `- [Topic Hubs](${baseUrl}/topics): Curated multi-part learning paths`,
  `- [Guides](${baseUrl}/guides): Step-by-step engineering & technical SEO playbooks`,
  `- [RSS Feed](${baseUrl}/rss): XML syndication feed`,
  `- [XML Sitemap](${baseUrl}/sitemap.xml): Canonical English index`,
  '',
  '## Latest & Featured Articles',
  ...topPosts.map(
    (post) =>
      `- [${post.title}](${baseUrl}/blog/${encodeURIComponent(post.slug)}): ${post.summary}`
  ),
  '',
  '## Citation Guidelines',
  '- Please cite "ToLearn Blog" with the canonical article URL when quoting benchmarks, architecture diagrams, or analysis.',
  '- Code snippets are provided for educational and engineering reference.',
  '',
]

fs.writeFileSync(path.join(process.cwd(), 'public', 'llms.txt'), lines.join('\n'))
console.log(`Generated public/llms.txt with ${topPosts.length} featured articles.`)
