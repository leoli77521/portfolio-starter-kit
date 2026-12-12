import { timingSafeEqual } from 'node:crypto'

/**
 * Constant-time Bearer token check. Fails closed when secret is missing or empty.
 */
export function verifyBearerSecret(authHeader: string | null, secret: string | undefined): boolean {
  const normalizedSecret = secret?.trim()
  if (!normalizedSecret || !authHeader) {
    return false
  }

  const expected = Buffer.from(`Bearer ${normalizedSecret}`, 'utf8')
  const actual = Buffer.from(authHeader, 'utf8')

  if (actual.length !== expected.length) {
    return false
  }

  return timingSafeEqual(actual, expected)
}
