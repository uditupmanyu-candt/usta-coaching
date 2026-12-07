/**
 * Address verification — the source's Syniti check (`v-form-address-check` on Settings, schools
 * journey and "Add a new school"; the Join wizard's own copy), read from its JS 2026-12-02
 * (migration-work/source-logic/forms-and-gates.md §3.10, wizard-and-packages.md):
 * the address goes to USTA `POST /v1/profile/address/validation`; the answer's
 * `matchedAddress.status` decides (no status = GOOD):
 * - GOOD → the matched address (and latitude / longitude) silently replaces the typed one;
 * - SUGGEST → pop-up: the suggested address (default) or the entered one, Accept / Cancel;
 * - BAD, or a matched state that is not in the form's State list → "No address found…" pop-up:
 *   Accept goes on with the entered address, Cancel stays (nothing saved);
 * - an empty address, or one unchanged since the form loaded / last passed, is not checked.
 *
 * Authoring (sheet): a plain-text row with Style `address-check` (or `wizard-address-check`)
 * placed right ABOVE the address it checks (the next address fields after the row — Names ending
 * addressLine1 / address1, addressLine2 / address2, city, state, zip / zipcode, optional
 * latitude / longitude). Value = the pop-up wording: `<h2>title</h2>` + a list of 6 lines
 * (suggestion text · no-address text · "Use this address" · "Use the address you entered" ·
 * Accept · Cancel). The row is read once and taken out of the page.
 * - In a wizard step: checked on Next (wizard.js). In any other form: checked on Submit, all
 *   checks in order (shipping first, then business); the form only submits once they pass.
 *
 * The USTA call needs the signed-in user's token — Phase 2 (`validateAddress`). Until then the
 * check is skipped; on preview hosts `?address-check=none|suggest` simulates an answer for QA.
 */
import { previewAllowed } from '../../../../scripts/user-context.js';
import { sanitizeHTML } from '../../util.js';
import openFormModal from '../../form-modal.js';

const CONFIG = '.address-check, .wizard-address-check';
const PARTS = {
  address1: ['addressLine1', 'address1'],
  address2: ['addressLine2', 'address2'],
  city: ['city'],
  state: ['state'],
  zipcode: ['zip', 'zipcode'],
  latitude: ['latitude'],
  longitude: ['longitude'],
};
const checks = new WeakMap(); // form → [{ scope, prefix, copy, last }]

const partOf = (name) => Object.keys(PARTS)
  .find((part) => PARTS[part].some((suffix) => name.endsWith(`.${suffix}`)));

/** the address controls of `prefix` inside the form, keyed by part */
function controlsFor(form, prefix) {
  const controls = {};
  form.querySelectorAll('input, select').forEach((el) => {
    if (!el.name || !el.name.startsWith(`${prefix}.`)) return;
    if (el.name.slice(prefix.length + 1).includes('.')) return;
    const part = partOf(el.name);
    if (part && !controls[part]) controls[part] = el;
  });
  return controls;
}

const read = (controls) => Object.fromEntries(['address1', 'address2', 'city', 'state', 'zipcode']
  .map((part) => [part, controls[part]?.value.trim() || '']));

function readCopy(config) {
  const items = [...config.querySelectorAll('li')];
  const html = (i) => items[i]?.innerHTML.trim(); // the two messages may carry links / bold
  const text = (i) => items[i]?.textContent.trim();
  return {
    title: config.querySelector('h1, h2, h3, h4')?.textContent.trim() || 'Address Verification',
    suggest: html(0) || 'We found similar address. Please verify your address below.',
    none: html(1) || 'No address found. Would you like to continue with this address.',
    useSuggested: text(2) || 'Use this address',
    useEntered: text(3) || 'Use the address you entered',
    accept: text(4) || 'Accept',
    cancel: text(5) || 'Cancel',
  };
}

// b comes after a in the page (a TreeWalker-free document-order test)
const isAfter = (a, b) => {
  const range = document.createRange();
  range.setStartAfter(a);
  return range.comparePoint(b, 0) >= 0;
};

