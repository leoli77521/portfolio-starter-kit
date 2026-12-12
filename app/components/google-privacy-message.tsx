'use client'

import { useEffect } from 'react'

const ADSENSE_CLIENT_PATTERN = /^ca-pub-\d+$/
const MAX_LOAD_ATTEMPTS = 3

function getAdSenseClient() {
  const configuredClient = process.env.NEXT_PUBLIC_ADSENSE_ID?.trim() || ''
  return configuredClient.startsWith('ca-') ? configuredClient : `ca-${configuredClient}`
}

/** Load Google's published Funding Choices message only after React hydration. */
export default function GooglePrivacyMessage() {
  useEffect(() => {
    const client = getAdSenseClient()
    if (!ADSENSE_CLIENT_PATTERN.test(client)) {
      return
    }

    const scriptId = 'google-funding-choices'
    let loadAttempts = 0
    let retryTimer: number | null = null
    let disposed = false
    const notifyCmpReady = () => {
      if (!disposed) window.dispatchEvent(new Event('tolearn:google-cmp-ready'))
    }

    const watchScript = (script: HTMLScriptElement) => {
      if (script.dataset.loaded === 'true') {
        notifyCmpReady()
        return
      }
      const onLoad = () => {
        script.removeEventListener('error', onError)
        script.dataset.loaded = 'true'
        notifyCmpReady()
      }
      const onError = () => {
        script.removeEventListener('load', onLoad)
        script.remove()
        if (disposed || loadAttempts >= MAX_LOAD_ATTEMPTS) return
        retryTimer = window.setTimeout(() => {
          retryTimer = null
          loadScript()
        }, 1000 * loadAttempts)
      }
      script.addEventListener('load', onLoad, { once: true })
      script.addEventListener('error', onError, { once: true })
    }

    const loadScript = () => {
      if (disposed) return
      const existingScript = document.getElementById(scriptId) as HTMLScriptElement | null
      if (existingScript) {
        loadAttempts = Math.max(loadAttempts, Number(existingScript.dataset.loadAttempts) || 1)
        watchScript(existingScript)
        notifyCmpReady()
        return
      }
      if (loadAttempts >= MAX_LOAD_ATTEMPTS) return

      loadAttempts += 1
      const script = document.createElement('script')
      script.id = scriptId
      script.src = `https://fundingchoicesmessages.google.com/i/${client}?ers=1`
      script.async = true
      script.dataset.loadAttempts = String(loadAttempts)
      watchScript(script)
      document.head.appendChild(script)
    }

    loadScript()
    return () => {
      disposed = true
      if (retryTimer !== null) window.clearTimeout(retryTimer)
    }
  }, [])

  return null
}
