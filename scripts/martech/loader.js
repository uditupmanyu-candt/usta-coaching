/**
 * Martech loader. scripts.js calls runPhase(phase) from each page-load phase;
 * it reads that phase's tab of the site config (`eager`, `lazy` or `delayed`, see
 * ../site-config.js) and loads what the tab lists:
 *
 *   script.<name>     https URL of a third-party script (e.g. `script.launch`,
 *                     `script.hotjar`, `script.zendesk`, `script.onetrust`). If <name>
 *                     is in MODULES, the module scripts/martech/<name>.js loads it;
 *                     otherwise a plain async script tag. Once per page.
 *   script.onetrust   CMP stub URL — loaded **first**, never waits for consent
 *                     (special-cased). Needs `onetrust.domainScript`.
 *   OneTrust Consent Group  (column on the same `script.*` row) — pipe-separated
 *                     ids (e.g. `C0004` or `C0002|C0004`; comma still ok).
 *                     Empty → C0002+C0004+C0005. Only `script.*` rows are
 *                     consent-gated; `<module>.enabled` (e.g. websdk) is not.
 *   <module>.enabled  true | false — runs scripts/martech/<module>.js
 *                     (`websdk.enabled`, eager tab: Adobe Web SDK — websdk.js)
 *   <module>.<setting>| that module's other settings
 *
 * Consent (`consentRequired`): `script.*` (except onetrust) wait for their
 * OneTrust Consent Group column. Modules get `ctx.consentRequired` and decide
 * (websdk maps OneTrust groups to Adobe consent via its `websdk.consent.*` rows).
 * Signal: `consent.update` / `window.hlx.consent` = `{ grantAll, activeGroups, consented }`.
 *
 * A module exports a default function `(settings, ctx)`; for a `script.<name>`
 * row the settings are `{ url }` plus any `<name>.*` rows. ctx = {
 * consentRequired, whenConsented(groups?), injectScript(url), warn(message) }.
 * Modules never import each other.
 */
import { getSheet, getOneTrustConsentGroups, isConsentRequired } from '../site-config.js';

/**
 * The modules in this folder. Only these are ever imported, so a config row can
 * never trigger a request for a file that does not exist. Add the name when
 * adding a module.
 */
const MODULES = ['hotjar', 'onetrust', 'websdk', 'zendesk'];

const SCRIPT_PREFIX = 'script.';
/** CMP: must load before gated scripts and must not wait for consent. */
const CMP_SCRIPT = 'onetrust';

/** Default when the OneTrust Consent Group cell is empty (D-066). */
const DEFAULT_CONSENT_GROUPS = ['C0002', 'C0004', 'C0005'];

function warn(name, message) {
  // eslint-disable-next-line no-console
  console.warn(`[martech] ${name}: ${message}`);
}

/**
 * @param {string|string[]|undefined} groups sheet value or list of OneTrust ids
 * @returns {string[]}
 */
function normalizeGroups(groups) {
  const raw = Array.isArray(groups) ? groups.join('|') : String(groups || '');
  // pipe-separated (preferred); comma still accepted
  return raw.split(/[|,]+/)
    .map((g) => g.trim().toUpperCase())
    .filter(Boolean);
}

/**
 * Authored groups for a `script.*` vendor from the OneTrust Consent Group column.
 * @param {string} name vendor name (hotjar, launch, …)
 * @param {Record<string, string>} otGroups from getOneTrustConsentGroups(tab)
 * @returns {string}
 */
function consentGroupsFor(name, otGroups) {
  return otGroups[name] || '';
}

/**
 * Resolves once the visitor has granted every required OneTrust group (or
 * `grantAll` via preview-only `?consent=accept`). Re-checks on every update.
 * @param {string|string[]} [groups] required group ids; empty → DEFAULT_CONSENT_GROUPS
 * @returns {Promise<void>}
 */
function whenConsented(groups) {
  const required = normalizeGroups(groups);
  const needed = required.length ? required : DEFAULT_CONSENT_GROUPS;

  return new Promise((resolve) => {
    const tryResolve = () => {
      const state = window.hlx?.consent;
      if (!state) return;
      if (state.grantAll) {
        window.removeEventListener('consent.update', tryResolve);
        resolve();
        return;
      }
      const active = (state.activeGroups || '').split(',');
      if (needed.every((group) => active.includes(group))) {
        window.removeEventListener('consent.update', tryResolve);
        resolve();
      }
    };
    window.addEventListener('consent.update', tryResolve);
    tryResolve();
  });
}

/**
 * Inject a script once (skipped if the page already has it).
 * @param {string} src script URL (already validated)
 */
