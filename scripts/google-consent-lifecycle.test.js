const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const test = require('node:test')
const vm = require('node:vm')
const ts = require('typescript')

// Execute the shipped TSX and inline bootstrap without installing a browser or
// adding dependencies. The hook harness commits refs before running effects.
function loadComponent(filename, context, hooks = {}) {
  const source = fs.readFileSync(path.join(process.cwd(), 'app/components', filename), 'utf8')
  const compiled = ts.transpileModule(source, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      jsx: ts.JsxEmit.ReactJSX,
      esModuleInterop: true,
    },
  }).outputText
  const exports = {}
  vm.runInNewContext(compiled, {
    exports,
    require(name) {
      if (name === 'react') return hooks
      if (name === 'next/script') return () => null
      if (name === 'next/navigation') return { usePathname: () => context.pathname || '/blog/example' }
      return require(name)
    },
    process: { env: { NEXT_PUBLIC_ADSENSE_ID: 'ca-pub-123456' } },
    console,
    Event,
    ...context,
  })
  return exports
}

class DetailEvent extends Event {
  constructor(name, options) {
    super(name)
    this.detail = options.detail
  }
}

function createWindow() {
  const window = new EventTarget()
  const timers = new Map()
  let now = 0
  let nextId = 0
  window.setTimeout = (callback, delay) => {
    const id = ++nextId
    timers.set(id, { callback, at: now + delay })
    return id
  }
  window.clearTimeout = (id) => timers.delete(id)
  return {
    window,
    timers,
    advance(milliseconds) {
      const until = now + milliseconds
      for (;;) {
        const next = [...timers.entries()]
          .filter(([, timer]) => timer.at <= until)
          .sort((a, b) => a[1].at - b[1].at)[0]
        if (!next) break
        timers.delete(next[0])
        now = next[1].at
        next[1].callback()
      }
      now = until
    },
  }
}

function createDocument() {
  const children = []
  const appended = []
  class ScriptElement extends EventTarget {
    dataset = {}
    isConnected = false
    attributes = {}
    setAttribute(name, value) {
      this.attributes[name] = value
      if (name.startsWith('data-')) {
        this.dataset[name.slice(5).replace(/-([a-z])/g, (_, letter) => letter.toUpperCase())] = value
      }
    }
    remove() {
      this.isConnected = false
      const index = children.indexOf(this)
      if (index !== -1) children.splice(index, 1)
    }
  }
  return {
    appended,
    getElementById: (id) => children.find((script) => script.id === id) || null,
    querySelector(selector) {
      const client = selector.match(/data-ad-client="([^"]+)"/)?.[1]
      return children.find((script) => script.dataset.adClient === client) || null
    },
    createElement: () => new ScriptElement(),
    head: {
      appendChild(script) {
        script.isConnected = true
        children.push(script)
        appended.push(script)
      },
    },
  }
}

function fcValues(overrides = {}) {
  return {
    adStoragePurposeConsentStatus: 1,
    adUserDataPurposeConsentStatus: 1,
    adPersonalizationPurposeConsentStatus: 1,
    analyticsStoragePurposeConsentStatus: 1,
    ...overrides,
  }
}

function createFundingChoices(window, initialValues = fcValues()) {
  const callbacks = []
  let values = initialValues
  let ready = false
  let consentReady = false
  let shouldThrow = false
  window.googlefc = {
    callbackQueue: {
      push(entry) {
        callbacks.push(entry)
        if (ready) entry.CONSENT_MODE_DATA_READY?.()
        if (consentReady) entry.CONSENT_DATA_READY?.()
      },
    },
    getGoogleConsentModeValues() {
      if (shouldThrow) throw new Error('FC values temporarily unavailable')
      return values
    },
  }
  return {
    callbacks,
    setValues(nextValues) { values = nextValues },
    setError(value) { shouldThrow = value },
    makeReady() {
      ready = true
      for (const entry of [...callbacks]) entry.CONSENT_MODE_DATA_READY?.()
    },
    makeConsentReady() {
      consentReady = true
      for (const entry of [...callbacks]) entry.CONSENT_DATA_READY?.()
    },
  }
}

function runBootstrap(window) {
  const component = loadComponent('google-consent-mode.tsx', { window }).default
  const script = component().props.dangerouslySetInnerHTML.__html
  vm.runInNewContext(script, { window, CustomEvent: DetailEvent })
}

function createHookHarness(filename, exportName, context, initialProps = {}) {
  const hooks = []
  let cursor = 0
  let dirty = true
  let node = null
  let element = null
  let props = initialProps
  const api = {
    useState(initial) {
      const index = cursor++
      hooks[index] ||= { value: initial }
      return [hooks[index].value, (value) => {
        const next = typeof value === 'function' ? value(hooks[index].value) : value
        if (!Object.is(hooks[index].value, next)) {
          hooks[index].value = next
          dirty = true
        }
      }]
    },
    useRef(initial) {
      const index = cursor++
      hooks[index] ||= { ref: { current: initial } }
      return hooks[index].ref
    },
    useEffect(callback, deps) {
      const index = cursor++
      const previous = hooks[index]
      const changed = !previous || deps.some((value, i) => !Object.is(value, previous.deps[i]))
      hooks[index] = { ...previous, callback, deps, pending: changed }
    },
  }
  const component = loadComponent(filename, context, api)[exportName]

  function detach() {
    if (node) node.isConnected = false
    if (element?.ref) element.ref.current = null
  }

  const harness = {
    get node() { return node },
    flush() {
      for (let renders = 0; dirty; renders += 1) {
        assert.ok(renders < 10, 'component must settle')
        dirty = false
        cursor = 0
        const next = component(props)
        if (next?.type !== element?.type || next?.key !== element?.key) {
          detach()
          node = next ? { type: next.type, dataset: {}, isConnected: true } : null
        }
        element = next
        if (node) {
          node.attributes = Object.fromEntries(Object.entries(element.props)
            .filter(([key, value]) => key.startsWith('data-') && value !== undefined))
        }
        if (element?.ref) element.ref.current = node
        for (const hook of hooks) {
          if (!hook.pending) continue
          hook.pending = false
          hook.cleanup?.()
          hook.cleanup = hook.callback()
        }
      }
    },
    setProps(nextProps) {
      props = nextProps
      dirty = true
      this.flush()
    },
    replayEffects() {
      for (const hook of hooks) {
        if (!hook.callback) continue
        hook.cleanup?.()
        hook.cleanup = hook.callback()
      }
      this.flush()
    },
    unmount() {
      for (const hook of hooks) hook.cleanup?.()
      detach()
    },
  }
  harness.flush()
  return harness
}

