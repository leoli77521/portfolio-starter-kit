'use client'

import { useEffect } from 'react'
import { usePathname } from 'next/navigation'

const ADSENSE_SRC = 'https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js'
const ADSENSE_CLIENT_PATTERN = /^ca-pub-\d+$/
const LOAD_TIMEOUT_MS = 8000
const MAX_LOAD_ATTEMPTS = 3

type AdSenseConsentWindow = Window & {
  __tolearnGoogleAdsEligible?: boolean
  requestIdleCallback?: (callback: () => void, options?: { timeout: number }) => number
  cancelIdleCallback?: (id: number) => void
}

function getAdSenseClient() {
  const configuredClient = process.env.NEXT_PUBLIC_ADSENSE_ID?.trim() || ''
  return configuredClient.startsWith('ca-') ? configuredClient : `ca-${configuredClient}`
}

function isEnglishArticlePath(pathname: string) {
  return /^\/blog\/[^/]+$/.test(pathname)
}

const GoogleAdSense = () => {
  const pathname = usePathname()

  useEffect(() => {
    const client = getAdSenseClient()
    if (
      typeof window === 'undefined' ||
      !ADSENSE_CLIENT_PATTERN.test(client) ||
      !isEnglishArticlePath(pathname)
    ) {
      return
    }

    let cancelScheduledLoad: (() => void) | null = null
    let activeScript: HTMLScriptElement | null = null
    let loadAttempts = 0
    let disposed = false

    const canLoad = () => {
      const consentWindow = window as AdSenseConsentWindow
      return !disposed && consentWindow.__tolearnGoogleAdsEligible === true
    }

    const cancelLoad = () => {
      cancelScheduledLoad?.()
      cancelScheduledLoad = null
    }

    const notifyReady = () => {
      if (canLoad()) window.dispatchEvent(new Event('tolearn:adsense-ready'))
    }

    const watchScript = (script: HTMLScriptElement) => {
      activeScript = script
      if (script.dataset.loaded === 'true') {
        notifyReady()
        return
      }

      const onLoad = () => {
        script.removeEventListener('error', onError)
        script.dataset.loaded = 'true'
        notifyReady()
      }
      const onError = () => {
        script.removeEventListener('load', onLoad)
        script.remove()
        if (activeScript === script) activeScript = null
        cancelLoad()
        if (!canLoad() || loadAttempts >= MAX_LOAD_ATTEMPTS) return

        const retryId = window.setTimeout(() => {
          cancelScheduledLoad = null
          injectScript()
        }, 1000 * loadAttempts)
        cancelScheduledLoad = () => window.clearTimeout(retryId)
      }
      // Keep terminal handlers on an in-flight script across route cleanup so
      // a failure still removes its dead node; disposed prevents any new load.
      script.addEventListener('load', onLoad, { once: true })
      script.addEventListener('error', onError, { once: true })
    }

    const injectScript = () => {
      if (!canLoad()) return
      const existingScript = document.querySelector<HTMLScriptElement>(
        `script[data-ad-client="${client}"]`
      )
      if (existingScript) {
        loadAttempts = Math.max(loadAttempts, Number(existingScript.dataset.loadAttempts) || 1)
        watchScript(existingScript)
        return
      }
      if (loadAttempts >= MAX_LOAD_ATTEMPTS) return

      loadAttempts += 1
      const script = document.createElement('script')
      script.src = `${ADSENSE_SRC}?client=${client}`
      script.async = true
      script.crossOrigin = 'anonymous'
      script.setAttribute('data-ad-client', client)
      script.dataset.loadAttempts = String(loadAttempts)
      watchScript(script)
      document.head.appendChild(script)
    }

    const syncConsent = () => {
      const consentWindow = window as AdSenseConsentWindow
      if (consentWindow.__tolearnGoogleAdsEligible !== true) {
        cancelLoad()
        return
      }

      if (disposed || cancelScheduledLoad) return
      if (activeScript?.isConnected) {
        if (activeScript.dataset.loaded === 'true') notifyReady()
        return
      }
      if (document.querySelector(`script[data-ad-client="${client}"]`)) {
        injectScript()
        return
      }
      if (loadAttempts >= MAX_LOAD_ATTEMPTS) return

      const idleWindow = window as AdSenseConsentWindow
      if (typeof idleWindow.requestIdleCallback === 'function') {
        const idleId = idleWindow.requestIdleCallback(() => {
          cancelScheduledLoad = null
          injectScript()
        }, {
          timeout: LOAD_TIMEOUT_MS,
        })
        cancelScheduledLoad = () => {
          idleWindow.cancelIdleCallback?.(idleId)
        }
      } else {
        const timeoutId = window.setTimeout(() => {
          cancelScheduledLoad = null
          injectScript()
        }, LOAD_TIMEOUT_MS)
        cancelScheduledLoad = () => window.clearTimeout(timeoutId)
      }
    }

    syncConsent()
    window.addEventListener('tolearn:google-consent-update', syncConsent)

    return () => {
      disposed = true
      window.removeEventListener('tolearn:google-consent-update', syncConsent)
      cancelLoad()
    }
  }, [pathname])

  return null
}

export default GoogleAdSense
