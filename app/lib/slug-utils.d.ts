import type { Heading } from '@/app/types'

export declare const slugMappings: Readonly<Record<string, string>>
export declare function slugify(str: string): string
export declare function createCleanSlug(filename: string): string
export declare function extractHeadings(content: string): Heading[]
export declare function countWords(content: string): number
export declare function calculateReadingTime(content: string, wordsPerMinute?: number): number
