const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const vm = require('node:vm')
const {createRequire} = require('node:module')
const test = require('node:test')
const ts = require('typescript')
const {NextRequest, NextResponse} = require('next/server')

const root = path.join(__dirname, '..')

function loadRoute(relativePath, {env = {}, dependencies = {}} = {}) {
  const filename = path.join(root, relativePath)
  const compiled = ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
    fileName: filename,
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2020,
      esModuleInterop: true,
    },
  })
  const module = {exports: {}}
  const requireFromFile = createRequire(filename)
  vm.runInNewContext(
    compiled.outputText,
    {
      module,
      exports: module.exports,
      require: (specifier) =>
        Object.hasOwn(dependencies, specifier) ? dependencies[specifier] : requireFromFile(specifier),
      process: {env: {NODE_ENV: 'production', ...env}},
      Buffer,
      TextEncoder,
      URL,
      Request,
      Response,
      Headers,
      AbortSignal,
      fetch: dependencies.__fetch || fetch,
      console,
    },
    {filename}
  )
  return module.exports
}

const apiAuth = loadRoute('app/lib/api-auth.ts')

test('verifyBearerSecret fails closed on missing secrets and rejects mismatches', () => {
  assert.equal(apiAuth.verifyBearerSecret('Bearer secret', undefined), false)
  assert.equal(apiAuth.verifyBearerSecret('Bearer secret', ''), false)
  assert.equal(apiAuth.verifyBearerSecret(null, 'secret'), false)
  assert.equal(apiAuth.verifyBearerSecret('Bearer wrong', 'secret'), false)
  assert.equal(apiAuth.verifyBearerSecret('Bearer secret', 'secret'), true)
})

test('/api/search POST fails closed when CACHE_INVALIDATION_TOKEN is unset', async () => {
  const route = loadRoute('app/api/search/route.ts', {
    env: {},
    dependencies: {
      'next/server': {NextResponse},
      'app/blog/utils': {getBlogPosts: () => []},
      'app/lib/api-auth': apiAuth,
    },
  })

  const res = await route.POST(new Request('https://tolearn.blog/api/search', {method: 'POST'}))
  assert.equal(res.status, 503)

  const authedRoute = loadRoute('app/api/search/route.ts', {
    env: {CACHE_INVALIDATION_TOKEN: 'super-secret'},
    dependencies: {
      'next/server': {NextResponse},
      'app/blog/utils': {getBlogPosts: () => []},
      'app/lib/api-auth': apiAuth,
    },
  })
  const unauthRes = await authedRoute.POST(
    new Request('https://tolearn.blog/api/search', {method: 'POST'})
  )
  assert.equal(unauthRes.status, 401)

  const okRes = await authedRoute.POST(
    new Request('https://tolearn.blog/api/search', {
      method: 'POST',
      headers: {authorization: 'Bearer super-secret'},
    })
  )
  assert.equal(okRes.status, 200)
})

test('/api/seo-health GET and POST reject unauthenticated production requests', async () => {
  const route = loadRoute('app/api/seo-health/route.ts', {
    env: {CRON_SECRET: 'cron-secret'},
    dependencies: {
      'next/server': {NextRequest, NextResponse},
      'app/sitemap': {baseUrl: 'https://tolearn.blog'},
      'app/lib/i18n-paths': require('../app/lib/i18n-paths'),
      'app/lib/api-auth': apiAuth,
    },
  })

  const getRes = await route.GET(new NextRequest('https://tolearn.blog/api/seo-health'))
  assert.equal(getRes.status, 401)

  const postRes = await route.POST(
    new NextRequest('https://tolearn.blog/api/seo-health', {
      method: 'POST',
      body: JSON.stringify({webhook: true}),
    })
  )
  assert.equal(postRes.status, 401)
})

test('/api/vitals handles malformed JSON and enforces metric allowlist', async () => {
  const route = loadRoute('app/api/vitals/route.ts', {
    env: {},
    dependencies: {'next/server': {NextRequest, NextResponse}},
  })

  const badJson = await route.POST(
    new NextRequest('https://tolearn.blog/api/vitals', {
      method: 'POST',
      body: '{invalid-json',
    })
  )
  assert.equal(badJson.status, 400)

  const badMetric = await route.POST(
    new NextRequest('https://tolearn.blog/api/vitals', {
      method: 'POST',
      body: JSON.stringify({name: 'ARBITRARY', value: 123}),
    })
  )
  assert.equal(badMetric.status, 400)

  const okMetric = await route.POST(
    new NextRequest('https://tolearn.blog/api/vitals', {
      method: 'POST',
      body: JSON.stringify({name: 'LCP', value: 1420, id: 'v1-1'}),
    })
  )
  assert.equal(okMetric.status, 200)
})

test('/api/newsletter traps honeypot submissions without calling upstream', async () => {
  let fetched = false
  const route = loadRoute('app/api/newsletter/route.ts', {
    env: {CONVERTKIT_API_KEY: 'key', CONVERTKIT_FORM_ID: '123'},
    dependencies: {
      'next/server': {NextResponse},
      __fetch: async () => {
        fetched = true
        return new Response('{}', {status: 200})
      },
    },
  })

  const botRes = await route.POST(
    new Request('https://tolearn.blog/api/newsletter', {
      method: 'POST',
      body: JSON.stringify({email: 'bot@example.com', website: 'https://spam.example'}),
    })
  )
  assert.equal(botRes.status, 200)
  assert.equal(fetched, false)
})

test('/api/seo-metrics requires authentication in production', async () => {
  const route = loadRoute('app/api/seo-metrics/route.ts', {
    env: {INTERNAL_ADMIN_SECRET: 'admin-secret'},
    dependencies: {
      'next/server': {NextRequest, NextResponse},
      'data/seo-monitoring.json': require('../data/seo-monitoring.json'),
      'app/lib/api-auth': apiAuth,
    },
  })

  const unauth = await route.GET(new NextRequest('https://tolearn.blog/api/seo-metrics'))
  assert.equal(unauth.status, 401)

  const authed = await route.GET(
    new NextRequest('https://tolearn.blog/api/seo-metrics', {
      headers: {authorization: 'Bearer admin-secret'},
    })
  )
  assert.equal(authed.status, 200)
})
