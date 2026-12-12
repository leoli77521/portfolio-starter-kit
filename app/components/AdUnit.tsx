'use client'

import { useEffect, useRef, useState } from 'react'

type AdSenseWindow = Window & {
  adsbygoogle?: Record<string, never>[]
  __tolearnGoogleAdsEligible?: boolean
}

interface AdUnitProps {
  slot: string
  format?: 'auto' | 'fluid' | 'rectangle' | 'vertical' | 'horizontal'
  layout?: string
  responsive?: boolean
  style?: React.CSSProperties
  className?: string
}

function getAdSenseClient() {
  const configuredClient = process.env.NEXT_PUBLIC_ADSENSE_ID?.trim() || ''
  return configuredClient.startsWith('ca-') ? configuredClient : `ca-${configuredClient}`
}

export function AdUnit({
  slot,
  format = 'auto',
  layout,
  responsive = true,
  style = { display: 'block' },
  className = ''
}: AdUnitProps) {
  const client = getAdSenseClient()
  const [canRequestAds, setCanRequestAds] = useState(false)
  const adElementRef = useRef<HTMLModElement | null>(null)
  const requestedRef = useRef<HTMLModElement | null>(null)

  useEffect(() => {
    const syncConsent = () => {
      const adsenseWindow = window as AdSenseWindow
      setCanRequestAds(adsenseWindow.__tolearnGoogleAdsEligible === true)
    }

    syncConsent()
    window.addEventListener('tolearn:google-consent-update', syncConsent)

    return () => {
      window.removeEventListener('tolearn:google-consent-update', syncConsent)
    }
  }, [])

  useEffect(() => {
    if (!canRequestAds) {
      return
    }

    const requestAd = () => {
      const adsenseWindow = window as AdSenseWindow
      const adElement = adElementRef.current
      if (
        !adElement ||
        !adElement.isConnected ||
        requestedRef.current === adElement ||
        adElement.dataset.adsbygoogleStatus ||
        adsenseWindow.__tolearnGoogleAdsEligible !== true ||
        !adsenseWindow.adsbygoogle
      ) {
        return
      }

      try {
        // Consent withdrawal removes this node. A later grant creates a new unit.
        // Set the guard before push because AdSense can synchronously emit events.
        requestedRef.current = adElement
        adsenseWindow.adsbygoogle.push({})
      } catch (error) {
        requestedRef.current = null
        console.error('Unable to request the AdSense unit:', error)
      }
    }

    requestAd()
    window.addEventListener('tolearn:adsense-ready', requestAd)

    return () => {
      window.removeEventListener('tolearn:adsense-ready', requestAd)
    }
  }, [canRequestAds, client, slot, format, layout])

  if (!/^ca-pub-\d+$/.test(client) || !/^\d+$/.test(slot)) {
    return null
  }

  if (!canRequestAds) {
    return <div aria-hidden="true" className={className} style={style} />
  }

  return (
    <ins
      key={`${client}:${slot}:${format}:${layout || ''}`}
      ref={adElementRef}
      className={`adsbygoogle ${className}`}
      style={style}
      data-ad-client={client}
      data-ad-slot={slot}
      data-ad-format={format}
      data-ad-layout={layout}
      data-full-width-responsive={responsive ? 'true' : 'false'}
    />
  )
}

/** A single, reserved-space placement inside long-form English articles. */
export function InArticleAd({ slot }: { slot: string }) {
  return (
    <aside className="my-10" aria-label="Sponsored content">
      <p className="mb-3 text-center text-xs uppercase tracking-[0.18em] text-slate-500 theme-dark:text-slate-400">
        Advertisement
      </p>
      <AdUnit
        slot={slot}
        format="fluid"
        layout="in-article"
        style={{ display: 'block', textAlign: 'center', minHeight: '250px' }}
        className="in-article-ad"
      />
    </aside>
  )
}

/** Optional sidebar format. Not used in the current SEO-first layout. */
export function SidebarAd({ slot }: { slot: string }) {
  return (
    <div className="sticky top-4 mb-8">
      <AdUnit
        slot={slot}
        format="auto"
        style={{ display: 'block', minHeight: '600px' }}
        className="sidebar-ad"
      />
    </div>
  )
}

/** Optional horizontal format. Not used in the current SEO-first layout. */
export function BannerAd({ slot }: { slot: string }) {
  return (
    <div className="w-full my-4">
      <AdUnit
        slot={slot}
        format="horizontal"
        style={{ display: 'block', minHeight: '90px' }}
        className="banner-ad"
      />
    </div>
  )
}

/** Optional fixed display format. Not used in the current SEO-first layout. */
export function DisplayAd({ slot }: { slot: string }) {
  return (
    <div className="my-6 flex justify-center">
      <AdUnit
        slot={slot}
        format="rectangle"
        style={{ display: 'inline-block', width: '300px', height: '250px' }}
        className="display-ad"
      />
    </div>
  )
}
