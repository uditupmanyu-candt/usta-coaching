/**
 * Edit pages' prefill — the source v-form-container `get-endpoint` (edit School Team / PE Class:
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
import openErrorModal from './error-modal.js';

const fire = (control) => {
  control.dispatchEvent(new Event('input', { bubbles: true }));
  control.dispatchEvent(new Event('change', { bubbles: true }));
};

function fill(wrapper, value) {
  if (wrapper.matches('.checkbox-group-wrapper')) {
    const on = new Set((Array.isArray(value) ? value : [value])
      .filter((v) => v && (typeof v !== 'object' || v.isSelected !== false))
      .map((v) => String(typeof v === 'object' ? v.code : v)));
    wrapper.querySelectorAll('input[type="checkbox"]').forEach((box) => {
      if (box.checked !== on.has(box.value)) { box.checked = on.has(box.value); fire(box); }
    });
    return;
  }
  if (wrapper.matches('.radio-group-wrapper')) {
    const radio = [...wrapper.querySelectorAll('input[type="radio"]')].find((r) => r.value === String(value));
    if (radio && !radio.checked) { radio.checked = true; fire(radio); }
    return;
  }
  const control = wrapper.querySelector(':scope > input, :scope > select, :scope > textarea');
  if (!control || control.dataset.userContext || control.type === 'file') return;
  if (control.type === 'checkbox') {
    control.checked = value === true || value === 'true';
  } else if (wrapper.dataset.apiType === 'json') {
    control.value = JSON.stringify(value);
  } else {
    control.value = String(value);
  }
  fire(control);
}

/**
 * @param {HTMLFormElement} form
 * @returns {Promise<boolean>} true when a record was loaded
 */
export default async function loadRecord(form) {
  const row = form.querySelector('input[type="hidden"][name="api.load"]');
  if (!row) return false;
  // a gated form (signed out, no package…) shows no fields: nothing to load (source FG-8)
  const save = form.querySelector('button[type="submit"]');
  if (!save || save.closest('[data-visible="false"]')) return false;
  const [method, rawPath] = row.value.trim().split(/\s+/);
  const path = fillPath(rawPath || '');
  // Phase 1: no USTA token on our hosts, so only preview hosts (samples) load
  if (!path || !useSamples()) return false;
  let record;
  try {
    record = await ustaRequest((method || 'GET').toUpperCase(), path, null, sampleAnswer);
  } catch {
    openErrorModal(form);
    return false;
  }
  if (!record || typeof record !== 'object') return false;
  [...form.querySelectorAll('.field-wrapper')]
    .filter((w) => !w.matches('.panel-wrapper:not(.radio-group-wrapper):not(.checkbox-group-wrapper)'))
    .forEach((wrapper) => {
      const control = wrapper.querySelector('input, select, textarea');
      const name = wrapper.name || control?.name || '';
      const apiName = wrapper.dataset.apiName || '';
      if (!name || name.startsWith('api.') || apiName === '-') return;
      let value = getPath(record, apiName || name);
      if (value && typeof value === 'object' && !Array.isArray(value) && 'id' in value) value = value.id;
      if (value === undefined || value === null) return;
      fill(wrapper, value);
    });
  form.apiLoaded = record;
  // components showing the record push their work to `pending` (done before Save's snapshot)
  const pending = [];
  form.dispatchEvent(new CustomEvent('api:loaded', { detail: { record, pending } }));
  await Promise.all(pending);
  return true;
}
