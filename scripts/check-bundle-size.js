const fs = require('node:fs')
const path = require('node:path')
const zlib = require('node:zlib')

const WARN_GZIP_MB = 3.5
const FAIL_GZIP_MB = 6.0

const handlerPath = path.join(
  process.cwd(),
  '.open-next',
  'server-functions',
  'default',
  'handler.mjs'
)

if (!fs.existsSync(handlerPath)) {
  console.error(`Worker handler not found at ${handlerPath}. Run "pnpm cf:build" first.`)
  process.exit(1)
}

const raw = fs.readFileSync(handlerPath)
const gzipped = zlib.gzipSync(raw, {level: 9})
const rawMb = raw.length / (1024 * 1024)
const gzipMb = gzipped.length / (1024 * 1024)

console.log(
  `Cloudflare Worker handler.mjs: ${rawMb.toFixed(2)} MB raw, ${gzipMb.toFixed(2)} MB gzipped.`
)

if (gzipMb > FAIL_GZIP_MB) {
  console.error(
    `FAIL: Worker bundle exceeds ${FAIL_GZIP_MB.toFixed(1)} MB gzipped budget (${gzipMb.toFixed(2)} MB).`
  )
  process.exit(1)
}

if (gzipMb > WARN_GZIP_MB) {
  console.warn(
    `WARN: Worker bundle is above ${WARN_GZIP_MB.toFixed(1)} MB gzipped warning threshold (${gzipMb.toFixed(2)} MB).`
  )
}