function tcfData(overrides = {}) {
  return {
    gdprApplies: true,
    eventStatus: 'useractioncomplete',
    purpose: { consents: { 1: true, 3: true, 4: true, 7: true } },
    vendor: { consents: { 755: true } },
    ...overrides,
  }
}

test('real bootstrap keeps denied defaults and only applies completed TCF choices', () => {
  const { window } = createWindow()
  let callback
  window.__tcfapi = (command, version, listener) => {
    assert.equal(command, 'addEventListener')
    assert.equal(version, 2)
    callback = listener
  }
  const updates = []
  window.addEventListener('tolearn:google-consent-update', (event) => updates.push(event.detail))
  runBootstrap(window)

  assert.equal(window.dataLayer.length, 1)
  assert.equal(window.dataLayer[0][1], 'default')
  assert.equal(window.__tolearnGoogleAdsEligible, false)
  for (const value of Object.values(window.__tolearnGoogleConsent)) assert.equal(value, 'denied')
  callback(tcfData({ gdprApplies: false }), true)
  callback(tcfData({ gdprApplies: undefined }), true)
  callback(tcfData({ eventStatus: 'cmpuishown' }), true)
  for (const value of Object.values(window.__tolearnGoogleConsent)) assert.equal(value, 'denied')

  callback(tcfData({ eventStatus: 'tcloaded' }), true)
  assert.equal(window.__tolearnGoogleAdsEligible, true)
  for (const key of ['ad_storage', 'ad_user_data', 'ad_personalization']) {
    assert.equal(window.__tolearnGoogleConsent[key], 'granted')
  }
  assert.equal(window.__tolearnGoogleConsent.analytics_storage, 'denied')
  callback(tcfData({ purpose: { consents: { 1: true, 3: false, 4: false } } }), true)
  assert.equal(window.__tolearnGoogleConsent.ad_storage, 'granted')
  assert.equal(window.__tolearnGoogleConsent.ad_personalization, 'denied')
  callback(tcfData({ vendor: { consents: { 755: false } } }), true)
  assert.equal(window.__tolearnGoogleConsent.ad_storage, 'denied')
  callback(tcfData({ purpose: { consents: {} } }), true)
  assert.equal(window.__tolearnGoogleAdsEligible, false)
  for (const value of Object.values(window.__tolearnGoogleConsent)) assert.equal(value, 'denied')
  assert.equal(window.dataLayer.at(-1)[1], 'update')
})

test('TCF Purpose 7 must be explicitly granted before ad_user_data is granted', () => {
  const { window } = createWindow()
  let callback
  window.__tcfapi = (_command, _version, listener) => { callback = listener }
  runBootstrap(window)
  for (const purpose7 of [false, undefined, true]) {
    callback(tcfData({ purpose: { consents: { 1: true, 3: true, 4: true, 7: purpose7 } } }), true)
    assert.equal(window.__tolearnGoogleConsent.ad_storage, 'granted')
    assert.equal(window.__tolearnGoogleConsent.ad_personalization, 'granted')
    assert.equal(window.__tolearnGoogleConsent.ad_user_data, purpose7 === true ? 'granted' : 'denied')
  }
})

test('FC reads four independent official purposes through the data-ready callback queue', () => {
  const { window } = createWindow()
  const fc = createFundingChoices(window, fcValues({
    adStoragePurposeConsentStatus: 2,
    adPersonalizationPurposeConsentStatus: 4,
  }))
  runBootstrap(window)
  for (const value of Object.values(window.__tolearnGoogleConsent)) assert.equal(value, 'denied')
  assert.ok(fc.callbacks.some((entry) => entry.CONSENT_MODE_DATA_READY))
  fc.makeReady()
  assert.deepEqual({ ...window.__tolearnGoogleConsent }, {
    analytics_storage: 'granted', ad_storage: 'denied',
    ad_user_data: 'granted', ad_personalization: 'denied',
  })
  assert.equal(window.__tolearnFundingChoicesConsentMode.adPersonalizationPurposeConsentStatus, 4)
})

test('FC inapplicability only unblocks ad tags; unknown, denied, unconfigured and API errors stay blocked', () => {
  const { window } = createWindow()
  window.__tcfapi = (command, _version, listener) => {
    if (command === 'ping') listener({ gdprApplies: false })
  }
  const fc = createFundingChoices(window)
  runBootstrap(window)
  fc.makeReady()
  for (const value of Object.values(window.__tolearnGoogleConsent)) assert.equal(value, 'granted')
  for (const status of [0, 2, 3, 4, undefined, 99, '3']) {
    fc.setValues(Object.fromEntries(Object.keys(fcValues()).map((key) => [key, status])))
    window.dispatchEvent(new Event('tolearn:google-cmp-ready'))
    for (const value of Object.values(window.__tolearnGoogleConsent)) assert.equal(value, 'denied')
    assert.equal(window.__tolearnGoogleAdsEligible, false, 'FC 3 alone cannot establish GDPR applicability')
  }
  fc.setError(true)
  window.dispatchEvent(new Event('tolearn:google-cmp-ready'))
  for (const value of Object.values(window.__tolearnGoogleConsent)) assert.equal(value, 'denied')
  assert.equal(window.__tolearnFundingChoicesConsentMode, null)
  assert.equal(window.__tolearnGoogleAdsEligible, false)
  fc.setError(false)
  fc.setValues(fcValues())
  window.dispatchEvent(new Event('tolearn:google-cmp-ready'))
  assert.equal(window.__tolearnGoogleConsent.ad_storage, 'granted')
  assert.equal(window.__tolearnGoogleAdsEligible, false, 'FC grants still wait for complete framework data')
  fc.makeConsentReady()
  assert.equal(window.__tolearnGoogleAdsEligible, true)
})

