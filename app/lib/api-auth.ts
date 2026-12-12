import { timingSafeEqual } from 'node:crypto'

/**
 * Constant-time Bearer token check. Fails closed when secret is missing or empty.
 */
export function verifyBearerSecret(authHeader: string | null, secret: string | undefined): boolean {
  const normalizedSecret = secret?.trim()
  if (!normalizedSecret || !authHeader) {
    return false
  }

  const encoder = new TextEncoder()
  const expected = encoder.encode(`Bearer ${normalizedSecret}`)
  const actual = encoder.encode(authHeader)

  if (actual.byteLength !== expected.byteLength) {
    return false
  }

  return timingSafeEqual(actual, expected)
}
