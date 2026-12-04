/**
 * Prefill — the source v-form-container `get-endpoint` (edit School Team / PE Class, and the
 * account forms / Join wizard from the profile GETs; several `api.load` rows are merged, options
 * `| into=<path>` and `| display`, see parseLoad). Edit pages:
 * `…/edit/team-registration#?id=123`). Sheet: a hidden row named `api.load`, Value
 * `GET /v1/school/me/team/program/{id}`; `{id}` comes from the page's hash (api-request.js).
 *
 * - No id in the hash: nothing is loaded (source: a missing parameter = no GET).
 * - The record fills every field by its API path (`API Name`, else the Name); checkbox groups from
 *   `[{ code, isSelected }]`, a record object with an `id` gives its id (PE `schoolRegistry`).
 * - The record is kept on the form (`form.apiLoaded`): saves send it back with the edits written
 *   in (api-request.js), so `id`, `address.id`, … round-trip as on the source.
 * - The form event `api:loaded` (detail `{ record, pending }`) lets components show it (search.js
 *   shows the picked school / partner); their promises in `pending` finish before Save's
 *   "unchanged" snapshot, so a prefilled form opens with Save disabled.
 * - Loading fails: the generic error modal (source i18n `error_while_retrieving_data`).
 * Phase 1: the call answers from samples on preview hosts (usta-api.js); live calls need the
 * USTA sign-in token (Phase 2), so on aem.live a signed-out visitor sees the gate and no GET runs.
 */
import ustaRequest, { useSamples } from './usta-api.js';
import { fillPath, getPath } from './api-request.js';
import sampleAnswer from './components/search/samples.js';
import profileSample from './profile-samples.js';
import openErrorModal from './error-modal.js';

const fire = (control) => {
  control.dispatchEvent(new Event('input', { bubbles: true }));
  control.dispatchEvent(new Event('change', { bubbles: true }));
};

function fill(wrapper, value) {
  // an empty answer leaves the field as it is (filling "" would show "Required field" at once)
  if (value === '') return;
  // what the page loaded with: a closing wizard (and a reset) goes back to the record (WP-23)
  if (wrapper.matches('.checkbox-group-wrapper')) {
    const on = new Set((Array.isArray(value) ? value : [value])
      .filter((v) => v && (typeof v !== 'object' || v.isSelected !== false))
      .map((v) => String(typeof v === 'object' ? v.code : v)));
    wrapper.querySelectorAll('input[type="checkbox"]').forEach((box) => {
      box.defaultChecked = on.has(box.value);
      if (box.checked !== on.has(box.value)) { box.checked = on.has(box.value); fire(box); }
    });
    return;
  }
  if (wrapper.matches('.radio-group-wrapper')) {
    const radios = [...wrapper.querySelectorAll('input[type="radio"]')];
    const radio = radios.find((r) => r.value === String(value));
    if (!radio) return;
    radios.forEach((r) => { r.defaultChecked = r === radio; });
    if (!radio.checked) { radio.checked = true; fire(radio); }
    return;
  }
  const control = wrapper.querySelector(':scope > input, :scope > select, :scope > textarea');
  if (!control || control.dataset.userContext || control.type === 'file') return;
  if (control.type === 'checkbox') {
    control.checked = value === true || value === 'true';
    control.defaultChecked = control.checked;
  } else if (wrapper.dataset.apiType === 'json') {
    control.value = JSON.stringify(value);
  } else if (control.tagName === 'SELECT') {
    control.value = String(value);
    [...control.options].forEach((o) => { o.defaultSelected = o.value === String(value); });
  } else {
    control.value = String(value);
    control.defaultValue = control.value;
  }
  fire(control);
}

/** one `api.load` row: `GET /path/{id}` + options `| into=<path>` (the answer goes under that
 * path, e.g. `shippingAddress`), `| display` (shown only: not sent back with the save) */
function parseLoad(value) {
  const [head, ...options] = value.split('|').map((part) => part.trim());
  const [method, rawPath] = head.split(/\s+/);
  const opts = Object.fromEntries(options.map((o) => {
    const [k, v = 'true'] = o.split('=').map((x) => x.trim());
    return [k, v];
  }));
  return {
    method: (method || 'GET').toUpperCase(), path: fillPath(rawPath || ''), into: opts.into || '', display: opts.display === 'true',
  };
}

const answer = async (method, path, body) => {
  const profile = await profileSample(method, path, body);
  return profile === undefined ? sampleAnswer(method, path, body) : profile;
};

/**
 * @param {HTMLFormElement} form
 * @returns {Promise<boolean>} true when a record was loaded
 */
export default async function loadRecord(form) {
  const rows = [...form.querySelectorAll('input[type="hidden"][name="api.load"]')];
  if (!rows.length) return false;
  // a gated form (signed out, no package…) shows its gate, not its fields: nothing to load (FG-8)
  if (form.querySelector('.account-gate:not([data-visible="false"])')) return false;
  // Phase 1: no USTA token on our hosts, so only preview hosts (samples) load
  if (!useSamples()) return false;
  const loads = rows.map((row) => parseLoad(row.value)).filter((l) => l.path);
  if (!loads.length) return false;
  const record = {}; // sent back with the save
  const shown = {}; // record + display-only answers: what the fields show
  try {
    // eslint-disable-next-line no-restricted-syntax
    for (const load of loads) {
      // eslint-disable-next-line no-await-in-loop
      const part = await ustaRequest(load.method, load.path, null, answer);
      if (part && typeof part === 'object') {
        const targets = load.display ? [shown] : [record, shown];
        targets.forEach((target) => {
          if (load.into) {
            const keys = load.into.split('.');
            let node = target;
            keys.slice(0, -1).forEach((k) => { node[k] = node[k] || {}; node = node[k]; });
            node[keys[keys.length - 1]] = { ...(node[keys[keys.length - 1]] || {}), ...part };
          } else {
            Object.assign(target, structuredClone(part));
          }
        });
      }
    }
  } catch {
    openErrorModal(form);
    return false;
  }
  if (!Object.keys(shown).length) return false;
  [...form.querySelectorAll('.field-wrapper')]
    .filter((w) => !w.matches('.panel-wrapper:not(.radio-group-wrapper):not(.checkbox-group-wrapper)'))
    .forEach((wrapper) => {
      const control = wrapper.querySelector('input, select, textarea');
      const name = wrapper.name || control?.name || '';
      const apiName = wrapper.dataset.apiName || '';
      if (!name || name.startsWith('api.')) return;
      // not-sent rows (API Name `-`: read-only displays such as the member information) show the
      // answer under their Name
      let value = getPath(shown, apiName && apiName !== '-' ? apiName : name);
      if (value && typeof value === 'object' && !Array.isArray(value) && 'id' in value) value = value.id;
      if (value === undefined || value === null || (typeof value === 'object' && !Array.isArray(value))) return;
      fill(wrapper, value);
    });
  if (Object.keys(record).length) form.apiLoaded = record;
  // components showing the record push their work to `pending` (done before Save's snapshot)
  const pending = [];
  form.dispatchEvent(new CustomEvent('api:loaded', { detail: { record: shown, pending } }));
  await Promise.all(pending);
  return true;
}