test('live FC 3/3/3/4 response loads AdSense and requests an ad without granting storage or Analytics', () => {
  const clock = createWindow()
  const { window } = clock
  const document = createDocument()
  let callback
  window.__tcfapi = (command, _version, listener) => {
    if (command === 'addEventListener') callback = listener
    if (command === 'ping') listener({ gdprApplies: false })
  }
  const fc = createFundingChoices(window, fcValues({
    adStoragePurposeConsentStatus: 3,
    adUserDataPurposeConsentStatus: 3,
    adPersonalizationPurposeConsentStatus: 3,
    analyticsStoragePurposeConsentStatus: 4,
  }))
  runBootstrap(window)
  const loader = createHookHarness('google-adsense.tsx', 'default', { window, document })
  const ad = createHookHarness('AdUnit.tsx', 'AdUnit', { window }, { slot: '123' })
  // Unknown region and non-GDPR TCF alone cannot unblock tags before FC is ready.
  callback(tcfData({ gdprApplies: undefined }), true)
  callback({ gdprApplies: false, cmpStatus: 'loaded' }, true)
  clock.advance(10000)
  assert.equal(window.__tolearnGoogleAdsEligible, false)
  assert.equal(document.appended.length, 0)
  assert.equal(ad.node.type, 'div')

  fc.makeReady()
  assert.equal(window.__tolearnGoogleAdsEligible, false)
  fc.makeConsentReady()
  ad.flush()
  assert.equal(window.__tolearnGoogleAdsEligible, true)
  assert.equal(ad.node.type, 'ins')
  clock.advance(8000)
  assert.equal(document.appended.length, 1)
  const pushes = []
  window.adsbygoogle = { push: (value) => pushes.push(value) }
  document.appended[0].dispatchEvent(new Event('load'))
  assert.equal(pushes.length, 1)
  for (const value of Object.values(window.__tolearnGoogleConsent)) assert.equal(value, 'denied')
  for (const command of window.dataLayer) {
    for (const signal of ['analytics_storage', 'ad_storage', 'ad_user_data', 'ad_personalization']) {
      assert.equal(command[2][signal], 'denied')
    }
  }
  ad.unmount()
  loader.unmount()
})

test('GDPR refusal overrides stale FC inapplicability across readiness, withdrawal and regrant', () => {
  const clock = createWindow()
  const { window } = clock
  const document = createDocument()
  let callback
  window.__tcfapi = (_command, _version, listener) => { callback = listener }
  const fc = createFundingChoices(window, fcValues({
    adStoragePurposeConsentStatus: 3,
    adUserDataPurposeConsentStatus: 3,
    adPersonalizationPurposeConsentStatus: 3,
    analyticsStoragePurposeConsentStatus: 4,
  }))
  runBootstrap(window)
  callback(tcfData({ purpose: { consents: {} } }), true)
  fc.makeReady()
  const loader = createHookHarness('google-adsense.tsx', 'default', { window, document })
  const ad = createHookHarness('AdUnit.tsx', 'AdUnit', { window }, { slot: '123' })
  clock.advance(10000)
  assert.equal(window.__tolearnGoogleAdsEligible, false)
  assert.equal(document.appended.length, 0)
  assert.equal(ad.node.type, 'div')

  callback(tcfData(), true)
  ad.flush()
  assert.equal(window.__tolearnGoogleAdsEligible, true)
  clock.advance(8000)
  const pushes = []
  window.adsbygoogle = { push: (value) => pushes.push(value) }
  document.appended[0].dispatchEvent(new Event('load'))
  assert.equal(pushes.length, 1)
  const firstIns = ad.node

  callback(tcfData({ purpose: { consents: {} } }), true)
  assert.equal(window.__tolearnGoogleAdsEligible, false)
  window.dispatchEvent(new Event('tolearn:adsense-ready'))
  assert.equal(pushes.length, 1, 'withdrawal blocks requests before React removes the unit')
  ad.flush()
  assert.equal(firstIns.isConnected, false)
  assert.equal(ad.node.type, 'div')
  callback(tcfData(), true)
  ad.flush()
  assert.equal(window.__tolearnGoogleAdsEligible, true)
  assert.equal(pushes.length, 2)
  for (const value of Object.values(window.__tolearnGoogleConsent)) assert.equal(value, 'denied')
  ad.unmount()
  loader.unmount()
})

test('GDPR UI awaiting a decision blocks stale FC status 3 in either callback order', () => {
  for (const fcFirst of [false, true]) {
    const clock = createWindow()
    const { window } = clock
    const document = createDocument()
    let callback
    window.__tcfapi = (_command, _version, listener) => { callback = listener }
    const fc = createFundingChoices(window, fcValues({
      adStoragePurposeConsentStatus: 3,
      adUserDataPurposeConsentStatus: 3,
      adPersonalizationPurposeConsentStatus: 3,
      analyticsStoragePurposeConsentStatus: 4,
    }))
    runBootstrap(window)
    const loader = createHookHarness('google-adsense.tsx', 'default', { window, document })
    const ad = createHookHarness('AdUnit.tsx', 'AdUnit', { window }, { slot: '123' })
    if (fcFirst) {
      fc.makeReady()
      assert.equal(window.__tolearnGoogleAdsEligible, false, 'FC cannot authorize an unknown region')
    }
    callback(tcfData({
      eventStatus: 'cmpuishown', cmpStatus: 'loaded', purpose: undefined, vendor: undefined,
    }), true)
    if (!fcFirst) fc.makeReady()
    window.dispatchEvent(new Event('tolearn:google-cmp-ready'))
    ad.flush()
    clock.advance(10000)
    assert.equal(window.__tolearnGoogleAdsEligible, false)
    assert.equal(document.appended.length, 0, 'UI discovery must cancel a previously scheduled load')
    assert.equal(ad.node.type, 'div')
    for (const value of Object.values(window.__tolearnGoogleConsent)) assert.equal(value, 'denied')
    loader.unmount()
    ad.unmount()
  }
})

