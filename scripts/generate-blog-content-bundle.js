const fs = require('node:fs')
const path = require('node:path')
const {locales, defaultLocale} = require('../app/lib/i18n-paths')

const root = path.join(process.cwd(), 'app', 'blog')

function readMdx(directory) {
  if (!fs.existsSync(directory)) return {}
  return Object.fromEntries(
    fs.readdirSync(directory)
      .filter((file) => file.endsWith('.mdx'))
      .sort()
      .map((file) => [file.slice(0, -4), fs.readFileSync(path.join(directory, file), 'utf8')])
  )
}

const bundle = {
  sources: readMdx(path.join(root, 'posts')),
  translations: Object.fromEntries(
    locales.filter((locale) => locale !== defaultLocale)
      .map((locale) => [locale, readMdx(path.join(root, 'translations', locale))])
  ),
}

const libraryDirectory = path.join(root, '..', 'lib')
const parseMetadata = (raw) => {
  const match = /---\s*([\s\S]*?)\s*---/.exec(raw)
  if (!match) return {}
  return Object.fromEntries(match[1].trim().split('\n').map((line) => {
    const [key, ...value] = line.split(': ')
    return [key.trim(), value.join(': ').trim().replace(/^['"](.*)['"]$/, '$1')]
  }).filter(([key]) => key))
}
const metadata = {
  sources: Object.fromEntries(Object.entries(bundle.sources).map(([slug, raw]) => [slug, parseMetadata(raw)])),
  translations: Object.fromEntries(Object.entries(bundle.translations).map(([locale, posts]) => [
    locale,
    Object.fromEntries(Object.entries(posts).map(([slug, raw]) => [slug, parseMetadata(raw)])),
  ])),
}

fs.writeFileSync(path.join(libraryDirectory, 'blog-content.generated.json'), JSON.stringify(bundle))
fs.writeFileSync(path.join(libraryDirectory, 'blog-source.generated.json'), JSON.stringify(bundle.sources))
fs.writeFileSync(path.join(libraryDirectory, 'blog-translation-metadata.generated.json'), JSON.stringify(metadata))
for (const [locale, posts] of Object.entries(bundle.translations)) {
  fs.writeFileSync(path.join(libraryDirectory, `blog-translations-${locale}.generated.json`), JSON.stringify(posts))
}
console.log(`Bundled ${Object.keys(bundle.sources).length} source posts and ${Object.values(bundle.translations).reduce((count, posts) => count + Object.keys(posts).length, 0)} translations.`)
