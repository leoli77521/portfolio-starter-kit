import fs from 'node:fs'
import path from 'node:path'
import {createRequire} from 'node:module'
import {compile} from '@mdx-js/mdx'
import remarkGfm from 'remark-gfm'

const require = createRequire(import.meta.url)
const {createCleanSlug} = require('../app/lib/slug-utils')

const root = process.cwd()
const output = path.join(root, 'app', 'lib', 'mdx-generated')
fs.mkdirSync(output, {recursive: true})
for (const file of fs.readdirSync(output)) fs.unlinkSync(path.join(output, file))

function insertInArticleAd(source) {
  const positions = []
  const linePattern = /^(.*)$/gm
  let inCodeFence = false
  let match
  while ((match = linePattern.exec(source)) !== null) {
    const line = match[1]
    if (/^\s*(```|~~~)/.test(line)) inCodeFence = !inCodeFence
    else if (!inCodeFence && /^##\s+\S/.test(line)) positions.push(match.index)
    if (linePattern.lastIndex === match.index) linePattern.lastIndex += 1
  }
  if (positions.length < 2) return source
  const target = source.length * 0.4
  const insertion = positions.find((position) => position >= target) || positions[Math.floor(positions.length / 2)]
  return `${source.slice(0, insertion).trimEnd()}\n\n<InArticleAdPlacement />\n\n${source.slice(insertion).trimStart()}`
}

const bundle = JSON.parse(fs.readFileSync(path.join(root, 'app', 'lib', 'blog-content.generated.json'), 'utf8'))
const entries = []
let count = 0

async function add(content, key) {
  const identifier = `Post${count++}`
  const compiled = await compile(content.replace(/---\s*[\s\S]*?\s*---/, '').trim(), {
    outputFormat: 'program',
    remarkPlugins: [remarkGfm],
  })
  const file = `${identifier}.mjs`
  fs.writeFileSync(path.join(output, file), String(compiled))
  entries.push(`  ${JSON.stringify(key)}: () => import('./${file}'),`)
}

// Compile each English post once with the conditional InArticleAdPlacement slot.
// CustomMDX renders InArticleAdPlacement as null when ads are disabled, avoiding
// duplicate compiled MDX modules for every English article.
for (const [slug, raw] of Object.entries(bundle.sources)) {
  const cleanSlug = createCleanSlug(slug)
  await add(insertInArticleAd(raw), `en/${cleanSlug}`)
}
for (const [locale, posts] of Object.entries(bundle.translations)) {
  for (const [slug, raw] of Object.entries(posts)) {
    await add(raw, `${locale}/${slug}`)
  }
}

fs.writeFileSync(
  path.join(output, 'index.js'),
  `const modules = {\n${entries.join('\n')}\n}\nexport async function getCompiledMdx(slug, locale = 'en', _withAd = false) {\n  const load = modules[\`\${locale}/\${slug}\`] || modules[\`en/\${slug}\`]\n  return load ? (await load()).default : null\n}\n`
)
console.log(`Compiled ${count} MDX modules for Cloudflare.`)
