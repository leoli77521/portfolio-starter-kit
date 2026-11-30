import { timingSafeEqual } from 'node:crypto'
import { getBlogPosts } from 'app/blog/utils'
import { NextResponse } from 'next/server'
import type { SearchResult } from '@/app/types'

function isAuthorized(authHeader: string | null, secret: string) {
  const expected = `Bearer ${secret}`
  if (!authHeader || authHeader.length !== expected.length) {
    return false
  }
  return timingSafeEqual(Buffer.from(authHeader), Buffer.from(expected))
}

// Cache configuration
const CACHE_TTL = 60 * 60 * 1000 // 1 hour in milliseconds
const EDGE_CACHE_SECONDS = 60 * 60
const EDGE_STALE_WHILE_REVALIDATE_SECONDS = 2 * EDGE_CACHE_SECONDS

// In-memory cache
let cachedPosts: SearchResult[] | null = null
let cacheTimestamp: number | null = null

function isCacheValid(): boolean {
  if (!cachedPosts || !cacheTimestamp) return false
  return Date.now() - cacheTimestamp < CACHE_TTL
}

function getCachedPosts(): SearchResult[] {
  if (isCacheValid() && cachedPosts) {
    return cachedPosts
  }

  // Refresh cache
  const posts = getBlogPosts().map((post) => ({
    slug: post.slug,
    title: post.metadata.title,
    summary: post.metadata.summary,
    publishedAt: post.metadata.publishedAt,
  }))

  cachedPosts = posts
  cacheTimestamp = Date.now()

  return posts
}

export async function GET() {
  try {
    const posts = getCachedPosts()

    return NextResponse.json(posts, {
      headers: {
        'Cache-Control': `public, s-maxage=${EDGE_CACHE_SECONDS}, stale-while-revalidate=${EDGE_STALE_WHILE_REVALIDATE_SECONDS}`,
      },
    })
  } catch (error) {
    console.error('Error fetching posts for search:', error)

    // Clear cache on error
    cachedPosts = null
    cacheTimestamp = null

    return NextResponse.json(
      { error: 'Failed to fetch posts. Please try again later.' },
      { status: 500 }
    )
  }
}

// Function to invalidate cache (can be called internally or via revalidation)
function invalidateSearchCache(): void {
  cachedPosts = null
  cacheTimestamp = null
}

// POST endpoint to manually invalidate cache (protected, fail-closed)
export async function POST(request: Request) {
  const expectedToken = process.env.CACHE_INVALIDATION_TOKEN

  if (!expectedToken) {
    return NextResponse.json({ error: 'Server misconfigured' }, { status: 500 })
  }

  if (!isAuthorized(request.headers.get('authorization'), expectedToken)) {
    return new Response('Unauthorized', { status: 401 })
  }

  invalidateSearchCache()
  return new Response('Cache invalidated', { status: 200 })
}
