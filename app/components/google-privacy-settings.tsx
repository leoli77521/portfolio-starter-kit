'use client'

import { useEffect, useRef, useState } from 'react'

type FundingChoices = {
  callbackQueue?: { push: (entry: { CONSENT_API_READY: () => void }) => unknown }
  showRevocationMessage?: () => void
}

type PrivacyWindow = Window & {
  googlefc?: FundingChoices
  __tcfapi?: (
    command: 'ping', version: 2,
    callback: (data?: { gdprApplies?: boolean }, success?: boolean) => void
  ) => void
}

export default function GooglePrivacySettings({ label }: { label: string }) {
  const [available, setAvailable] = useState(false)
  const openSettings = useRef<(() => void) | null>(null)

  useEffect(() => {
    let disposed = false
    let generation = 0
    const refresh = () => {
      const currentGeneration = ++generation
      openSettings.current = null
      setAvailable(false)
      const privacyWindow = window as PrivacyWindow
      const fc = privacyWindow.googlefc
      const api = privacyWindow.__tcfapi
      const queue = fc?.callbackQueue
      if (!fc || !queue || typeof queue.push !== 'function' || typeof api !== 'function') return

      const isCurrent = () => !disposed && currentGeneration === generation &&
        privacyWindow.googlefc === fc && privacyWindow.__tcfapi === api && fc.callbackQueue === queue
      let gdprApplies = false
      let apiReady = false
      const update = () => {
        if (!isCurrent()) return
        const canOpen = gdprApplies && apiReady && typeof fc.showRevocationMessage === 'function'
        openSettings.current = canOpen ? () => {
          if (!isCurrent()) return
          let handled = false
          try {
            queue.push({ CONSENT_API_READY: () => {
              if (handled || !isCurrent() || !gdprApplies || typeof fc.showRevocationMessage !== 'function') return
              handled = true
              fc.showRevocationMessage()
            } })
          } catch {
            if (isCurrent()) {
              openSettings.current = null
              setAvailable(false)
            }
          }
        } : null
        setAvailable(canOpen)
      }

      try {
        api('ping', 2, (data, success) => {
          if (!isCurrent()) return
          gdprApplies = success !== false && data?.gdprApplies === true
          update()
        })
        queue.push({ CONSENT_API_READY: () => {
          if (!isCurrent()) return
          apiReady = true
          update()
        } })
      } catch {
        if (isCurrent()) {
          openSettings.current = null
          setAvailable(false)
        }
      }
    }

    refresh()
    window.addEventListener('tolearn:google-cmp-ready', refresh)
    window.addEventListener('tolearn:funding-choices-consent-update', refresh)
    return () => {
      disposed = true
      openSettings.current = null
      window.removeEventListener('tolearn:google-cmp-ready', refresh)
      window.removeEventListener('tolearn:funding-choices-consent-update', refresh)
    }
  }, [])

  if (!available) return null
  return (
    <button type="button" onClick={() => openSettings.current?.()}
      className="transition-colors hover:text-slate-950 theme-dark:hover:text-white">
      {label}
    </button>
  )
}
