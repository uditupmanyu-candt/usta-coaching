/**
 * Adobe Experience Platform Web SDK (alloy.js) through the aem.live martech
 * plugin (plugins/martech — https://github.com/adobe-rnd/aem-martech). Target,
 * Analytics, A4T and the ECID all go through the one datastream (no at.js /
 * VisitorAPI / AppMeasurement).
 *
 * Martech module. A tab is only fetched in its own phase, so rows are read when they
 * are available: at start from the eager tab only (everything the Web SDK needs to
 * start must be there — others fall back to the defaults below), and in the delayed
 * phase from all three tabs merged (eager wins over lazy over delayed), so `launchUrl`,
 * `consent.launch` and any consent row can sit in any tab; consent is re-sent if
 * the merged rows change it.
 *
 *   websdk.enabled                 true | false
 *   websdk.datastreamId            AEP datastream id (Target + Analytics services on it)
 *   websdk.orgId                   <org id>@AdobeOrg
 *   websdk.launchUrl               Tags embed URL(s), pipe-separated — optional; the
 *                                  property must use the Web SDK extension with a
 *                                  self-hosted `alloy` instance
 *   websdk.edgeDomain              first-party Edge CNAME (e.g. edge.example.com) — optional
 *   websdk.personalizationTimeout  max ms the first section waits for Target (0–3000, default 1000)
 *   websdk.consent.collect         OneTrust group(s) → Adobe `collect`     (default C0002)
 *   websdk.consent.personalize     OneTrust group(s) → Adobe `personalize` (default C0004)
 *   websdk.consent.marketing       OneTrust group(s) → Adobe `marketing`   (default C0004)
 *   websdk.consent.share           OneTrust group(s) → Adobe `share`       (default C0004)
 *   websdk.consent.launch          groups Tags waits for when consent is required (default C0002)
 *
 * Phases (the plugin's own split):
 * - eager:   alloy.js is configured; on pages with `Target` metadata (and Targeting
 *            consent) the page-load propositions are fetched and the first section
 *            waits for them, capped by personalizationTimeout. Other pages don't wait.
 * - lazy:    websdkLazy() — Analytics page view (+ proposition display), ACDL.
 * - delayed: websdkDelayed() — Tags (Launch) rules and data elements.
 *
 * Consent: Web SDK starts `pending` (events queue, nothing is sent). When
 * consentRequired is false everything is granted at once. Otherwise consent is
 * read from the OneTrust cookie (returning visitors) and then from every
 * `consent.update` (onetrust.js), mapped to Adobe's collect/personalize/marketing/share.
 */
import { getMetadata } from '../aem.js';
import { getSheet } from '../site-config.js';

const TIMEOUT_MAX = 3000;
const DEFAULT_TIMEOUT = 1000;

const DEFAULT_CONSENT_MAP = {
  collect: 'C0002',
  personalize: 'C0004',
  marketing: 'C0004',
  share: 'C0004',
};
const DEFAULT_LAUNCH_CONSENT = 'C0002';

/** The plugin's module, once imported. */
let plugin;
/** Resolves after martechEager (or rejects if the SDK could not start). */
let ready;
/** Loader context, kept for the delayed phase. */
let loaderCtx;
/** Adobe purpose → OneTrust groups; refreshed from all tabs in websdkDelayed. */
let activeConsentMap = {};
/**
 * Tags container URLs. The plugin keeps this same array (it spreads the config by
 * reference), so it is filled in websdkDelayed, once the delayed tab has arrived.
 */
const tagsUrls = [];

const splitGroups = (value) => String(value || '')
  .split(/[|,]+/)
  .map((g) => g.trim().toUpperCase())
  .filter(Boolean);

/**
 * Analytics page name, sent with every Web SDK event (the report suite and Target
 * are mapped in the datastream, not here).
 * @param {object} payload Web SDK event payload
 */
