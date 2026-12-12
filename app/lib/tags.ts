import { getBlogPosts, getBlogPostsMetadata } from 'app/blog/utils'
import { normalizeTagName, normalizeTagSlug, toTagSlug } from 'app/lib/tag-utils'

export const MIN_POSTS_FOR_INDEXED_TAG_PAGE = 2
export { normalizeTagName, normalizeTagSlug, toTagSlug } from 'app/lib/tag-utils'

export function getTagCounts(): Record<string, number> {
  const countsBySlug = new Map<string, { label: string; count: number }>()

  for (const post of getBlogPosts()) {
    const seenSlugs = new Set<string>()
    for (const tag of post.metadata.tags || []) {
      const label = normalizeTagName(tag)
      const slug = toTagSlug(label)
      if (!label || !slug || seenSlugs.has(slug)) continue
      seenSlugs.add(slug)

      const entry = countsBySlug.get(slug)
      if (entry) {
        entry.count += 1
      } else {
        countsBySlug.set(slug, { label, count: 1 })
      }
    }
  }

  return Object.fromEntries(
    Array.from(countsBySlug.values(), ({ label, count }) => [label, count])
  )
}

export function getAllTags(): string[] {
  return Object.keys(getTagCounts())
}

export function getTagCountBySlug(tagSlug: string): number {
  const counts = getTagCounts()
  const match = Object.entries(counts).find(([tag]) => toTagSlug(tag) === tagSlug)
  return match ? match[1] : 0
}

export function getDisplayTag(tagSlug: string, tags: string[]): string {
  const match = tags.find((tag) => toTagSlug(tag) === tagSlug)
  return match || tagSlug
}

export function getPostsForTag(tagSlug: string) {
  return getBlogPostsMetadata().filter(
    (post) => post.metadata.tags && post.metadata.tags.some((tag) => toTagSlug(tag) === tagSlug)
  )
}

export function shouldIndexTagPage(postCount: number): boolean {
  return postCount >= MIN_POSTS_FOR_INDEXED_TAG_PAGE
}
