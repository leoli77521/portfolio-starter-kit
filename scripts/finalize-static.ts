import fs from 'node:fs'
import path from 'node:path'
import { GET as renderOg } from '../server-tools/og/route'
import { staticOgPath } from '../app/lib/static-og'
import { getBlogPosts } from '../app/blog/utils'
import { locales } from '../app/lib/i18n-paths'
import { getLegacyBlogRedirects } from '../app/lib/legacy-blog-redirects'

async function main() {
 const out = path.resolve('out')
 const titles = new Set<string>(['ToLearn Blog'])
 // All fallback social images referenced by public content and pSEO metadata.
 for (const locale of locales) for (const post of getBlogPosts(locale)) titles.add(post.metadata.title)
 function walk(dir: string): string[] {return fs.readdirSync(dir,{withFileTypes:true}).flatMap(e=>e.isDirectory()?walk(path.join(dir,e.name)):[path.join(dir,e.name)])}
 const htmlFiles=walk(out).filter(f=>f.endsWith('.html'))
 const needed = new Set<string>()
 for(const f of htmlFiles) {
  const html=fs.readFileSync(f,'utf8')
  for(const m of html.matchAll(/\/og-images\/[a-f0-9-]+\.png/g)) needed.add(m[0])
  // Metadata titles may be trimmed; harvest JSON and HTML titles as well.
  for(const m of html.matchAll(/<meta[^>]+(?:property="og:title"|name="twitter:title")[^>]+content="([^"]+)"/g)) {
   const title=m[1].replace(/&amp;/g,'&').replace(/&quot;/g,'"').replace(/&#x27;/g,"'").replace(/&lt;/g,'<').replace(/&gt;/g,'>')
   titles.add(title); titles.add(title.replace(/ \| ToLearn Blog$/,''))
  }
 }
 let count=0
 for(const title of titles) {
  const target=staticOgPath(title)
  if(!needed.has(target)) continue
  const response=await renderOg(new Request('https://tolearn.blog/og?title='+encodeURIComponent(title)))
  if(!response.ok) throw Error(`Social image failed: ${title}`)
  const file=path.join(out,target);fs.mkdirSync(path.dirname(file),{recursive:true});fs.writeFileSync(file,Buffer.from(await response.arrayBuffer()));needed.delete(target);count++
 }
 if(needed.size) throw Error(`Missing social image titles for: ${[...needed].join(', ')}`)
 const redirects=['/sitemap /sitemap.xml 301','/index.html / 301','/index.php / 301','/index.htm / 301','/en / 301','/en/* /:splat 301']
 for(const rule of getLegacyBlogRedirects()) {
  if(rule.source.includes(':locale(')) for(const locale of locales.filter(l=>l!=='en')) redirects.push(`${rule.source.replace(/:locale\([^)]+\)/,locale)} ${rule.destination.replace(':locale',locale)} 301`)
  else redirects.push(`${rule.source} ${rule.destination} 301`)
 }
 for(const [from,to] of Object.entries({'/posts':'/blog','/articles':'/blog','/article':'/blog','/blog/posts':'/blog','/blog/articles':'/blog','/home':'/','/index':'/','/feed':'/rss','/rss.xml':'/rss','/feed.xml':'/rss'})) redirects.push(`${from} ${to} 301`)
 for(const from of ['/posts','/articles','/article','/blog/post']) redirects.push(`${from}/* /blog/:splat 301`)
 redirects.push('/tag/* /tags/:splat 301','/category/* /categories/:splat 301','/blog/category/* /categories/:splat 301',`/og ${staticOgPath()} 302`,'/api/search /search-index.json 301','/api/seo-health /seo-health.json 301','/api/seo-metrics /seo-metrics.json 301')
 fs.writeFileSync(path.join(out,'_redirects'),[...new Set(redirects)].join('\n')+'\n')
 fs.writeFileSync(path.join(out,'_headers'),'/*\n  X-Content-Type-Options: nosniff\n  X-Frame-Options: DENY\n  Referrer-Policy: origin-when-cross-origin\n  Permissions-Policy: camera=(), microphone=(), geolocation=()\n/_next/static/*\n  Cache-Control: public, max-age=31536000, immutable\n/rss\n  Content-Type: application/rss+xml; charset=utf-8\n  X-Robots-Tag: noindex, follow\n/seo-health.json\n  X-Robots-Tag: noindex\n/seo-metrics.json\n  X-Robots-Tag: noindex\n')
 const snapshotPath=path.resolve('data/seo-monitoring.json')
 if(fs.existsSync(snapshotPath)) {const d=JSON.parse(fs.readFileSync(snapshotPath,'utf8'));fs.writeFileSync(path.join(out,'seo-metrics.json'),JSON.stringify({property:d.property,timezone:d.timezone,updatedAt:d.updatedAt,latest:d.snapshots?.at(-1)||null,snapshotCount:d.snapshots?.length||0,notes:[...(d.notes||[]),'Static snapshot: updates on deployment.']}))}
 const checks=[
  {name:'Static HTML',passed:htmlFiles.length>0,message:`${htmlFiles.length} pages generated at build time.`},
  {name:'Sitemaps',passed:['sitemap.xml',...locales.filter(l=>l!=='en').map(l=>`sitemap/${l}.xml`)].every(f=>fs.existsSync(path.join(out,f))),message:'Localized sitemaps are static files.'},
  {name:'Social previews',passed:needed.size===0,message:`${count} fallback images generated before deployment.`},
  {name:'Search',passed:locales.every(l=>fs.existsSync(path.join(out,`search-index.${l}.json`))),message:'Search uses browser-side locale indexes.'}
 ]
 const passed=checks.filter(c=>c.passed).length
 fs.writeFileSync(path.join(out,'seo-health.json'),JSON.stringify({timestamp:new Date().toISOString(),overallScore:Math.round(passed/checks.length*100),summary:{passed,total:checks.length,status:'Build-time snapshot'},checks}))
 fs.writeFileSync(path.join(out,'deployment-info.json'),JSON.stringify({generatedAt:new Date().toISOString(),platform:'Cloudflare Pages',rendering:'static',htmlPages:htmlFiles.length,socialImages:count},null,2))
 console.log(`Finalized ${htmlFiles.length} HTML pages, ${count} social images, and static redirects.`)
}
main().catch(e=>{console.error(e);process.exitCode=1})