function onBeforeEventSend(payload) {
  const name = document.title;
  payload.xdm ||= {};
  payload.xdm.web ||= {};
  payload.xdm.web.webPageDetails = { ...payload.xdm.web.webPageDetails, name };
  payload.data ||= {};
  // eslint-disable-next-line no-underscore-dangle
  const adobe = payload.data.__adobe || (payload.data.__adobe = {});
  adobe.analytics ||= {};
  adobe.analytics.pageName ||= name;
}

/**
 * Validated settings, or null (with one warning naming every problem).
 * @param {Record<string, string>} settings `websdk.*` rows without the prefix
 * @param {(message: string) => void} warn
 */
function readConfig(settings, warn) {
  const problems = [];
  const datastreamId = settings.datastreamId || '';
  const orgId = settings.orgId || '';
  if (!/^[\w-]{8,}$/.test(datastreamId)) problems.push(datastreamId ? 'invalid value for "datastreamId"' : 'missing "datastreamId"');
  if (!/^[A-F0-9]+@AdobeOrg$/i.test(orgId)) problems.push(orgId ? 'invalid value for "orgId"' : 'missing "orgId"');

  const launchUrls = String(settings.launchUrl || '').split(/[|\s]+/).filter(Boolean);
  if (launchUrls.some((u) => !/^https:\/\/assets\.adobedtm\.com\//.test(u))) {
    problems.push('invalid value for "launchUrl" (https://assets.adobedtm.com/… only)');
  }

  const edgeDomain = settings.edgeDomain || '';
  if (edgeDomain && !/^[a-z0-9.-]+\.[a-z]{2,}$/i.test(edgeDomain)) problems.push('invalid value for "edgeDomain"');

  const timeoutRaw = settings.personalizationTimeout || '';
  if (timeoutRaw && !(/^\d+$/.test(timeoutRaw) && Number(timeoutRaw) <= TIMEOUT_MAX)) {
    problems.push('invalid value for "personalizationTimeout"');
  }

  if (problems.length) {
    warn(`${problems.join(', ')} — not loaded`);
    return null;
  }

  const consentMap = Object.fromEntries(Object.entries(DEFAULT_CONSENT_MAP)
    .map(([purpose, fallback]) => [
      purpose,
      splitGroups(settings[`consent.${purpose}`] || fallback),
    ]));

  return {
    datastreamId,
    orgId,
    launchUrls,
    edgeDomain,
    personalizationTimeout: timeoutRaw ? Number(timeoutRaw) : DEFAULT_TIMEOUT,
    consentMap,
    launchConsent: splitGroups(settings['consent.launch'] || DEFAULT_LAUNCH_CONSENT),
  };
}

/** `Target` page metadata: any value but off/false/no turns personalization on. */
function isTargetPage() {
  const value = (getMetadata('target') || '').trim().toLowerCase();
  return !!value && !['off', 'false', 'no'].includes(value);
}

/**
 * Granted OneTrust groups from the OptanonConsent cookie (returning visitors,
 * before the OneTrust script has run), or null if there is no such cookie.
 * @returns {string[]|null}
 */
function groupsFromCookie() {
  const cookie = document.cookie.split(';')
    .map((part) => part.trim())
    .find((part) => part.startsWith('OptanonConsent='));
  if (!cookie) return null;
  const groups = new URLSearchParams(cookie.slice('OptanonConsent='.length)).get('groups');
  if (!groups) return null;
  return groups.split(',')
    .map((g) => g.split(':'))
    .filter(([, on]) => on === '1')
    .map(([id]) => id.trim().toUpperCase());
}

/**
 * Current OneTrust state: 'all' (preview `?consent=accept`), the granted
 * groups, or null when nothing is known yet.
 * @returns {'all'|string[]|null}
 */
function currentGroups() {
  const state = window.hlx?.consent;
  if (state?.grantAll) return 'all';
  if (state) return String(state.activeGroups || '').split(',').filter(Boolean);
  return groupsFromCookie();
}

/**
 * OneTrust groups → Adobe consent v2 purposes.
 * @param {'all'|string[]} groups
 * @param {Record<string, string[]>} map purpose → OneTrust group ids
 */
function toAdobeConsent(groups, map) {
  const has = (ids) => groups === 'all' || ids.some((id) => groups.includes(id));
  return Object.fromEntries(Object.entries(map).map(([purpose, ids]) => [purpose, has(ids)]));
}

let lastConsent = '';
function applyConsent(consent) {
  const key = JSON.stringify(consent);
  if (key === lastConsent) return;
  lastConsent = key;
  plugin.updateUserConsent(consent);
}

/**
 * `websdk.*` rows of all three tabs, prefix stripped (the earlier tab wins).
 * @returns {Promise<Record<string, string>>}
 */
async function tabSettings() {
  const sheets = await Promise.all(['delayed', 'lazy', 'eager'].map((tab) => getSheet(tab)));
  return Object.fromEntries(sheets.flatMap((sheet) => Object.entries(sheet))
    .filter(([key]) => key.startsWith('websdk.'))
    .map(([key, value]) => [key.slice('websdk.'.length), value]));
}

/**
 * @param {Record<string, string>} settings `websdk.*` rows without the prefix
 * @param {object} ctx loader context
 */
export default async function init(settings, ctx) {
  const config = readConfig(settings, ctx.warn);
  if (!config) return;
  if (window.alloy) {
    ctx.warn('Web SDK already on the page (Tags?) — site Web SDK skipped');
    return;
  }
  loaderCtx = ctx;
  activeConsentMap = config.consentMap;

  const known = ctx.consentRequired ? currentGroups() : 'all';
  const consent = known ? toAdobeConsent(known, activeConsentMap) : null;
  const personalization = isTargetPage() && !!consent?.personalize;

  ready = (async () => {
    plugin = await import(`${window.hlx.codeBasePath}/plugins/martech/src/index.js`);
    await plugin.initMartech(
      {
        datastreamId: config.datastreamId,
        orgId: config.orgId,
        ...(config.edgeDomain ? { edgeDomain: config.edgeDomain } : {}),
        onBeforeEventSend,
      },
      {
        personalization,
        personalizationTimeout: config.personalizationTimeout,
        launchUrls: tagsUrls,
      },
    );
    if (consent) applyConsent(consent);
    if (ctx.consentRequired) {
      window.addEventListener('consent.update', () => {
        const groups = currentGroups();
        if (groups) applyConsent(toAdobeConsent(groups, activeConsentMap));
      });
    }
    await plugin.martechEager();
  })();
  ready.catch((e) => ctx.warn(`failed (${e.message})`));

  // Hold the first section only when there is something to personalize.
  if (personalization) await ready.catch(() => {});
}

/** Lazy phase: Analytics page view + data layer. No-op when Web SDK is off. */
export async function websdkLazy() {
  if (!ready) return;
  try {
    await ready;
    await plugin.martechLazy();
  } catch (e) {
    loaderCtx?.warn(`lazy failed (${e.message})`);
  }
}

/**
 * Delayed phase: Tags (Launch). The delayed tab has arrived, so the rows of all three
 * tabs are read again: consent is re-sent if they changed it (applyConsent skips an
 * identical one). When consent is required, Tags waits for the `websdk.consent.launch`
 * groups — its non-Adobe tags are not covered by the Web SDK's own consent.
 */
export async function websdkDelayed() {
  if (!ready) return;
  try {
    await ready;
    const config = readConfig(await tabSettings(), loaderCtx.warn);
    if (!config) return;
    activeConsentMap = config.consentMap;
    const groups = loaderCtx.consentRequired ? currentGroups() : 'all';
    if (groups) applyConsent(toAdobeConsent(groups, activeConsentMap));
    if (loaderCtx.consentRequired) await loaderCtx.whenConsented(config.launchConsent);
    tagsUrls.push(...config.launchUrls);
    await plugin.martechDelayed();
  } catch (e) {
    loaderCtx?.warn(`delayed failed (${e.message})`);
  }
}