test('early non-GDPR and FC purpose readiness cannot load ads before full framework readiness', () => {
  for (const status of [1, 3]) {
    const clock = createWindow()
    const { window } = clock
    const document = createDocument()
    let callback
    let gdprApplies = false
    window.__tcfapi = (command, _version, listener) => {
      if (command === 'addEventListener') callback = listener
      if (command === 'ping') listener({ gdprApplies })
    }
    const fc = createFundingChoices(window, fcValues({
      adStoragePurposeConsentStatus: status,
      adUserDataPurposeConsentStatus: status,
      adPersonalizationPurposeConsentStatus: status,
      analyticsStoragePurposeConsentStatus: 4,
    }))
    runBootstrap(window)
    const loader = createHookHarness('google-adsense.tsx', 'default', { window, document })
    fc.makeReady()
    callback({ gdprApplies: false, cmpStatus: 'loaded' }, true)
    clock.advance(10000)
    assert.equal(window.__tolearnGoogleAdsEligible, false)
    assert.equal(document.appended.length, 0, 'an early geographic false is not completed framework data')

    gdprApplies = true
    callback(tcfData({ eventStatus: 'cmpuishown', purpose: undefined, vendor: undefined }), true)
    fc.makeConsentReady()
    clock.advance(10000)
    assert.equal(window.__tolearnGoogleAdsEligible, false)
    assert.equal(document.appended.length, 0)
    loader.unmount()
  }
})

test('full framework readiness rereads TCF and ignores a stale ping after a newer GDPR UI callback', () => {
  const clock = createWindow()
  const { window } = clock
  const document = createDocument()
  let callback
  let ping
  window.__tcfapi = (command, _version, listener) => {
    if (command === 'addEventListener') callback = listener
    if (command === 'ping') ping = listener
  }
  const fc = createFundingChoices(window, fcValues({ adStoragePurposeConsentStatus: 3 }))
  runBootstrap(window)
  const loader = createHookHarness('google-adsense.tsx', 'default', { window, document })
  callback({ gdprApplies: false }, true)
  fc.makeReady()
  fc.makeConsentReady()
  assert.equal(typeof ping, 'function')
  assert.equal(window.__tolearnGoogleAdsEligible, false, 'old TCF false cannot be reused while ping is pending')
  callback(tcfData({ eventStatus: 'cmpuishown', purpose: undefined, vendor: undefined }), true)
  ping({ gdprApplies: false })
  clock.advance(10000)
  assert.equal(window.__tolearnGoogleAdsEligible, false)
  assert.equal(document.appended.length, 0)
  loader.unmount()
})

test('FC 3 waits for a non-GDPR callback even without eventStatus and revokes on an unknown region', () => {
  const clock = createWindow()
  const { window } = clock
  const document = createDocument()
  let callback
  window.__tcfapi = (command, _version, listener) => {
    if (command === 'addEventListener') callback = listener
    if (command === 'ping') listener({ gdprApplies: false })
  }
  const fc = createFundingChoices(window, fcValues({
    adStoragePurposeConsentStatus: 3,
    adUserDataPurposeConsentStatus: 3,
    adPersonalizationPurposeConsentStatus: 3,
    analyticsStoragePurposeConsentStatus: 4,
  }))
  runBootstrap(window)
  const loader = createHookHarness('google-adsense.tsx', 'default', { window, document })
  fc.makeReady()
  clock.advance(10000)
  assert.equal(window.__tolearnGoogleAdsEligible, false)
  assert.equal(document.appended.length, 0)
  callback({ gdprApplies: false, cmpStatus: 'loaded' }, true)
  assert.equal(window.__tolearnGoogleAdsEligible, false)
  fc.makeConsentReady()
  assert.equal(window.__tolearnGoogleAdsEligible, true)
  callback({ gdprApplies: undefined }, true)
  window.dispatchEvent(new Event('tolearn:google-cmp-ready'))
  clock.advance(10000)
  assert.equal(window.__tolearnGoogleAdsEligible, false)
  assert.equal(document.appended.length, 0)
  callback({ gdprApplies: false, cmpStatus: 'loaded' }, true)
  clock.advance(8000)
  assert.equal(window.__tolearnGoogleAdsEligible, true)
  assert.equal(document.appended.length, 1)
  for (const value of Object.values(window.__tolearnGoogleConsent)) assert.equal(value, 'denied')
  loader.unmount()
})

test('reopening GDPR settings cannot replay prior grants or FC 3 before a completed decision', () => {
  const { window } = createWindow()
  let callback
  window.__tcfapi = (_command, _version, listener) => { callback = listener }
  const fc = createFundingChoices(window, fcValues({
    adStoragePurposeConsentStatus: 3,
    adUserDataPurposeConsentStatus: 3,
    adPersonalizationPurposeConsentStatus: 3,
    analyticsStoragePurposeConsentStatus: 4,
  }))
  runBootstrap(window)
  fc.makeReady()
  callback(tcfData(), true)
  const pushes = []
  window.adsbygoogle = { push: (value) => pushes.push(value) }
  const ad = createHookHarness('AdUnit.tsx', 'AdUnit', { window }, { slot: '123' })
  const firstIns = ad.node
  assert.equal(pushes.length, 1)
  // A settings dialog may include the old purpose grants. They are not a new decision.
  callback(tcfData({ eventStatus: 'cmpuishown' }), true)
  window.dispatchEvent(new Event('tolearn:adsense-ready'))
  window.dispatchEvent(new Event('tolearn:google-cmp-ready'))
  ad.flush()
  assert.equal(window.__tolearnGoogleAdsEligible, false)
  assert.equal(pushes.length, 1)
  assert.equal(firstIns.isConnected, false)
  assert.equal(ad.node.type, 'div')
  callback(tcfData({ purpose: { consents: {} } }), true)
  ad.flush()
  assert.equal(window.__tolearnGoogleAdsEligible, false)
  assert.equal(pushes.length, 1)
  callback(tcfData(), true)
  ad.flush()
  assert.equal(window.__tolearnGoogleAdsEligible, true)
  assert.equal(pushes.length, 2)
  assert.equal(window.__tolearnGoogleConsent.analytics_storage, 'denied')
  ad.unmount()
})

