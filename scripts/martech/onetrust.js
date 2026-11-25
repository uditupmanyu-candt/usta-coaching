/**
 * OneTrust CMP. Martech module for the lazy-tab row (D-085):
 *
 *   script.onetrust          https URL of otSDKStub.js (authored)
 *   onetrust.domainScript    OneTrust data-domain-script id (authored)
 *
 * The loader loads `script.onetrust` first and never waits for consent (it is the
 * CMP). Vendor → group mapping is the sheet's **OneTrust Consent Group** column
 * on each `script.*` row, not hard-coded here.
 *
 * No OtAutoBlock.js (D-060). `?consent=` is handled in consent-check.js (preview
 * hosts only). Consent Mode defaults/updates here so Fundraise Up can gate its
 * optional cookies without blocking the widget script.
 */

/** OneTrust "Strictly Necessary" group: always active, so it never counts as consent. */
const ESSENTIAL_GROUP = 'C0001';

/** Splits OneTrust's active-groups string (",C0001,C0002,") into an array. */
function parseGroups(activeGroups) {
  return String(activeGroups || '')
    .split(',')
    .map((g) => g.trim())
    .filter(Boolean);
}

/**
 * Consent Mode defaults for Fundraise Up optional cookies only:
 * fundraiseup_stat (Performance) → analytics_storage
 * fundraiseup_func (Functional) → functionality_storage
 */
export function ensureGoogleConsentDefaults() {
  window.dataLayer = window.dataLayer || [];
  if (typeof window.gtag !== 'function') {
    window.gtag = function gtag(...args) { window.dataLayer.push(args); };
  }
  window.hlx = window.hlx || {};
  if (window.hlx.gcmDefaulted) return;
  window.hlx.gcmDefaulted = true;
  window.gtag('consent', 'default', {
    analytics_storage: 'denied',
    functionality_storage: 'denied',
    wait_for_update: 500,
  });
}

/** C0002 → fundraiseup_stat; C0003 → fundraiseup_func. */
function updateGoogleConsentMode(groups, grantAll = false) {
  ensureGoogleConsentDefaults();
  const has = (id) => grantAll || groups.includes(id);
  window.gtag('consent', 'update', {
    analytics_storage: has('C0002') ? 'granted' : 'denied',
    functionality_storage: has('C0003') ? 'granted' : 'denied',
  });
}

/**
 * Sticky consent state + event for the martech loader (and consent-check.js).
 * @param {{ grantAll?: boolean, activeGroups?: string }} state
 */
export function publishConsentState({ grantAll = false, activeGroups = '' } = {}) {
  const groups = parseGroups(activeGroups);

  window.hlx = window.hlx || {};
  window.hlx.consent = {
    grantAll,
    activeGroups: groups.join(','),
    // true only if the visitor allowed at least one non-essential category
    consented: grantAll || groups.some((g) => g !== ESSENTIAL_GROUP),
  };
  updateGoogleConsentMode(groups, grantAll);
  window.dispatchEvent(new CustomEvent('consent.update', {
    detail: { ...window.hlx.consent },
  }));
}

/**
 * Inject the authored OneTrust stub once (needs data-domain-script).
 * @param {string} src
 * @param {string} domainScript
 */
function loadOneTrustStub(src, domainScript) {
  if ([...document.scripts].some((script) => script.src === src)) return;
  const script = document.createElement('script');
  script.src = src;
  script.type = 'text/javascript';
  script.charset = 'UTF-8';
  script.setAttribute('data-domain-script', domainScript);
  document.head.append(script);
}

/**
 * Resolve the live cookie name from a OneTrust cookie record (exact or patternKey).
 * @param {{ Name?: string, patternKey?: string }} cookie
 * @returns {string|null}
 */
function resolveCookieName(cookie) {
  const name = cookie?.Name;
  if (!name) return null;
  if (!cookie.patternKey) return name;
  const match = document.cookie.split(';')
    .map((part) => part.split('=')[0].trim())
    .find((n) => n === name || n.startsWith(name) || n.startsWith(cookie.patternKey));
  return match || name;
}

/**
 * Remove one cookie. Tries host-only + OneTrust inventory Host + the live page
 * host — inventory often says `usta.com` while Hotjar on preview/Foundation sets
 * Domain to the current hostname, so both are required.
 * @param {{ Name?: string, Host?: string, patternKey?: string }} cookie
 */
function eraseCookie(cookie) {
  const name = resolveCookieName(cookie);
  if (!name) return;
  // js-cookie Cookies.remove equivalent — browsers only delete via Max-Age=0
  const expire = (domain) => {
    const base = `${name}=; Max-Age=0; path=/`;
    document.cookie = domain ? `${base}; domain=${domain}` : base;
  };
  expire();
  const hosts = new Set(
    [cookie.Host, window.location.hostname].filter(Boolean),
  );
  hosts.forEach(expire);
}

/**
 * Clear cookies for withdrawn groups via OneTrust `Optanon.GetDomainData().Groups`
 * (the API usta.com / ustacoaching.com use — there is no OneTrust delete API).
 * @param {string[]} groupIds withdrawn category ids (e.g. ['C0002','C0004'])
 */
export function clearCookiesForGroups(groupIds) {
  const ids = (groupIds || []).filter((id) => id && id !== ESSENTIAL_GROUP);
  if (!ids.length) return;

  const otGroups = window.Optanon?.GetDomainData?.()?.Groups;
  if (!Array.isArray(otGroups)) return;

  otGroups.forEach((group) => {
    if (!ids.includes(group.CustomGroupId)) return;
    (group.Cookies || []).forEach(eraseCookie);
    (group.Hosts || []).forEach((host) => {
      (host.Cookies || []).forEach(eraseCookie);
    });
  });
}

/** Groups seen on the previous OptanonWrapper call (null until the first call). */
let previousGroups = null;

/**
 * Called by OneTrust at init and on every preference change.
 * On withdraw: clear that group's cookies (OneTrust inventory), then reload
 * (already-loaded vendor scripts cannot be unloaded).
 */
function onOptanonUpdate() {
  const activeGroups = window.OnetrustActiveGroups || '';
  const groups = parseGroups(activeGroups);

  if (previousGroups) {
    const dropped = previousGroups.filter(
      (g) => g !== ESSENTIAL_GROUP && !groups.includes(g),
    );
    if (dropped.length) {
      clearCookiesForGroups(dropped);
      window.location.reload();
      return;
    }
  }
  previousGroups = groups;

  publishConsentState({ activeGroups });
}

/**
 * @param {{ url: string, domainScript?: string }} settings from script.onetrust + onetrust.*
 * @param {{ consentRequired: boolean, warn: (msg: string) => void }} ctx
 */

export default function init(settings, ctx) {
  if (!ctx.consentRequired) return;

  ensureGoogleConsentDefaults();

  let src;
  try {
    src = new URL(String(settings.url || '').trim());
  } catch {
    ctx.warn('invalid script.onetrust URL — OneTrust not loaded');
    return;
  }
  if (src.protocol !== 'https:') {
    ctx.warn('script.onetrust must be https — OneTrust not loaded');
    return;
  }

  const domainScript = String(settings.domainScript || '').trim();
  if (!domainScript) {
    ctx.warn('missing onetrust.domainScript — OneTrust not loaded');
    return;
  }

  window.OptanonWrapper = onOptanonUpdate;

  loadOneTrustStub(src.href, domainScript);
}
