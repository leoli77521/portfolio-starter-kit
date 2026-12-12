const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const test = require('node:test')
const vm = require('node:vm')
const ts = require('typescript')

// Run the actual component with a small hook harness; no DOM or browser needed.
function mount(window, label = 'Privacy settings') {
  const hooks = []
  let cursor = 0
  let dirty = true
  let mounted = true
  let element = null
  const react = {
    useState(initial) {
      const index = cursor++
      hooks[index] ||= { value: typeof initial === 'function' ? initial() : initial }
      return [hooks[index].value, (value) => {
        assert.ok(mounted, 'stale callbacks must not update an unmounted component')
        const next = typeof value === 'function' ? value(hooks[index].value) : value
        if (!Object.is(next, hooks[index].value)) {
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
      const changed = !previous || !deps || deps.some((value, i) => !Object.is(value, previous.deps[i]))
      hooks[index] = { ...previous, callback, deps, pending: changed }
    },
  }
  const source = fs.readFileSync(path.join(__dirname, '../app/components/google-privacy-settings.tsx'), 'utf8')
  const compiled = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true },
  }).outputText
  const exports = {}
  vm.runInNewContext(compiled, {
    exports, window, console, Event,
    require: (name) => name === 'react' ? react : require(name),
  })
  const harness = {
    get element() { return element },
    flush() {
      for (let renders = 0; dirty; renders += 1) {
        assert.ok(renders < 10, 'component must settle')
        dirty = false
        cursor = 0
        element = exports.default({ label })
        for (const hook of hooks) {
          if (!hook.pending) continue
          hook.pending = false
          hook.cleanup?.()
          hook.cleanup = hook.callback()
        }
      }
      return element
    },
    unmount() {
      for (const hook of hooks) hook.cleanup?.()
      mounted = false
      element = null
    },
  }
  harness.flush()
  return harness
}

function createWindow() {
  const window = new EventTarget()
  const listeners = new Map()
  const add = window.addEventListener.bind(window)
  const remove = window.removeEventListener.bind(window)
  window.addEventListener = (name, callback, options) => {
    if (!listeners.has(name)) listeners.set(name, new Set())
    listeners.get(name).add(callback)
    add(name, callback, options)
  }
  window.removeEventListener = (name, callback, options) => {
    listeners.get(name)?.delete(callback)
    remove(name, callback, options)
  }
  return { window, listeners }
}

function installTcf(window) {
  const callbacks = []
  const api = (command, version, callback) => {
    assert.equal(command, 'ping', 'availability must use the official TCF ping')
    assert.equal(version, 2)
    assert.equal(typeof callback, 'function')
    callbacks.push(callback)
  }
  window.__tcfapi = api
  return { api, callbacks, reply: (data = { gdprApplies: true }, success) => callbacks.at(-1)(data, success) }
}

function installFc(window) {
  const callbacks = []
  const calls = []
  const api = {
    callbackQueue: callbacks,
    showRevocationMessage() { calls.push('showRevocationMessage') },
  }
  window.googlefc = api
  return {
    api, callbacks, calls,
    ready() {
      assert.ok(callbacks.length > 0, 'component must register an official ready callback')
      const callback = callbacks.at(-1).CONSENT_API_READY
      assert.equal(typeof callback, 'function')
      callback()
    },
  }
}

function assertButton(harness, label = 'Privacy settings') {
  const button = harness.flush()
  assert.equal(button?.type, 'button')
  assert.equal(button.props.type, 'button')
  assert.equal(button.props.children, label)
  return button
}

const refreshEvents = ['tolearn:google-cmp-ready', 'tolearn:funding-choices-consent-update']

test('late CMP discovery uses both refresh events and accepts either official callback order', () => {
  for (const [index, event] of refreshEvents.entries()) {
    const { window } = createWindow()
    const harness = mount(window, '隐私设置')
    assert.equal(harness.element, null)
    const tcf = installTcf(window)
    const fc = installFc(window)
    window.dispatchEvent(new Event(event))
    assert.equal(harness.flush(), null)
    if (index === 0) tcf.reply()
    else fc.ready()
    assert.equal(harness.flush(), null, 'both independent official callbacks are required')
    if (index === 0) fc.ready()
    else tcf.reply()
    assertButton(harness, '隐私设置')
    harness.unmount()
  }
})

test('non-GDPR, unknown, failed ping, missing method, or missing readiness stay hidden', () => {
  const cases = [
    { data: { gdprApplies: false } },
    { data: { gdprApplies: undefined } },
    { data: {} },
    { data: null },
    { data: { gdprApplies: true }, success: false },
    { data: { gdprApplies: true }, method: undefined },
    { data: { gdprApplies: true }, method: true },
    { data: { gdprApplies: true }, ready: false },
  ]
  for (const scenario of cases) {
    const { window } = createWindow()
    const tcf = installTcf(window)
    const fc = installFc(window)
    if ('method' in scenario) fc.api.showRevocationMessage = scenario.method
    const harness = mount(window)
    tcf.reply(scenario.data, scenario.success)
    if (scenario.ready !== false) fc.ready()
    assert.equal(harness.flush(), null)
    assert.equal(fc.calls.length, 0)
    harness.unmount()
  }
})

