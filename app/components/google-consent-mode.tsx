import Script from 'next/script'

const consentBootstrap = String.raw`
(function () {
  window.dataLayer = window.dataLayer || [];
  window.gtag = window.gtag || function () { window.dataLayer.push(arguments); };

  var denied = {
    analytics_storage: 'denied',
    ad_storage: 'denied',
    ad_user_data: 'denied',
    ad_personalization: 'denied'
  };

  window.__tolearnGoogleConsent = denied;
  window.__tolearnGoogleAdsEligible = false;
  window.gtag('consent', 'default', Object.assign({ wait_for_update: 1500 }, denied));

  var tcfApi = null;
  var tcfGeneration = 0;
  var tcfDataRevision = 0;
  var tcfListenerId = null;
  var cmpSubscriptionRequested = false;
  var cmpTimer = null;
  var attempts = 0;
  var lastTcfData = null;
  var tcfGdprApplies = null;
  var awaitingTcfReplacement = false;
  var awaitingTcfDecision = false;
  var fundingChoices = null;
  var fundingChoicesQueue = null;
  var fundingChoicesGeneration = 0;
  var fundingChoicesDataReady = false;
  var fundingChoicesConsentDataReady = false;

  function publishConsent(nextConsent, adsEligible) {
    window.__tolearnGoogleConsent = nextConsent;
    // Whether Google's tags may run is separate from a user's consent grant.
    window.__tolearnGoogleAdsEligible = adsEligible === undefined
      ? nextConsent.ad_storage === 'granted'
      : adsEligible === true;
    window.gtag('consent', 'update', nextConsent);
    window.dispatchEvent(new CustomEvent('tolearn:google-consent-update', {
      detail: nextConsent
    }));
  }

  function tcfConsent(tcData) {
    var purposeConsents = (tcData.purpose && tcData.purpose.consents) || {};
    var vendorConsents = (tcData.vendor && tcData.vendor.consents) || {};
    var googleVendorConsent = vendorConsents[755] === true;
    var storageConsent = purposeConsents[1] === true;
    var measurementConsent = purposeConsents[7] === true;
    var personalizationConsent = purposeConsents[3] === true && purposeConsents[4] === true;

    return {
      // TCF advertising purposes do not provide an Analytics purpose decision.
      analytics_storage: 'denied',
      ad_storage: storageConsent && googleVendorConsent ? 'granted' : 'denied',
      ad_user_data: storageConsent && measurementConsent && googleVendorConsent
        ? 'granted'
        : 'denied',
      ad_personalization: storageConsent && personalizationConsent && googleVendorConsent
        ? 'granted'
        : 'denied'
    };
  }

  function readFundingChoicesConsent() {
    if (!fundingChoicesDataReady) return;

    var values = null;
    var nextConsent = Object.assign({}, denied);
    var adsEligible = false;
    var completedTcfAdConsent = false;
    try {
      values = fundingChoices.getGoogleConsentModeValues();
      if (!values || typeof values !== 'object') throw new Error('Consent values unavailable');

      // FC enum 1 is explicit consent. Other values do not imply a grant.
      nextConsent = {
        analytics_storage: values.analyticsStoragePurposeConsentStatus === 1 ? 'granted' : 'denied',
        ad_storage: values.adStoragePurposeConsentStatus === 1 ? 'granted' : 'denied',
        ad_user_data: values.adUserDataPurposeConsentStatus === 1 ? 'granted' : 'denied',
        ad_personalization: values.adPersonalizationPurposeConsentStatus === 1 ? 'granted' : 'denied'
      };
      // FC enum 3 means the storage purpose is inapplicable to this request.
      // It can unblock the ad tag without fabricating a consent-mode grant.
      adsEligible = nextConsent.ad_storage === 'granted' ||
        (values.adStoragePurposeConsentStatus === 3 && tcfGdprApplies === false);

      // A fresh TCF denial must also win if FC's purpose values have not yet
      // caught up with a withdrawal callback. Analytics uses FC's own purpose.
      if (lastTcfData && lastTcfData.gdprApplies === true) {
        var tcfSignals = tcfConsent(lastTcfData);
        completedTcfAdConsent = tcfSignals.ad_storage === 'granted' &&
          (lastTcfData.eventStatus === 'tcloaded' || lastTcfData.eventStatus === 'useractioncomplete');
        var purposeFields = {
          ad_storage: 'adStoragePurposeConsentStatus',
          ad_user_data: 'adUserDataPurposeConsentStatus',
          ad_personalization: 'adPersonalizationPurposeConsentStatus'
        };
        ['ad_storage', 'ad_user_data', 'ad_personalization'].forEach(function (signal) {
          // FC enum 4 means this purpose was not configured in FC. Only a
          // current, explicit GDPR TCF decision may supply its ad fallback.
          if (values[purposeFields[signal]] === 4) nextConsent[signal] = tcfSignals[signal];
          if (tcfSignals[signal] === 'denied') nextConsent[signal] = 'denied';
        });
        // A current GDPR storage/vendor refusal wins over stale FC status 3.
        adsEligible = tcfSignals.ad_storage === 'granted' &&
          (nextConsent.ad_storage === 'granted' || values.adStoragePurposeConsentStatus === 3);
      }
      // Purpose values can arrive before the regional consent framework has
      // finished loading. A completed explicit TCF decision is independent.
      if (!fundingChoicesConsentDataReady && !completedTcfAdConsent) adsEligible = false;
      if (awaitingTcfReplacement || awaitingTcfDecision) {
        adsEligible = false;
        nextConsent.ad_storage = 'denied';
        nextConsent.ad_user_data = 'denied';
        nextConsent.ad_personalization = 'denied';
      }
    } catch (error) {
      values = null;
      nextConsent = Object.assign({}, denied);
      adsEligible = false;
    }

    window.__tolearnFundingChoicesConsentMode = values;
    window.dispatchEvent(new CustomEvent('tolearn:funding-choices-consent-update', { detail: values }));
    publishConsent(nextConsent, adsEligible);
  }

  function refreshFundingChoicesConsent() {
    if (!fundingChoicesDataReady) return false;
    var generation = fundingChoicesGeneration;
    try {
      fundingChoicesQueue.push({ CONSENT_MODE_DATA_READY: function () {
        if (generation === fundingChoicesGeneration) readFundingChoicesConsent();
      } });
    } catch (error) {
      publishConsent(Object.assign({}, denied));
    }
    return true;
  }

  function handleFundingChoicesConsentDataReady(generation) {
    if (generation !== fundingChoicesGeneration) return;
    fundingChoicesConsentDataReady = true;
    // Re-read the current framework instead of reusing an earlier geo signal:
    // a GDPR preview can initially report false before its UI becomes ready.
    tcfGdprApplies = null;
    awaitingTcfDecision = true;
    publishConsent(Object.assign({}, denied));
    startCmpConnection();
    var api = window.__tcfapi;
    var revision = tcfDataRevision;
    if (typeof api !== 'function') return;
    try {
      api('ping', 2, function (data, success) {
        if (generation !== fundingChoicesGeneration || api !== window.__tcfapi ||
            revision !== tcfDataRevision) return;
        if (success === false || !data || typeof data.gdprApplies !== 'boolean') return;
        if (data.gdprApplies === false) {
          handleTcfUpdate({ gdprApplies: false }, true);
          return;
        }
        tcfGdprApplies = true;
        awaitingTcfDecision = !(lastTcfData && lastTcfData.gdprApplies === true &&
          (lastTcfData.eventStatus === 'tcloaded' || lastTcfData.eventStatus === 'useractioncomplete'));
        refreshFundingChoicesConsent();
      });
    } catch (error) {}
  }

  function connectToFundingChoices() {
    var fc = window.googlefc = window.googlefc || {};
    var queue = fc.callbackQueue = fc.callbackQueue || [];
    if (fc === fundingChoices && queue === fundingChoicesQueue) return;

    if (fundingChoices && fc !== fundingChoices) {
      window.__tolearnFundingChoicesConsentMode = null;
      publishConsent(Object.assign({}, denied));
    }
    fundingChoices = fc;
    fundingChoicesQueue = queue;
    fundingChoicesDataReady = false;
    fundingChoicesConsentDataReady = false;
    var generation = ++fundingChoicesGeneration;
    try {
      queue.push({ CONSENT_MODE_DATA_READY: function () {
        if (generation !== fundingChoicesGeneration) return;
        fundingChoicesDataReady = true;
        readFundingChoicesConsent();
      } });
      queue.push({ CONSENT_API_READY: function () {
        if (generation === fundingChoicesGeneration) startCmpConnection();
      } });
      queue.push({ CONSENT_DATA_READY: function () {
        handleFundingChoicesConsentDataReady(generation);
      } });
    } catch (error) {
      fundingChoicesQueue = null;
      publishConsent(Object.assign({}, denied));
    }
  }

  function handleTcfUpdate(tcData, success) {
    tcfDataRevision += 1;
    if (!success) {
      cmpSubscriptionRequested = false;
      lastTcfData = null;
      tcfGdprApplies = null;
      awaitingTcfReplacement = true;
      publishConsent(Object.assign({}, denied));
      queueCmpConnection();
      return;
    }
    if (!tcData) return;

    tcfGdprApplies = typeof tcData.gdprApplies === 'boolean' ? tcData.gdprApplies : null;
    if (tcfGdprApplies === null) {
      lastTcfData = null;
      awaitingTcfDecision = true;
      publishConsent(Object.assign({}, denied));
      return;
    }
    // Outside GDPR, Google's real TCF callback may omit eventStatus entirely.
    // Its region signal only establishes applicability; FC must still be ready.
    if (tcData.gdprApplies === false) {
      lastTcfData = tcData;
      awaitingTcfReplacement = false;
      awaitingTcfDecision = false;
      connectToFundingChoices();
      if (!refreshFundingChoicesConsent()) publishConsent(Object.assign({}, denied));
      return;
    }

    if (tcData.eventStatus !== 'tcloaded' && tcData.eventStatus !== 'useractioncomplete') {
      if (tcfGdprApplies === true) {
        // UI readiness is not a completed decision. In particular, GDPR
        // previews can show a real consent dialog while FC still reports 3.
        lastTcfData = tcData;
        awaitingTcfDecision = true;
        publishConsent(Object.assign({}, denied));
        refreshFundingChoicesConsent();
      }
      return;
    }
    lastTcfData = tcData;
    awaitingTcfReplacement = false;
    awaitingTcfDecision = false;
    connectToFundingChoices();
    if (refreshFundingChoicesConsent()) return;
    if (tcData.gdprApplies !== true) {
      publishConsent(Object.assign({}, denied));
      return;
    }
    publishConsent(tcfConsent(tcData));
  }

  function removeTcfListener(api, listenerId) {
    if (typeof api !== 'function' || listenerId === null) return;
    try {
      api('removeEventListener', 2, function () {}, listenerId);
    } catch (error) {}
  }

  function connectToCmp() {
    var api = window.__tcfapi;
    if (api === tcfApi && cmpSubscriptionRequested) return true;
    if (api !== tcfApi) {
      var previousApi = tcfApi;
      var previousListenerId = tcfListenerId;
      tcfGeneration += 1;
      tcfApi = api;
      tcfListenerId = null;
      lastTcfData = null;
      tcfGdprApplies = null;
      cmpSubscriptionRequested = false;
      if (typeof previousApi === 'function') {
        awaitingTcfReplacement = true;
        publishConsent(Object.assign({}, denied));
      }
      removeTcfListener(previousApi, previousListenerId);
      if (cmpSubscriptionRequested) return true;
    }
    if (typeof api !== 'function') return false;

    // A TCF stub queues this subscription until the CMP is ready. Register it once.
    cmpSubscriptionRequested = true;
    var generation = ++tcfGeneration;
    try {
      api('addEventListener', 2, function (tcData, success) {
        if (generation !== tcfGeneration || api !== window.__tcfapi) {
          if (success && tcData && tcData.listenerId != null) removeTcfListener(api, tcData.listenerId);
          if (api !== window.__tcfapi) startCmpConnection();
          return;
        }
        if (tcData && tcData.listenerId != null) tcfListenerId = tcData.listenerId;
        if (!success) {
          tcfGeneration += 1;
          removeTcfListener(api, tcfListenerId);
          tcfListenerId = null;
        }
        handleTcfUpdate(tcData, success);
      });
      return cmpSubscriptionRequested;
    } catch (error) {
      cmpSubscriptionRequested = false;
      return false;
    }
  }

  function queueCmpConnection() {
    if (cmpSubscriptionRequested || cmpTimer !== null) return;

    // Keep a slow fallback after ten seconds: Funding Choices may load much later.
    cmpTimer = window.setTimeout(function () {
      cmpTimer = null;
      attempts += 1;
      startCmpConnection();
    }, attempts < 20 ? 500 : 5000);
  }

  function startCmpConnection() {
    // Invalidate a replaced TCF API before a ready FC queue can synchronously
    // read and publish any cached TCF purpose grants.
    var cmpConnected = connectToCmp();
    connectToFundingChoices();
    if (!cmpConnected) {
      queueCmpConnection();
      return;
    }

    if (cmpTimer !== null) window.clearTimeout(cmpTimer);
    cmpTimer = null;
  }

  window.addEventListener('tolearn:google-cmp-ready', function () {
    startCmpConnection();
    refreshFundingChoicesConsent();
  });
  startCmpConnection();
})();
`

export default function GoogleConsentMode() {
  return (
    <Script
      id="google-consent-mode-v2"
      strategy="beforeInteractive"
      dangerouslySetInnerHTML={{ __html: consentBootstrap }}
    />
  )
}
