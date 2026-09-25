const fs = require('node:fs')
const path = require('node:path')

const root = process.cwd()
const routes = [
  'robots.txt',
  'sitemap.xml',
  ...['zh', 'de', 'fr', 'th', 'pt'].map((locale) => `sitemap/${locale}.xml`),
]

for (const route of routes) {
  const source = path.join(root, '.next', 'server', 'app', `${route}.body`)
  const target = path.join(root, '.open-next', 'assets', route)
  if (!fs.existsSync(source)) throw new Error(`Missing prerendered route: ${source}`)
  fs.mkdirSync(path.dirname(target), {recursive: true})
  fs.copyFileSync(source, target)
}

console.log(`Copied ${routes.length} prerendered SEO files to Cloudflare assets.`)
