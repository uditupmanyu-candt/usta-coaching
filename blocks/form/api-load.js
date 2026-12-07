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
import openErrorModal, { loadErrorText } from './error-modal.js';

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

/** one `api.load` row: `GET /path/{id}` + options:
 * `| into=<path>`   the answer goes under that path (e.g. `shippingAddress`);
 * `| display`       shown only: not sent back with the save;
 * `| fill-empty`    only fills what the earlier rows left empty (source Join wizard: pii fills
 *                   the empty keys of the lightweight profile, WP-4);
 * `| pick=<a,b>`    only these keys of the answer (e.g. `coachProviderTypes`);
 * `| fallback=<to>:<from>[,…]`  after every row: an empty `<to>` takes `<from>` (WP-8: the
 *                   contact email, else the account email);
 * `| questions=<path>`  quiz answers `[{ code, answers: [{ code, isSelected }] }]` at that path:
 *                   each question's group (Name / API Name = the question code) shows the saved
 *                   answers (source quiz / onboarding preselect) */
function parseLoad(value) {
  const [head, ...options] = value.split('|').map((part) => part.trim());
  const [method, rawPath] = head.split(/\s+/);
  const opts = Object.fromEntries(options.map((o) => {
    const [k, v = 'true'] = o.split('=').map((x) => x.trim());
    return [k, v];
  }));
  return {
    method: (method || 'GET').toUpperCase(),
    path: fillPath(rawPath || ''),
    into: opts.into || '',
    display: opts.display === 'true',
    fillEmpty: opts['fill-empty'] === 'true',
    pick: opts.pick ? opts.pick.split(',').map((k) => k.trim()) : null,
    fallback: (opts.fallback || '').split(',').map((pair) => pair.split(':').map((k) => k.trim()))
      .filter(([to, from]) => to && from),
    questions: opts.questions || '',
  };
}

const isEmpty = (v) => v === undefined || v === null || v === '';

/** `part` into `target`; `onlyEmpty`: keep what `target` already has */
function mergeInto(target, part, onlyEmpty) {
  Object.entries(part).forEach(([key, value]) => {
    if (value && typeof value === 'object' && !Array.isArray(value)) {
      if (!target[key] || typeof target[key] !== 'object') target[key] = {};
      mergeInto(target[key], value, onlyEmpty);
    } else if (!onlyEmpty || isEmpty(target[key])) {
      target[key] = structuredClone(value);
    }
  });
}

function setAt(target, path, value) {
  const keys = path.split('.');
  let node = target;
  keys.slice(0, -1).forEach((k) => { node[k] = node[k] || {}; node = node[k]; });
  node[keys[keys.length - 1]] = value;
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
      let part = await ustaRequest(load.method, load.path, null, answer);
      if (part && typeof part === 'object' && load.pick) {
        part = Object.fromEntries(load.pick.filter((k) => k in part).map((k) => [k, part[k]]));
      }
      if (load.questions && part && typeof part === 'object') {
        const list = load.questions === 'true' ? part : getPath(part, load.questions);
        (Array.isArray(list) ? list : []).forEach((question) => {
          const chosen = (question.answers || []).filter((a) => a.isSelected).map((a) => a.code);
          if (question.code && chosen.length) shown[question.code] = chosen;
        });
      }
      if (part && typeof part === 'object') {
        const wrapped = load.into ? {} : part;
        if (load.into) setAt(wrapped, load.into, part);
        (load.display ? [shown] : [record, shown]).forEach((target) => {
          mergeInto(target, wrapped, load.fillEmpty);
        });
      }
    }
    loads.forEach((load) => load.fallback.forEach(([to, from]) => {
      const value = getPath(shown, from);
      if (isEmpty(getPath(shown, to)) && !isEmpty(value)) setAt(shown, to, value);
    }));
  } catch {
    // source showErrorModalOnGet: "An error has occurred while retrieving your data."
    openErrorModal(form, await loadErrorText());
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