test('a replacement TCF API cannot unblock ads from stale FC inapplicability before its new decision', () => {
  const { window } = createWindow()
  let firstCallback
  window.__tcfapi = (command, _version, listener) => {
    if (command === 'addEventListener') firstCallback = listener
    if (command === 'ping') listener({ gdprApplies: false })
  }
  const fc = createFundingChoices(window, fcValues({ adStoragePurposeConsentStatus: 3 }))
  runBootstrap(window)
  firstCallback(tcfData({ gdprApplies: false, listenerId: 11 }), true)
  fc.makeReady()
  fc.makeConsentReady()
  assert.equal(window.__tolearnGoogleAdsEligible, true)

  let replacementCallback
  window.__tcfapi = (command, _version, listener) => {
    if (command === 'addEventListener') replacementCallback = listener
  }
  window.dispatchEvent(new Event('tolearn:google-cmp-ready'))
  assert.equal(window.__tolearnGoogleAdsEligible, false)
  replacementCallback(tcfData({ purpose: { consents: {} }, listenerId: 22 }), true)
  assert.equal(window.__tolearnGoogleAdsEligible, false)
  replacementCallback(tcfData({ listenerId: 22 }), true)
  assert.equal(window.__tolearnGoogleAdsEligible, true)
  firstCallback(tcfData({ gdprApplies: false, listenerId: 11 }), true)
  assert.equal(window.__tolearnGoogleConsent.ad_storage, 'denied')
  assert.equal(window.__tolearnGoogleAdsEligible, true)
})

test('valid TCF changes refresh FC values, while a fresh advertising denial wins over stale FC grants', () => {
  const { window } = createWindow()
  let callback
  window.__tcfapi = (_command, _version, listener) => { callback = listener }
  const fc = createFundingChoices(window)
  runBootstrap(window)
  fc.makeReady()
  fc.setValues(fcValues({ analyticsStoragePurposeConsentStatus: 2 }))
  callback(tcfData(), true)
  assert.equal(window.__tolearnGoogleConsent.analytics_storage, 'denied')
  assert.equal(window.__tolearnGoogleConsent.ad_storage, 'granted')
  callback(tcfData({ purpose: { consents: { 1: true, 3: true, 4: true, 7: false } } }), true)
  assert.equal(window.__tolearnGoogleConsent.ad_user_data, 'denied')
  callback(tcfData({ purpose: { consents: {} } }), true)
  assert.equal(window.__tolearnGoogleConsent.ad_storage, 'denied')
  assert.equal(window.__tolearnGoogleConsent.ad_personalization, 'denied')
})

test('non-GDPR TCF data cannot turn unconfigured official FC purposes into grants', () => {
  const { window } = createWindow()
  let callback
  window.__tcfapi = (_command, _version, listener) => { callback = listener }
  const fc = createFundingChoices(window, Object.fromEntries(Object.keys(fcValues()).map((key) => [key, 4])))
  runBootstrap(window)
  fc.makeReady()
  callback(tcfData({ gdprApplies: false }), true)
  for (const value of Object.values(window.__tolearnGoogleConsent)) assert.equal(value, 'denied')
})

test('explicit GDPR TCF ad consent survives FC-unconfigured readiness, withdrawal and regrant', () => {
  const { window } = createWindow()
  const fc = createFundingChoices(window, Object.fromEntries(Object.keys(fcValues()).map((key) => [key, 4])))
  let callback
  window.__tcfapi = (command, _version, listener) => {
    if (command === 'addEventListener') callback = listener
  }
  runBootstrap(window)
  const pushes = []
  window.adsbygoogle = { push: (value) => pushes.push(value) }
  const ad = createHookHarness('AdUnit.tsx', 'AdUnit', { window }, { slot: '123' })
  callback(tcfData({ listenerId: 11 }), true)
  ad.flush()
  const firstIns = ad.node
  assert.equal(firstIns.type, 'ins')
  assert.equal(pushes.length, 1)
  fc.makeReady()
  ad.flush()
  assert.equal(ad.node, firstIns, 'FC purpose 4 must not erase an explicit valid TCF ad grant')
  assert.equal(window.__tolearnGoogleConsent.ad_user_data, 'granted')
  assert.equal(window.__tolearnGoogleConsent.analytics_storage, 'denied')
  assert.equal(pushes.length, 1)
  callback(tcfData({ listenerId: 11, purpose: { consents: {} } }), true)
  ad.flush()
  assert.equal(firstIns.isConnected, false)
  assert.equal(ad.node.type, 'div')
  assert.equal(pushes.length, 1)
  callback(tcfData({ listenerId: 11 }), true)
  ad.flush()
  assert.equal(ad.node.type, 'ins')
  assert.notEqual(ad.node, firstIns)
  assert.equal(pushes.length, 2)
  assert.equal(window.__tolearnGoogleConsent.analytics_storage, 'denied')
  ad.unmount()
})

test('TCF fallback only fills FC-unconfigured ad purposes; FC denial, unknown, inapplicability and errors win', () => {
  const { window } = createWindow()
  const fc = createFundingChoices(window)
  let callback
  window.__tcfapi = (_command, _version, listener) => { callback = listener }
  runBootstrap(window)
  fc.makeReady()
  for (const status of [0, 2, 3, undefined]) {
    fc.setValues(Object.fromEntries(Object.keys(fcValues()).map((key) => [key, status])))
    callback(tcfData(), true)
    for (const value of Object.values(window.__tolearnGoogleConsent)) assert.equal(value, 'denied')
  }
  fc.setError(true)
  callback(tcfData(), true)
  for (const value of Object.values(window.__tolearnGoogleConsent)) assert.equal(value, 'denied')
  fc.setError(false)
  fc.setValues(Object.fromEntries(Object.keys(fcValues()).map((key) => [key, 4])))
  callback(tcfData({ purpose: { consents: { 1: true, 3: true, 4: true, 7: false } } }), true)
  assert.equal(window.__tolearnGoogleConsent.ad_storage, 'granted')
  assert.equal(window.__tolearnGoogleConsent.ad_user_data, 'denied')
  assert.equal(window.__tolearnGoogleConsent.analytics_storage, 'denied')
  callback(tcfData({ gdprApplies: undefined }), true)
  for (const value of Object.values(window.__tolearnGoogleConsent)) assert.equal(value, 'denied')
})