/**
 * Read the form's address-check rows (once): which address each one checks and its wording; the
 * rows leave the page. Snapshots the current addresses (unchanged = not checked again).
 * @param {HTMLFormElement} form
 * @returns {number} how many checks the form has
 */
export function prepareAddressChecks(form) {
  if (checks.has(form)) return checks.get(form).length;
  const list = [];
  const fields = [...form.querySelectorAll('input[name], select[name]')];
  form.querySelectorAll(CONFIG).forEach((config) => {
    // the first address field after the row names the address (shippingAddress, newSchool.address)
    const next = fields.find((el) => isAfter(config, el)
      && ['address1', 'city', 'zipcode'].includes(partOf(el.name)));
    if (next) {
      const prefix = next.name.slice(0, next.name.lastIndexOf('.'));
      list.push({
        scope: config.parentElement,
        prefix,
        copy: readCopy(config),
        last: JSON.stringify(read(controlsFor(form, prefix))),
      });
    }
    config.remove();
  });
  checks.set(form, list);
  return list.length;
}

/**
 * USTA address validation. Phase 2: POST `/v1/profile/address/validation` with the signed-in
 * user's token and return its JSON (`{ input, matchedAddress: { status, address1, … } }`).
 * Returns null while there is no USTA session (the check is skipped), or the QA simulation on
 * preview hosts.
 * @param {object} body `{ address1, address2, city, state, zipcode, country }`
 * @returns {Promise<null|{matchedAddress?: object}>}
 */
export async function validateAddress(body) {
  const params = new URLSearchParams(window.location.search);
  const simulate = previewAllowed() ? params.get('address-check') : null;
  if (simulate === 'none') return { matchedAddress: { status: 'BAD' } };
  if (simulate === 'suggest') {
    return {
      matchedAddress: {
        status: 'SUGGEST',
        address1: body.address1.toUpperCase(),
        address2: body.address2.toUpperCase(),
        city: body.city.toUpperCase(),
        administrativeArea: body.state,
        zipcode: /^\d{5}$/.test(body.zipcode) ? `${body.zipcode}-0001` : body.zipcode,
        latitude: '28.5383',
        longitude: '-81.3792',
      },
    };
  }
  return null; // Phase 2: the USTA call (needs the user token)
}

const lines = (a) => [a.address1, a.address2, `${a.city}, ${a.state} ${a.zipcode}`.trim()]
  .filter((line) => line && line !== ',');

/** write an address back into the fields the visitor typed into */
function apply(controls, address) {
  Object.entries(address).forEach(([part, value]) => {
    const control = controls[part];
    if (!control || value === undefined || value === null) return;
    control.value = value;
    control.dispatchEvent(new Event('input', { bubbles: true }));
    control.dispatchEvent(new Event('change', { bubbles: true }));
  });
}

/** the pop-up; resolves 'suggested' | 'entered' (Accept) or null (Cancel) */
function ask(copy, matched, entered, host) {
  const text = document.createElement('div');
  text.className = 'form-modal-description';
  const isSuggestion = matched.status === 'SUGGEST';
  // authored wording (DA sheet), sanitised like every other sheet text
  text.replaceChildren(sanitizeHTML(isSuggestion ? copy.suggest : copy.none));
  const body = [text];
  const name = `address-choice-${Math.random().toString(36).slice(2, 8)}`;
  if (isSuggestion) {
    const choices = document.createElement('div');
    choices.className = 'form-modal-address';
    [
      ['suggested', copy.useSuggested, { ...matched, state: matched.administrativeArea }],
      ['entered', copy.useEntered, entered],
    ].forEach(([value, label, address], index) => {
      const column = document.createElement('div');
      column.className = 'form-modal-column';
      lines(address).forEach((line) => {
        const row = document.createElement('div');
        row.textContent = line;
        column.append(row);
      });
      const option = document.createElement('div');
      option.className = 'form-modal-option';
      const radio = document.createElement('input');
      radio.type = 'radio';
      radio.name = name;
      radio.id = `${name}-${value}`;
      radio.value = value;
      radio.checked = index === 0;
      const radioLabel = document.createElement('label');
      radioLabel.htmlFor = radio.id;
      radioLabel.textContent = label;
      option.append(radio, radioLabel);
      column.append(option);
      choices.append(column);
    });
    body.push(choices);
  }
  return openFormModal({
    title: copy.title,
    body,
    host,
    variant: 'form-modal-address-check',
    actions: [
      {
        label: copy.accept,
        primary: true,
        value: (dialog) => dialog.querySelector(`input[name="${name}"]:checked`)?.value || 'entered',
      },
      { label: copy.cancel, value: null },
    ],
  });
}

