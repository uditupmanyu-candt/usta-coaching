import { publishConsentState } from './martech/onetrust.js';

let consentedLoaded = false;

/** Hosts where the `?consent=` testing override is honoured (never on production). */
const PREVIEW_HOST = /^(localhost|127\.0\.0\.1|.+\.(aem|hlx)\.page)$/;

/**
 * Consent comes from OneTrust (scripts/martech/onetrust.js publishes
 * `window.hlx.consent` and fires `consent.update`). This file only
 * - loads consented.js once the visitor has allowed a non-essential category, and
 * - on preview hosts, lets you force the state for testing:
 *     ?consent=accept   grant every category
 *     ?consent=decline  grant none
 */

/**
 * Loads consented scripts once consent is available.
 */
function loadConsented() {
  if (consentedLoaded) return;
  consentedLoaded = true;
  import('./consented.js');
}

/**
 * The `?consent=` override on preview hosts.
 * @returns {boolean|null} true = accept, false = decline, null = no override
 */
function previewOverride() {
  if (!PREVIEW_HOST.test(window.location.hostname)) return null;
  const consent = new URLSearchParams(window.location.search).get('consent');
  if (consent === null) return null;
  return ['accept', 'true', '1', 'yes'].includes(consent.toLowerCase());
}

window.addEventListener('consent.update', (ev) => {
  if (ev.detail?.consented) loadConsented();
});

const override = previewOverride();
if (override !== null) {
  publishConsentState({ grantAll: override });
} else if (window.hlx?.consent?.consented) {
  loadConsented();
}