test('CMP API replacement reconnects once, removes the old listener and ignores superseded updates', () => {
  const clock = createWindow()
  const { window } = clock
  const callbacks = []
  const removals = []
  const firstApi = (command, _version, callback, id) => {
    if (command === 'addEventListener') callbacks.push(callback)
    else removals.push(id)
  }
  window.__tcfapi = firstApi
  runBootstrap(window)
  window.dispatchEvent(new Event('tolearn:google-cmp-ready'))
  assert.equal(callbacks.length, 1, 'working stub must have one queued subscription')
  callbacks[0](tcfData({ listenerId: 11 }), true)
  let replacementCallback
  let replacementSubscriptions = 0
  window.__tcfapi = (command, _version, callback) => {
    if (command !== 'addEventListener') return
    replacementSubscriptions += 1
    replacementCallback = callback
  }
  window.dispatchEvent(new Event('tolearn:google-cmp-ready'))
  window.dispatchEvent(new Event('tolearn:google-cmp-ready'))
  assert.equal(replacementSubscriptions, 1)
  assert.ok(removals.includes(11))
  replacementCallback(tcfData({ listenerId: 22, purpose: { consents: {} } }), true)
  callbacks[0](tcfData({ listenerId: 11 }), true)
  assert.equal(window.__tolearnGoogleConsent.ad_storage, 'denied')
  replacementCallback(tcfData({ listenerId: 22 }), true)
  callbacks[0](tcfData({ listenerId: 11, purpose: { consents: {} } }), true)
  assert.equal(window.__tolearnGoogleConsent.ad_storage, 'granted')
  clock.advance(10000)
  assert.equal(replacementSubscriptions, 1)
})

test('superseded FC callbacks cannot publish old grants after the FC API is replaced', () => {
  const { window } = createWindow()
  const first = createFundingChoices(window)
  runBootstrap(window)
  first.makeReady()
  assert.equal(window.__tolearnGoogleConsent.ad_storage, 'granted')
  const second = createFundingChoices(window, Object.fromEntries(Object.keys(fcValues()).map((key) => [key, 2])))
  window.dispatchEvent(new Event('tolearn:google-cmp-ready'))
  assert.equal(window.__tolearnGoogleConsent.ad_storage, 'denied')
  second.makeReady()
  first.makeReady()
  assert.equal(window.__tolearnGoogleConsent.ad_storage, 'denied')
})

test('synchronous FC readiness cannot replay old grants while a replacement TCF API awaits its decision', () => {
  for (const replaceObject of [false, true]) {
    const { window } = createWindow()
    const unconfigured = Object.fromEntries(Object.keys(fcValues()).map((key) => [key, 4]))
    const fc = createFundingChoices(window, unconfigured)
    let firstCallback
    window.__tcfapi = (command, _version, listener) => {
      if (command === 'addEventListener') firstCallback = listener
    }
    runBootstrap(window)
    firstCallback(tcfData({ listenerId: 11 }), true)
    fc.makeReady()
    assert.equal(window.__tolearnGoogleConsent.ad_storage, 'granted')

    let replacementCallback
    let subscriptions = 0
    window.__tcfapi = (command, _version, listener) => {
      if (command !== 'addEventListener') return
      subscriptions += 1
      replacementCallback = listener
    }
    const currentFc = replaceObject ? {
      getGoogleConsentModeValues: () => unconfigured,
    } : window.googlefc
    currentFc.callbackQueue = {
      push(entry) {
        entry.CONSENT_MODE_DATA_READY?.()
        entry.CONSENT_API_READY?.()
      },
    }
    window.googlefc = currentFc
    const firstReplacementUpdate = window.dataLayer.length
    window.dispatchEvent(new Event('tolearn:google-cmp-ready'))

    assert.equal(subscriptions, 1, 'synchronous API-ready reentry must subscribe once')
    const replacementUpdates = window.dataLayer.slice(firstReplacementUpdate)
      .filter((command) => command[0] === 'consent' && command[1] === 'update')
    assert.ok(replacementUpdates.length > 0)
    for (const command of replacementUpdates) {
      for (const value of Object.values(command[2])) assert.equal(value, 'denied')
    }
    fc.makeReady()
    for (const value of Object.values(window.__tolearnGoogleConsent)) assert.equal(value, 'denied')

    replacementCallback(tcfData({ listenerId: 22 }), true)
    assert.equal(window.__tolearnGoogleConsent.ad_storage, 'granted')
    assert.equal(window.__tolearnGoogleConsent.ad_user_data, 'granted')
    assert.equal(window.__tolearnGoogleConsent.ad_personalization, 'granted')
    assert.equal(window.__tolearnGoogleConsent.analytics_storage, 'denied')
  }
})

test('Funding Choices loaded after ten seconds connects immediately and subscribes once', () => {
  const clock = createWindow()
  const { window } = clock
  const document = createDocument()
  runBootstrap(window)
  const privacy = createHookHarness('google-privacy-message.tsx', 'default', { window, document })
  clock.advance(12000)
  let subscriptions = 0
  let callback
  window.__tcfapi = (_command, _version, listener) => {
    subscriptions += 1
    callback = listener
  }
  document.getElementById('google-funding-choices').dispatchEvent(new Event('load'))
  assert.equal(subscriptions, 1)
  assert.equal(clock.timers.size, 0)
  window.dispatchEvent(new Event('tolearn:google-cmp-ready'))
  privacy.replayEffects()
  clock.advance(10000)
  assert.equal(subscriptions, 1)
  callback(tcfData(), true)
  assert.equal(window.__tolearnGoogleConsent.ad_storage, 'granted')
  privacy.unmount()
})

test('late CMP still connects if it appears after script load, and retries a failed subscription', () => {
  const clock = createWindow()
  runBootstrap(clock.window)
  clock.advance(20000)
  let subscriptions = 0
  clock.window.__tcfapi = (_command, _version, listener) => {
    subscriptions += 1
    listener(subscriptions === 1 ? null : tcfData(), subscriptions !== 1)
  }
  clock.advance(5000)
  assert.equal(subscriptions, 1)
  assert.equal(clock.window.__tolearnGoogleConsent.ad_storage, 'denied')
  clock.advance(5000)
  assert.equal(subscriptions, 2)
  assert.equal(clock.window.__tolearnGoogleConsent.ad_storage, 'granted')
  assert.equal(clock.timers.size, 0)
})