test('click waits for a fresh official ready callback and never synthesizes consent or gtag calls', () => {
  const { window } = createWindow()
  const tcf = installTcf(window)
  const fc = installFc(window)
  const dataLayer = []
  const gtagCalls = []
  const consent = { ad_storage: 'denied', analytics_storage: 'denied' }
  window.dataLayer = dataLayer
  window.gtag = (...args) => gtagCalls.push(args)
  window.__tolearnGoogleConsent = consent
  const consentEvents = []
  window.addEventListener('tolearn:google-consent-update', (event) => consentEvents.push(event))
  const harness = mount(window)
  tcf.reply()
  fc.ready()
  const queueLength = fc.callbacks.length
  assertButton(harness).props.onClick()
  assert.equal(fc.callbacks.length, queueLength + 1)
  assert.equal(fc.calls.length, 0, 'click must wait for the official queue')
  fc.ready()
  fc.ready()
  assert.equal(fc.calls.length, 1, 'duplicate completion must not open settings twice')
  assert.deepEqual(dataLayer, [])
  assert.deepEqual(gtagCalls, [])
  assert.deepEqual(consentEvents, [])
  assert.equal(window.__tolearnGoogleConsent, consent)
  assert.deepEqual(consent, { ad_storage: 'denied', analytics_storage: 'denied' })
  harness.unmount()
})

test('TCF, Funding Choices, or queue replacement invalidates stale ping, ready, and click callbacks', () => {
  for (const replacement of ['tcf', 'fc', 'queue']) {
    const { window } = createWindow()
    let tcf = installTcf(window)
    let fc = installFc(window)
    const oldFc = fc
    const harness = mount(window)
    tcf.reply()
    fc.ready()
    const oldPing = tcf.callbacks.at(-1)
    const oldReady = fc.callbacks.at(-1).CONSENT_API_READY
    assertButton(harness).props.onClick()
    const oldClick = fc.callbacks.at(-1).CONSENT_API_READY

    if (replacement === 'tcf') tcf = installTcf(window)
    else if (replacement === 'fc') fc = installFc(window)
    else {
      const callbacks = []
      fc.api.callbackQueue = callbacks
      fc = { ...fc, callbacks, ready: () => callbacks.at(-1).CONSENT_API_READY() }
    }
    window.dispatchEvent(new Event(refreshEvents[0]))
    oldPing({ gdprApplies: true })
    oldReady()
    oldClick()
    assert.equal(harness.flush(), null, 'previous generation must not make the replacement available')
    assert.equal(oldFc.calls.length, 0)
    tcf.reply()
    fc.ready()
    assertButton(harness)
    oldPing({ gdprApplies: false })
    oldReady()
    oldClick()
    assertButton(harness)
    assert.equal(oldFc.calls.length, 0)
    assert.equal(fc.calls.length, 0)
    assertButton(harness).props.onClick()
    fc.ready()
    assert.equal(fc.calls.length, 1)
    harness.unmount()
  }
})

test('refresh invalidates pending clicks even when API identities do not change', () => {
  const { window } = createWindow()
  const tcf = installTcf(window)
  const fc = installFc(window)
  const harness = mount(window)
  tcf.reply()
  fc.ready()
  assertButton(harness).props.onClick()
  const staleClick = fc.callbacks.at(-1).CONSENT_API_READY
  window.dispatchEvent(new Event(refreshEvents[1]))
  tcf.reply({ gdprApplies: false })
  fc.ready()
  staleClick()
  assert.equal(harness.flush(), null)
  assert.equal(fc.calls.length, 0)
  window.dispatchEvent(new Event(refreshEvents[1]))
  tcf.reply()
  fc.ready()
  staleClick()
  assertButton(harness)
  assert.equal(fc.calls.length, 0, 'a stale click stays invalid after GDPR availability returns')
  harness.unmount()
})

test('unmount removes refresh listeners and ignores pending official callbacks and clicks', () => {
  const { window, listeners } = createWindow()
  const tcf = installTcf(window)
  const fc = installFc(window)
  const harness = mount(window)
  for (const name of refreshEvents) assert.equal(listeners.get(name)?.size, 1)
  tcf.reply()
  fc.ready()
  const button = assertButton(harness)
  button.props.onClick()
  const pendingClick = fc.callbacks.at(-1).CONSENT_API_READY
  window.dispatchEvent(new Event(refreshEvents[0]))
  const pendingPing = tcf.callbacks.at(-1)
  const pendingReady = fc.callbacks.at(-1).CONSENT_API_READY
  harness.unmount()
  for (const name of refreshEvents) {
    assert.equal(listeners.get(name)?.size, 0)
    window.dispatchEvent(new Event(name))
  }
  pendingPing({ gdprApplies: true })
  pendingReady()
  pendingClick()
  const count = fc.callbacks.length
  button.props.onClick()
  assert.equal(fc.callbacks.length, count)
  assert.equal(fc.calls.length, 0)
})