function injectScript(src) {
  if ([...document.scripts].some((script) => script.src === src)) return;
  const script = document.createElement('script');
  script.src = src;
  script.async = true;
  document.head.append(script);
}

/** Settings of a module: its `<name>.*` rows without the prefix. */
function moduleSettings(name, sheet) {
  const prefix = `${name}.`;
  const settings = Object.create(null);
  Object.keys(sheet)
    .filter((key) => key.startsWith(prefix))
    .forEach((key) => { settings[key.slice(prefix.length)] = sheet[key]; });
  return settings;
}

/**
 * Import scripts/martech/<name>.js and run it.
 * @param {string} name module name (in MODULES)
 * @param {Record<string, string>} settings
 * @param {boolean} consentRequired
 */
async function runModule(name, settings, consentRequired) {
  try {
    const { default: init } = await import(`./${name}.js`);
    await init(settings, {
      consentRequired,
      whenConsented,
      injectScript,
      warn: (message) => warn(name, message),
    });
  } catch (e) {
    warn(name, `failed (${e.message})`);
  }
}

/**
 * Load a `script.<name>` row: through its module if there is one, otherwise as
 * a plain script tag. Waits for consent when it is required (except CMP).
 * @param {string} name the part after `script.`
 * @param {Record<string, string>} sheet the phase's tab
 * @param {Record<string, string>} otGroups OneTrust Consent Group by vendor
 * @param {boolean} consentRequired
 * @param {{ skipConsentWait?: boolean }} [opts]
 */
async function loadScript(name, sheet, otGroups, consentRequired, opts = {}) {
  const key = `${SCRIPT_PREFIX}${name}`;
  let url = null;
  try {
    url = new URL(sheet[key]);
  } catch (e) {
    // reported below
  }
  if (url?.protocol !== 'https:') {
    warn(key, 'invalid URL (https only) — not loaded');
    return;
  }
  const settings = { ...moduleSettings(name, sheet), url: url.href };
  const wait = consentRequired && !opts.skipConsentWait && name !== CMP_SCRIPT;
  if (wait) await whenConsented(consentGroupsFor(name, otGroups));
  if (MODULES.includes(name)) {
    await runModule(name, settings, consentRequired);
  } else {
    injectScript(url.href);
  }
}

/**
 * Run a `<module>.enabled` module. The loader does not wait for consent here —
 * each module decides (e.g. Target waits on C0004 when consentRequired, D-090).
 * @param {string} name module name
 * @param {Record<string, string>} sheet the phase's tab
 * @param {boolean} consentRequired
 */
async function loadModule(name, sheet, consentRequired) {
  const enabled = sheet[`${name}.enabled`].toLowerCase();
  if (enabled === 'false') return;
  if (enabled !== 'true') {
    warn(name, 'invalid value for "enabled" — not loaded');
    return;
  }
  if (!MODULES.includes(name)) {
    warn(name, 'unknown module — not loaded');
    return;
  }
  await runModule(name, moduleSettings(name, sheet), consentRequired);
}

async function run(phase) {
  const sheet = await getSheet(phase);
  const otGroups = getOneTrustConsentGroups(phase);
  const keys = Object.keys(sheet);
  const scripts = keys
    .filter((key) => key.startsWith(SCRIPT_PREFIX))
    .map((key) => key.slice(SCRIPT_PREFIX.length));
  const modules = keys
    .filter((key) => key.endsWith('.enabled') && !key.startsWith(SCRIPT_PREFIX))
    .map((key) => key.slice(0, -'.enabled'.length));
  if (!scripts.length && !modules.length) return;

  const consentRequired = await isConsentRequired();

  // CMP first (awaited): never waits for consent; other scripts start after
  const gated = scripts.filter((name) => name !== CMP_SCRIPT);
  if (scripts.includes(CMP_SCRIPT) && consentRequired) {
    await loadScript(CMP_SCRIPT, sheet, otGroups, consentRequired, { skipConsentWait: true });
  }

  // only script.* may wait for consent — never hold the phase for them
  gated.forEach((name) => loadScript(name, sheet, otGroups, consentRequired));
  await Promise.allSettled(modules.map((name) => loadModule(name, sheet, consentRequired)));
}

const runs = new Map();

/**
 * Load what the phase's tab lists. Runs once per page and never rejects;
 * resolves when the phase's modules have finished (not waiting for scripts
 * that wait for consent).
 * @param {'eager'|'lazy'|'delayed'} phase
 * @returns {Promise<void>}
 */
// eslint-disable-next-line import/prefer-default-export
export function runPhase(phase) {
  if (!runs.has(phase)) runs.set(phase, run(phase).catch(() => {}));
  return runs.get(phase);
}