test('Funding Choices script retries twice, removes dead nodes and stops after the third failure', () => {
  const clock = createWindow()
  const document = createDocument()
  const privacy = createHookHarness('google-privacy-message.tsx', 'default', { window: clock.window, document })
  const first = document.getElementById('google-funding-choices')
  assert.equal(document.appended.length, 1)
  first.dispatchEvent(new Event('error'))
  assert.equal(first.isConnected, false)
  clock.advance(1000)
  assert.equal(document.appended.length, 2)
  document.getElementById('google-funding-choices').dispatchEvent(new Event('error'))
  clock.advance(2000)
  assert.equal(document.appended.length, 3)
  document.getElementById('google-funding-choices').dispatchEvent(new Event('error'))
  clock.advance(30000)
  assert.equal(document.appended.length, 3)
  assert.equal(clock.timers.size, 0)
  assert.equal(document.getElementById('google-funding-choices'), null)
  privacy.unmount()
})

test('Funding Choices successful retry notifies readiness and cleanup cancels a pending retry', () => {
  const clock = createWindow()
  const document = createDocument()
  let ready = 0
  clock.window.addEventListener('tolearn:google-cmp-ready', () => { ready += 1 })
  const privacy = createHookHarness('google-privacy-message.tsx', 'default', { window: clock.window, document })
  document.getElementById('google-funding-choices').dispatchEvent(new Event('error'))
  clock.advance(1000)
  const second = document.getElementById('google-funding-choices')
  second.dispatchEvent(new Event('load'))
  assert.equal(second.dataset.loaded, 'true')
  assert.equal(ready, 1)
  privacy.unmount()

  const otherClock = createWindow()
  const otherDocument = createDocument()
  const pending = createHookHarness('google-privacy-message.tsx', 'default', {
    window: otherClock.window, document: otherDocument,
  })
  otherDocument.getElementById('google-funding-choices').dispatchEvent(new Event('error'))
  pending.unmount()
  otherClock.advance(10000)
  assert.equal(otherDocument.appended.length, 1)
  assert.equal(otherClock.timers.size, 0)
})

test('AdSense loader never starts denied and rechecks consent at the scheduled callback', () => {
  const clock = createWindow()
  const { window } = clock
  const document = createDocument()
  window.__tolearnGoogleConsent = { ad_storage: 'denied' }
  window.__tolearnGoogleAdsEligible = false
  const loader = createHookHarness('google-adsense.tsx', 'default', { window, document })
  clock.advance(10000)
  assert.equal(document.appended.length, 0)
  window.__tolearnGoogleConsent = { ad_storage: 'granted' }
  window.__tolearnGoogleAdsEligible = true
  window.dispatchEvent(new Event('tolearn:google-consent-update'))
  window.__tolearnGoogleConsent = { ad_storage: 'denied' }
  window.__tolearnGoogleAdsEligible = false
  clock.advance(8000)
  assert.equal(document.appended.length, 0, 'scheduled callback must recheck a revoked grant')
  window.__tolearnGoogleConsent = { ad_storage: 'granted' }
  window.__tolearnGoogleAdsEligible = true
  window.dispatchEvent(new Event('tolearn:google-consent-update'))
  clock.advance(8000)
  assert.equal(document.appended.length, 1, 'expired schedule flags must allow a fresh authorized load')
  loader.unmount()
})

test('AdSense loader cancels retry on withdrawal, can regrant and stops after three failures', () => {
  const clock = createWindow()
  const { window } = clock
  const document = createDocument()
  window.__tolearnGoogleConsent = { ad_storage: 'granted' }
  window.__tolearnGoogleAdsEligible = true
  const loader = createHookHarness('google-adsense.tsx', 'default', { window, document })
  clock.advance(8000)
  const first = document.appended[0]
  first.dispatchEvent(new Event('error'))
  assert.equal(first.isConnected, false)
  window.__tolearnGoogleConsent = { ad_storage: 'denied' }
  window.__tolearnGoogleAdsEligible = false
  window.dispatchEvent(new Event('tolearn:google-consent-update'))
  clock.advance(10000)
  assert.equal(document.appended.length, 1)
  window.__tolearnGoogleConsent = { ad_storage: 'granted' }
  window.__tolearnGoogleAdsEligible = true
  window.dispatchEvent(new Event('tolearn:google-consent-update'))
  clock.advance(8000)
  assert.equal(document.appended.length, 2)
  document.appended[1].dispatchEvent(new Event('error'))
  clock.advance(2000)
  assert.equal(document.appended.length, 3)
  document.appended[2].dispatchEvent(new Event('error'))
  window.dispatchEvent(new Event('tolearn:google-consent-update'))
  clock.advance(30000)
  assert.equal(document.appended.length, 3)
  assert.equal(clock.timers.size, 0)
  assert.equal(document.querySelector('script[data-ad-client="ca-pub-123456"]'), null)
  loader.unmount()
})

test('AdSense SDK retry readiness initializes the real unit once and cleanup cannot retry', () => {
  const clock = createWindow()
  const { window } = clock
  const document = createDocument()
  window.__tolearnGoogleConsent = { ad_storage: 'granted' }
  window.__tolearnGoogleAdsEligible = true
  const loader = createHookHarness('google-adsense.tsx', 'default', { window, document })
  const ad = createHookHarness('AdUnit.tsx', 'AdUnit', { window }, { slot: '123' })
  clock.advance(8000)
  document.appended[0].dispatchEvent(new Event('error'))
  clock.advance(1000)
  const pushes = []
  window.adsbygoogle = { push: (value) => pushes.push(value) }
  document.appended[1].dispatchEvent(new Event('load'))
  assert.equal(document.appended[1].dataset.loaded, 'true')
  assert.equal(pushes.length, 1)
  window.dispatchEvent(new Event('tolearn:google-consent-update'))
  assert.equal(pushes.length, 1)
  loader.unmount()
  ad.unmount()

  const otherClock = createWindow()
  const otherDocument = createDocument()
  otherClock.window.__tolearnGoogleConsent = { ad_storage: 'granted' }
  otherClock.window.__tolearnGoogleAdsEligible = true
  const pending = createHookHarness('google-adsense.tsx', 'default', {
    window: otherClock.window, document: otherDocument,
  })
  otherClock.advance(8000)
  pending.unmount()
  otherDocument.appended[0].dispatchEvent(new Event('error'))
  otherClock.advance(10000)
  assert.equal(otherDocument.appended[0].isConnected, false)
  assert.equal(otherDocument.appended.length, 1)
  assert.equal(otherClock.timers.size, 0)
})