async function runCheck(form, check, host) {
  const controls = controlsFor(form, check.prefix);
  if (!controls.address1 && !controls.city) return true;
  if ((controls.address1 || controls.city).closest('[data-visible="false"]')) return true;
  const entered = read(controls);
  if (!Object.values(entered).some(Boolean)) return true; // EMPTY_INPUT
  // the Join wizard checks an (optional) address only once line 1 or city is filled (source)
  if (host && !entered.address1 && !entered.city) return true;
  if (JSON.stringify(entered) === check.last) return true; // SAME_INPUT
  if (controls.latitude) apply(controls, { latitude: '', longitude: '' });

  // the source sends country "US" from the Join wizard, "USA" from the other forms
  const result = await validateAddress({ ...entered, country: host ? 'US' : 'USA' });
  if (!result) return true; // no USTA session yet (Phase 2): not checked
  const matched = { status: 'GOOD', ...result.matchedAddress };
  const states = controls.state
    ? [...controls.state.options].map((o) => o.value).filter(Boolean) : [];
  if (matched.administrativeArea && states.length && !states.includes(matched.administrativeArea)) {
    matched.status = 'BAD'; // a state the form does not offer (source permitted-state rule)
  }
  const suggested = {
    address1: matched.address1,
    address2: matched.address2,
    city: matched.city,
    state: matched.administrativeArea,
    zipcode: matched.zipcode,
    latitude: matched.latitude,
    longitude: matched.longitude,
  };
  if (matched.status === 'GOOD') {
    apply(controls, suggested);
  } else {
    const answer = await ask(check.copy, matched, entered, host);
    if (!answer) return false;
    if (answer === 'suggested') apply(controls, suggested);
  }
  check.last = JSON.stringify(read(controls));
  return true;
}

/**
 * Run the address checks inside `container` (a wizard step, or the whole form), in order.
 * @param {HTMLElement} container
 * @param {HTMLElement|null} host the wizard card to cover, or null for a page pop-up
 * @returns {Promise<boolean>} true = go on, false = stay
 */
export async function checkAddresses(container, host = null) {
  const form = container.closest('form') || container;
  prepareAddressChecks(form);
  const list = (checks.get(form) || []).filter((check) => container.contains(check.scope));
  // eslint-disable-next-line no-restricted-syntax
  for (const check of list) {
    // eslint-disable-next-line no-await-in-loop
    if (!await runCheck(form, check, host)) return false;
  }
  return true;
}

/**
 * Forms outside a wizard: run the checks before the form submits (the source hooks them into its
 * Save the same way). Wizard steps are checked on Next instead.
 * @param {HTMLFormElement} form
 */
export function attachAddressChecks(form) {
  if (!prepareAddressChecks(form)) return;
  const scopes = [...new Set((checks.get(form) || [])
    .filter((check) => !check.scope.closest('.wizard')).map((check) => check.scope))];
  if (!scopes.length) return;
  let passed = false;
  form.addEventListener('submit', async (e) => {
    if (passed) { passed = false; return; }
    if (!form.checkValidity()) return; // the form's own validation reports first
    e.preventDefault();
    e.stopImmediatePropagation();
    // eslint-disable-next-line no-restricted-syntax
    for (const scope of scopes) {
      // eslint-disable-next-line no-await-in-loop
      if (!await checkAddresses(scope, null)) return;
    }
    passed = true;
    // later, not now: a submit started while this submit event is still being handled is
    // ignored by the browser (Save then did nothing when no pop-up was needed)
    setTimeout(() => form.requestSubmit(e.submitter?.isConnected ? e.submitter : undefined));
  }, true);
}
