const assert = require('node:assert/strict')
const test = require('node:test')
const {auditCaptures, auditResponse} = require('./audit-canonical-responses')

const canonical = 'https://tolearn.blog/blog/from-chatbots-to-ai-agents-quiet-revolution'
function capture(overrides = {}) {
  return {
    requestedUrl: canonical,
    url: canonical,
    status: 200,
    expectedCanonical: canonical,
    headers: {'content-type': 'text/html; charset=utf-8'},
    html: `<html><head><link rel="canonical" href="${canonical}"/><meta name="robots" content="index, follow"/></head><body>Article</body></html>`,
    ...overrides,
  }
}
function codes(response) {
  return auditResponse(response).issues.map((issue) => issue.code)
}

test('raw SSR self canonical passes for query URLs and local preview origins', () => {
  assert.equal(auditResponse(capture()).passed, true)
  assert.equal(auditResponse(capture({url: `${canonical}?utm_source=google`})).passed, true)
  assert.equal(auditResponse(capture({url: 'http://localhost:3000/blog/example'})).passed, true)
})

test('missing, external, duplicate, and body-only canonical signals fail', () => {
  const external = 'https://unrelated.invalid/example'
  assert.ok(codes(capture({html: '<html><head></head><body>Article</body></html>'})).includes('canonical-count'))
  assert.ok(codes(capture({html: capture().html.replace(canonical, external)})).includes('html-canonical-mismatch'))
  assert.ok(codes(capture({html: capture().html.replace('</head>', `<link rel="canonical" href="${canonical}"></head>`)})).includes('canonical-count'))
  assert.ok(codes(capture({html: `<html><head></head><body><link rel=canonical href="${canonical}"></body></html>`})).includes('canonical-outside-head'))
})

test('script strings and comments cannot conceal a missing SSR canonical', () => {
  const html = `<html><head><!-- <link rel=canonical href="${canonical}"> --><script>const example='<link rel=canonical href="${canonical}">';</script><title>&lt;link rel=canonical&gt;</title></head><body>Article</body></html>`
  const result = auditResponse(capture({html}))
  assert.equal(result.htmlCanonicals.length, 0)
  assert.ok(result.issues.some((issue) => issue.code === 'canonical-count'))
})

test('attribute order, letter case, rel tokens, entities and quoted angle brackets are parsed', () => {
  const html = `<html><head><LINK data-note="a > b" HREF='${canonical}' REL='alternate CANONICAL'/><meta content='index, follow' name='GOOGLEBOT'></head><body></body></html>`
  assert.equal(auditResponse(capture({html})).passed, true)
  const encoded = capture().html.replace(canonical, canonical.replace('from-', '&#102;rom-'))
  assert.equal(auditResponse(capture({html: encoded})).passed, true)
})

test('HTTP Link canonical is compared even when a correct HTML canonical exists', () => {
  const same = capture({headers: {'Content-Type': 'text/html', Link: `<${canonical}>; rel="canonical", </asset.js>; rel="preload"; title="a,b"`}})
  assert.equal(auditResponse(same).passed, true)
  const conflicting = capture({headers: {'content-type': 'text/html', link: '<https://unrelated.invalid/a,b>; rel=canonical'}})
  assert.ok(codes(conflicting).includes('http-canonical-mismatch'))
})

test('Google robots exclusions in HTML and headers fail while other bot rules do not', () => {
  assert.ok(codes(capture({html: capture().html.replace('index, follow', 'noindex, follow')})).includes('robots-policy-mismatch'))
  assert.ok(codes(capture({headers: {'content-type': 'text/html', 'X-Robots-Tag': 'googlebot: noindex, follow'}})).includes('robots-policy-mismatch'))
  assert.ok(codes(capture({headers: {'content-type': 'text/html', 'X-Robots-Tag': 'none'}})).includes('robots-policy-mismatch'))
  assert.equal(auditResponse(capture({headers: {'content-type': 'text/html', 'x-robots-tag': 'bingbot: noindex, follow'}})).passed, true)
  assert.ok(codes(capture({headers: [['content-type', 'text/html'], ['x-robots-tag', 'bingbot: noindex'], ['x-robots-tag', 'noindex']]})).includes('robots-policy-mismatch'))
})

test('intentional noindex pages are checked against their explicit policy', () => {
  assert.equal(auditResponse(capture({expectedIndexable: false, html: capture().html.replace('index, follow', 'noindex, follow')})).passed, true)
  assert.ok(codes(capture({expectedIndexable: false})).includes('robots-policy-mismatch'))
})

test('colon-valued robots directives do not hide a subsequent Google noindex rule', () => {
  for (const value of [
    'unavailable_after: 25 Jun 2020 15:00:00 PST, noindex',
    'max-snippet: 0, max-image-preview: none, max-video-preview: 0, noindex',
    'googlebot: max-snippet: 0, unavailable_after: 25 Jun 2020 15:00:00 PST, noindex',
  ]) {
    assert.ok(codes(capture({headers: {'content-type': 'text/html', 'X-Robots-Tag': value}})).includes('robots-policy-mismatch'), value)
  }
  assert.equal(auditResponse(capture({headers: {
    'content-type': 'text/html',
    'X-Robots-Tag': 'bingbot: max-snippet: 0, unavailable_after: 25 Jun 2020 15:00:00 PST, noindex',
  }})).passed, true, 'valued directives must also retain an existing non-Google crawler scope')
})

test('unavailable and non-HTML responses cannot pass on canonical markup alone', () => {
  assert.ok(codes(capture({status: 503})).includes('http-status'))
  assert.ok(codes(capture({headers: {'content-type': 'application/json'}})).includes('content-type'))
  assert.equal(auditCaptures([capture(), capture({status: 500})]).passed, false)
  assert.throws(() => auditCaptures([]), /empty/)
  assert.throws(() => auditResponse(capture({html: null})), /original response html/)
})