test('AdSense initial loading remains restricted to English articles', () => {
  const clock = createWindow()
  const document = createDocument()
  clock.window.__tolearnGoogleConsent = { ad_storage: 'granted' }
  clock.window.__tolearnGoogleAdsEligible = true
  const loader = createHookHarness('google-adsense.tsx', 'default', {
    window: clock.window, document, pathname: '/zh/blog/example',
  })
  clock.advance(10000)
  assert.equal(document.appended.length, 0)
  loader.unmount()
})

test('AdUnit requests each mounted unit once across grant, withdrawal, regrant and slot changes', () => {
  const { window } = createWindow()
  let callback
  window.__tcfapi = (_command, _version, listener) => { callback = listener }
  runBootstrap(window)
  const pushes = []
  window.adsbygoogle = { push: (value) => pushes.push(value) }
  const ad = createHookHarness('AdUnit.tsx', 'AdUnit', { window }, { slot: '123' })
  assert.equal(ad.node.type, 'div')
  window.dispatchEvent(new Event('tolearn:adsense-ready'))
  assert.equal(pushes.length, 0)

  callback(tcfData(), true)
  ad.flush()
  const firstIns = ad.node
  assert.equal(firstIns.type, 'ins')
  assert.equal(pushes.length, 1)
  callback(tcfData(), true)
  ad.flush()
  window.dispatchEvent(new Event('tolearn:adsense-ready'))
  ad.replayEffects()
  assert.equal(pushes.length, 1)

  callback(tcfData({ purpose: { consents: {} } }), true)
  ad.flush()
  assert.equal(ad.node.type, 'div')
  assert.equal(firstIns.isConnected, false)
  window.dispatchEvent(new Event('tolearn:adsense-ready'))
  assert.equal(pushes.length, 1)
  callback(tcfData(), true)
  ad.flush()
  assert.equal(ad.node.type, 'ins')
  assert.notEqual(ad.node, firstIns)
  assert.equal(pushes.length, 2)

  ad.setProps({ slot: '456' })
  assert.equal(pushes.length, 3)
  ad.unmount()
  window.dispatchEvent(new Event('tolearn:adsense-ready'))
  assert.equal(pushes.length, 3)
})

test('AdUnit waits for AdSense readiness and ignores a ready event after withdrawal', () => {
  const { window } = createWindow()
  window.__tolearnGoogleConsent = { ad_storage: 'granted' }
  window.__tolearnGoogleAdsEligible = true
  const ad = createHookHarness('AdUnit.tsx', 'AdUnit', { window }, { slot: '123' })
  const pushes = []
  window.__tolearnGoogleConsent = { ad_storage: 'denied' }
  window.__tolearnGoogleAdsEligible = false
  window.adsbygoogle = { push: (value) => pushes.push(value) }
  // The global consent gate covers the interval before React commits withdrawal.
  window.dispatchEvent(new Event('tolearn:adsense-ready'))
  assert.equal(pushes.length, 0)
  window.dispatchEvent(new Event('tolearn:google-consent-update'))
  ad.flush()
  window.__tolearnGoogleConsent = { ad_storage: 'granted' }
  window.__tolearnGoogleAdsEligible = true
  window.dispatchEvent(new Event('tolearn:google-consent-update'))
  ad.flush()
  assert.equal(pushes.length, 1)
  window.dispatchEvent(new Event('tolearn:adsense-ready'))
  assert.equal(pushes.length, 1)
  ad.unmount()
})

test('official in-article format/layout are rendered and config changes reinitialize once', () => {
  const { window } = createWindow()
  window.__tolearnGoogleConsent = { ad_storage: 'granted' }
  window.__tolearnGoogleAdsEligible = true
  const pushes = []
  window.adsbygoogle = { push: (value) => pushes.push(value) }
  const { InArticleAd, AdUnit } = loadComponent('AdUnit.tsx', { window })
  const article = InArticleAd({ slot: '123' })
  const placement = article.props.children.find((child) => child.type === AdUnit)
  assert.ok(placement, 'InArticleAd must render its AdUnit')
  const ad = createHookHarness('AdUnit.tsx', 'AdUnit', { window }, placement.props)
  assert.equal(ad.node.attributes['data-ad-format'], 'fluid')
  assert.equal(ad.node.attributes['data-ad-layout'], 'in-article')
  assert.equal(pushes.length, 1)
  window.dispatchEvent(new Event('tolearn:adsense-ready'))
  assert.equal(pushes.length, 1)

  const firstNode = ad.node
  ad.setProps({ ...placement.props, layout: 'image-top' })
  assert.equal(firstNode.isConnected, false)
  assert.notEqual(ad.node, firstNode)
  assert.equal(ad.node.attributes['data-ad-layout'], 'image-top')
  assert.equal(pushes.length, 2)
  window.dispatchEvent(new Event('tolearn:adsense-ready'))
  assert.equal(pushes.length, 2)

  const secondNode = ad.node
  ad.setProps({ ...placement.props, layout: 'image-top', format: 'auto' })
  assert.equal(secondNode.isConnected, false)
  assert.notEqual(ad.node, secondNode)
  assert.equal(ad.node.attributes['data-ad-format'], 'auto')
  assert.equal(pushes.length, 3)
  ad.replayEffects()
  window.dispatchEvent(new Event('tolearn:adsense-ready'))
  assert.equal(pushes.length, 3)
  ad.unmount()
})

test('other ad formats keep layout absent', () => {
  const { window } = createWindow()
  window.__tolearnGoogleConsent = { ad_storage: 'granted' }
  window.__tolearnGoogleAdsEligible = true
  window.adsbygoogle = { push: () => {} }
  const { SidebarAd, BannerAd, DisplayAd, AdUnit } = loadComponent('AdUnit.tsx', { window })
  for (const [wrapper, expectedFormat] of [
    [SidebarAd, 'auto'], [BannerAd, 'horizontal'], [DisplayAd, 'rectangle'],
  ]) {
    const placement = wrapper({ slot: '123' }).props.children
    assert.equal(placement.type, AdUnit)
    const ad = createHookHarness('AdUnit.tsx', 'AdUnit', { window }, placement.props)
    assert.equal(ad.node.attributes['data-ad-format'], expectedFormat)
    assert.equal(Object.hasOwn(ad.node.attributes, 'data-ad-layout'), false)
    ad.unmount()
  }
})
