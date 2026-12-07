/**
 * Search fields — the source's `v-form-search` (school picker, School Partner search by name /
 * location) and `v-form-facility-search` + `v-form-facility` (linked facilities), on a text row
 * of the form sheet (migration-work/source-logic/forms-and-gates.md §3.13–3.14).
 *
 * Sheet columns on the text row:
 * - `Search`: `school` | `partner-name` | `partner-location` | `facility` (what it searches);
 * - `No Results Message`, `Change Label` (the picked item's Edit / Change button; for facilities
 *   the Remove button's name), `Item Lines` (one line per row, `{path}` from the result, e.g.
 *   `{name}` / `{facility.facilityName}` / `{distance} miles away`); Label / Placeholder as usual.
 *
 * Behaviour (source):
 * - searches after more than 2 characters, 300 ms after typing stops (1000 ms by location);
 *   Up / Down / Enter / Escape; the list loads the next page when scrolled to its end;
 * - school: needs the form's `state` (disabled until one is chosen; the search sends it); picking
 *   a school fills the hidden `schoolRegistry.id` (Team) or `schoolRegistry` (PE) row and the
 *   form's `address.*` fields from the school, hides the state, and shows the school with Edit;
 *   the document event `addSchool` (detail `{ id }`, sent after "Add a new school" is saved) looks
 *   the new school up and picks it;
 * - partner: fills the hidden `schoolPartnerId` row and hides the "Search by" choice until Change;
 *   by location, Google Places turns the text into latitude / longitude (places.js), 50 miles;
 * - facility: adds the facility to the hidden `facilities` row (API Type json, `[{ id }]`) and to
 *   the list under the field (no duplicates, Remove); the sheet's `account-empty` row in the same
 *   section shows while the list is empty.
 * - a required search is valid once something is picked.
 * Calls go through usta-api.js (sample answers on preview hosts until USTA sign-in, Phase 2).
 */
import ustaRequest, { canCallUsta, signedOutError, signInMessage } from '../../usta-api.js';
import openErrorModal from '../../error-modal.js';
import { buildApiRequests } from '../../api-request.js';
import { mappedError } from '../../submit.js';
import { checkValidation } from '../../util.js';
import sampleAnswer from './samples.js';

const KINDS = {
  school: {
    request: (term, page, form) => ['POST', '/v1/schools/search/byText', {
      text: term, state: form.querySelector('[name="state"]')?.value || '', pagination: { currentPage: page, pageSize: 10 },
    }],
    items: (r) => r?.data || [],
    lines: '{name}\n{address.address1}\n{address.city}, {address.state}, {address.zipcode}',
    id: (item) => item.id,
  },
  'partner-name': {
    request: (term, page) => ['POST', '/v1/school/partner/search/byName', { name: term, pagination: { currentPage: page, pageSize: 3 } }],
    items: (r) => r?.results || [],
    lines: '{name}\n{facility.facilityName}\n{facility.address.line1|facility.address.address1}, {facility.address.city}, {facility.address.state}, {facility.address.zip|facility.address.zipCode}',
    id: (item) => item.schoolPartnerId,
    delay: 300,
  },
  'partner-location': {
    request: async (term, page, form, wrapper) => {
      // signed out on a live host: no Google look-up either (its key is for the USTA search)
      if (!canCallUsta()) throw signedOutError();
      // the place is looked up once per typed text, then reused for the next pages
      if (wrapper.searchPlace?.text !== term) {
        const { default: lookUpPlace } = await import('./places.js');
        wrapper.searchPlace = { text: term, place: await lookUpPlace(term) };
      }
      const { place } = wrapper.searchPlace;
      if (!place) return null;
      return ['POST', '/v1/school/partner/search/byLocation', {
        distance: '50', latitude: place.latitude, longitude: place.longitude, pagination: { currentPage: page, pageSize: 3 },
      }];
    },
    items: (r) => r?.results || [],
    lines: '{name}\n{facility.facilityName}\n{distance} miles away',
    id: (item) => item.schoolPartnerId,
    delay: 1000,
  },
  facility: {
    // the source does not URL-encode the term; we do (a space or & would break the query)
    request: (term) => ['GET', `/v1/coach/facilities?search=${encodeURIComponent(term)}`],
    items: (r) => (Array.isArray(r) ? r : []),
    lines: '{name}\n{address.address1}, {address.city} {address.state}, {address.zipCode}',
    id: (item) => item.id,
    single: true, // one page
  },
};

const get = (obj, path) => path.split('.').reduce((node, key) => (node == null ? undefined : node[key]), obj);

/** `{a.b|a.c}` → the first value found */
function fill(template, item) {
  return template.replace(/\{([^}]+)\}/g, (_, paths) => {
    const value = paths.split('|').map((p) => get(item, p.trim())).find((v) => v !== undefined && v !== null && v !== '');
    return value === undefined ? '' : String(value);
  }).replace(/(,\s*)+$/g, '').replace(/^\s*,\s*/, '').trim();
}

const linesOf = (wrapper, kind, item) => (wrapper.dataset.itemLines || KINDS[kind].lines)
  .split(/\n|\\n/).map((line) => fill(line, item)).filter(Boolean);

function setField(form, name, value) {
  const control = form.querySelector(`[name="${name}"]`);
  if (!control || control.value === String(value ?? '')) return;
  control.value = value ?? '';
  control.dispatchEvent(new Event('input', { bubbles: true }));
  control.dispatchEvent(new Event('change', { bubbles: true }));
}

/** hide a field wrapper while a choice is shown (its controls are then not validated) */
function park(wrapper, parked) {
  if (!wrapper) return;
  wrapper.hidden = parked;
  wrapper.querySelectorAll('input, select, textarea').forEach((c) => { c.disabled = parked; });
}

let uid = 0;

function decorate(wrapper, form) {
  const kind = wrapper.dataset.search;
  const config = KINDS[kind];
  const input = wrapper.querySelector('input');
  if (!config || !input || wrapper.dataset.searchReady) return;
  wrapper.dataset.searchReady = 'true';
  wrapper.classList.add('form-search', `form-search-${kind}`);
  uid += 1;
  const listId = `form-search-${uid}`;
  input.setAttribute('role', 'combobox');
  input.setAttribute('aria-autocomplete', 'list');
  input.setAttribute('aria-expanded', 'false');
  input.setAttribute('aria-controls', listId);
  input.autocomplete = 'off';

  const panel = document.createElement('div');
  panel.className = 'form-search-results';
  panel.hidden = true;
  const list = document.createElement('ul');
  list.id = listId;
  list.setAttribute('role', 'listbox');
  list.setAttribute('aria-label', wrapper.querySelector('label')?.textContent.trim() || '');
  const status = document.createElement('p');
  status.className = 'form-search-status';
  status.setAttribute('role', 'status');
  panel.append(list, status);
  input.after(panel);

  const { required } = input;
  const requiredMessage = wrapper.dataset.requiredErrorMessage || 'Required field';
  let items = [];
  let page = 1;
  let totalPages = 1;
  let active = -1;
  let timer;
  let requestNo = 0;
  let loadingMore = false;
  // forget a pending search (typing stopped, or a result was picked)
  const cancel = () => { clearTimeout(timer); requestNo += 1; loadingMore = false; };

  const close = () => {
    panel.hidden = true;
    input.setAttribute('aria-expanded', 'false');
    input.removeAttribute('aria-activedescendant');
    active = -1;
  };

  const validate = (picked) => {
    if (!required) return;
    input.setCustomValidity(!picked && input.value.trim() ? requiredMessage : '');
  };

  const render = (append) => {
    if (!append) {
      list.replaceChildren();
      active = -1;
      input.removeAttribute('aria-activedescendant');
    }
    items.slice(list.children.length).forEach((item) => {
      const position = list.children.length; // its index in `items`
      const li = document.createElement('li');
      li.id = `${listId}-${position}`;
      li.setAttribute('role', 'option');
      li.setAttribute('aria-selected', 'false');
      li.dataset.index = String(position);
      linesOf(wrapper, kind, item).forEach((line) => {
        const span = document.createElement('span');
        span.textContent = line;
        li.append(span);
      });
      list.append(li);
    });
    status.textContent = items.length ? '' : (wrapper.dataset.noResults || '');
    status.hidden = !!items.length;
    panel.hidden = false;
    input.setAttribute('aria-expanded', 'true');
  };

  const search = async (append = false) => {
    const term = input.value.trim();
    if (term.length <= 2 || input.hidden) { cancel(); close(); return; }
    requestNo += 1;
    const mine = requestNo;
    const wanted = append ? page + 1 : 1;
    if (append) loadingMore = true;
    try {
      const call = await config.request(term, wanted, form, wrapper);
      const response = call ? await ustaRequest(call[0], call[1], call[2], sampleAnswer) : null;
      if (mine !== requestNo) return; // a newer search started, or a result was picked
      const found = config.items(response);
      page = wanted;
      totalPages = config.single ? 1 : (response?.pagination?.totalPages || 1);
      items = append ? [...items, ...found] : found;
      render(append);
    } catch (e) {
      if (mine !== requestNo) return;
      if (e?.signedOut) {
        // signed out on a live host: say so in the results panel (no USTA call was made)
        items = [];
        list.replaceChildren();
        status.textContent = await signInMessage();
        status.hidden = false;
        panel.hidden = false;
        input.setAttribute('aria-expanded', 'true');
        return;
      }
      close();
      openErrorModal(form); // source: the generic error modal
    } finally {
      if (mine === requestNo) loadingMore = false;
    }
  };

  const setActive = (next) => {
    const options = [...list.children];
    if (!options.length) return;
    active = (next + options.length) % options.length;
    options.forEach((o, i) => o.setAttribute('aria-selected', String(i === active)));
    input.setAttribute('aria-activedescendant', options[active].id);
    options[active].scrollIntoView({ block: 'nearest' });
  };

  // ---------------------------------------------------------------- picking
  const section = wrapper.parentElement;
  const picked = document.createElement('div');
  picked.className = 'form-search-picked';
  picked.hidden = true;
  wrapper.append(picked);

  const facilityList = document.createElement('ul');
  facilityList.className = 'form-search-facilities';
  const emptyRow = section?.querySelector(':scope > .account-empty');
  let facilities = [];
  if (kind === 'facility') wrapper.append(facilityList);

  const target = (...names) => names.map((n) => form.querySelector(`input[type="hidden"][name="${n}"]`)).find(Boolean);

  const renderFacilities = () => {
    facilityList.replaceChildren(...facilities.map((f) => {
      const li = document.createElement('li');
      li.className = 'form-search-linked';
      const text = document.createElement('div');
      const [name, ...rest] = linesOf(wrapper, kind, f);
      const strong = document.createElement('p');
      strong.className = 'form-search-linked-name';
      strong.textContent = name;
      text.append(strong, ...rest.map((line) => Object.assign(document.createElement('p'), { textContent: line })));
      const remove = document.createElement('button');
      remove.type = 'button';
      remove.className = 'form-search-remove';
      remove.setAttribute('aria-label', `${wrapper.dataset.changeLabel || 'Remove'} ${name}`);
      remove.addEventListener('click', () => {
        facilities = facilities.filter((x) => x.id !== f.id);
        renderFacilities();
        input.focus();
      });
      li.append(text, remove);
      return li;
    }));
    if (emptyRow) emptyRow.hidden = facilities.length > 0;
    const hidden = target('facilities');
    if (hidden) {
      // `[]` when none: sent as an empty list, so unlinking the last facility is saved
      hidden.value = JSON.stringify(facilities.map((f) => ({ id: f.id })));
      hidden.dispatchEvent(new Event('change', { bubbles: true }));
    }
  };

  const stateWrapper = form.querySelector('[name="state"]')?.closest('.field-wrapper');
  const searchByWrapper = form.querySelector('[name="partnerSearchBy"], [name$="_partnerSearchBy"]')?.closest('.field-wrapper');

  const showPicked = (item) => {
    const lines = linesOf(wrapper, kind, item);
    const box = document.createElement('div');
    box.className = 'form-search-picked-lines';
    box.append(...lines.map((line) => Object.assign(document.createElement('p'), { textContent: line })));
    const change = document.createElement('button');
    change.type = 'button';
    change.className = 'form-search-change';
    change.textContent = wrapper.dataset.changeLabel || 'Edit';
    picked.replaceChildren(box, change);
    picked.hidden = false;
    input.hidden = true;
    input.disabled = true;
    // eslint-disable-next-line no-use-before-define
    change.addEventListener('click', () => unpick());
  };

  // `prefilled`: shown from the edit page's record (api-load.js) — the record keeps its own
  // address (source: not copied when prefilling) and nothing takes the focus
  const pick = (item, prefilled = false) => {
    if (!item) return;
    cancel();
    close();
    if (kind === 'facility') {
      if (!facilities.some((f) => f.id === item.id)) facilities = [...facilities, item];
      input.value = '';
      renderFacilities();
      return;
    }
    const hidden = kind === 'school' ? target('schoolRegistry.id', 'schoolRegistry') : target('schoolPartnerId');
    if (hidden && !prefilled) {
      hidden.value = String(config.id(item));
      hidden.dispatchEvent(new Event('change', { bubbles: true }));
    }
    if (kind === 'school' && item.address && !prefilled) {
      // the school's address becomes the program's address (source address-element-name)
      const a = item.address;
      setField(form, 'address.address1', a.address1);
      setField(form, 'address.address2', a.address2);
      setField(form, 'address.city', a.city);
      setField(form, 'address.state', a.state);
      setField(form, 'address.zipcode', a.zipcode || a.zipCode);
    }
    if (kind === 'school') {
      // the search row only shows once a state is chosen: an edit page's record, or a school
      // added before any state was picked, gets the school's state
      const state = form.querySelector('[name="state"]');
      if (state && !state.value && item.address?.state) {
        state.value = item.address.state;
        state.dispatchEvent(new Event('change', { bubbles: true }));
      }
      park(stateWrapper, true);
    }
    if (kind.startsWith('partner')) park(searchByWrapper, true);
    input.value = linesOf(wrapper, kind, item)[0] || '';
    validate(true);
    showPicked(item);
    if (!prefilled) picked.querySelector('button')?.focus();
  };

  function unpick() {
    cancel();
    const hidden = kind === 'school' ? target('schoolRegistry.id', 'schoolRegistry') : target('schoolPartnerId');
    if (hidden) {
      hidden.value = '';
      hidden.dispatchEvent(new Event('change', { bubbles: true }));
    }
    if (kind === 'school') park(stateWrapper, false);
    if (kind.startsWith('partner')) park(searchByWrapper, false);
    picked.hidden = true;
    picked.replaceChildren();
    input.hidden = false;
    input.disabled = false;
    input.value = '';
    validate(false);
    input.focus();
  }

  // ---------------------------------------------------------------- events
  input.addEventListener('input', () => {
    validate(false);
    cancel();
    timer = setTimeout(() => search(false), config.delay || 300);
  });
  input.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowDown') { e.preventDefault(); if (panel.hidden) search(false); else setActive(active + 1); }
    if (e.key === 'ArrowUp') { e.preventDefault(); setActive(active - 1); }
    if (e.key === 'Enter' && !panel.hidden && active >= 0) { e.preventDefault(); pick(items[active]); }
    if (e.key === 'Escape' && !panel.hidden) { e.preventDefault(); close(); }
  });
  list.addEventListener('mousedown', (e) => e.preventDefault()); // keep focus in the field
  list.addEventListener('click', (e) => {
    const li = e.target.closest('li[role="option"]');
    if (li) pick(items[Number(li.dataset.index)]);
  });
  list.addEventListener('scroll', () => {
    if (loadingMore || page >= totalPages
      || list.scrollTop + list.clientHeight < list.scrollHeight - 8) return;
    search(true);
  });
  input.addEventListener('blur', () => setTimeout(close, 150));

  if (kind === 'school') {
    const state = form.querySelector('[name="state"]');
    const syncState = () => {
      if (!picked.hidden) return;
      input.disabled = !state?.value;
      close();
    };
    state?.addEventListener('change', syncState);
    syncState();
    // "Add a new school" saved → pick the new school (source filling event `addSchool`)
    form.addEventListener('addSchool', async (e) => {
      try {
        if (!e.detail?.id) return;
        const school = await ustaRequest('GET', `/v1/schools/${encodeURIComponent(e.detail.id)}`, null, sampleAnswer);
        if (!school) return;
        park(stateWrapper, false);
        pick({ ...school, id: e.detail.id });
      } catch { openErrorModal(form); }
    });
  }
  if (kind === 'facility') renderFacilities();

  // edit pages (api-load.js): show the record's school / partner / facilities, as the source's
  // prepopulation (`GET /schools/{schoolRegistry.id}`, `/profile/me/school-partner/{id}`)
  form.addEventListener('api:loaded', (e) => e.detail.pending.push((async () => {
    try {
      if (kind === 'facility') {
        const linked = target('facilities')?.value;
        facilities = linked ? [].concat(JSON.parse(linked)) : [];
        renderFacilities();
        return;
      }
      // the PE record names its partner as `partner.id` (source prepopulation
      // `/profile/me/school-partner/{partner.id}`; stage spec `partners[]`), FG-33
      const { record = {} } = e.detail;
      const partnerId = record.partner?.id ?? record.partners?.[0]?.id ?? record.schoolPartnerId;
      const id = kind === 'school' ? target('schoolRegistry.id', 'schoolRegistry')?.value
        : (partnerId ?? target('schoolPartnerId')?.value);
      if (!id) return;
      // the partner picker shown for this record: by name (the location one stays parked)
      if (kind === 'partner-location') return;
      const path = `${kind === 'school' ? '/v1/schools' : '/v1/profile/me/school-partner'}/${encodeURIComponent(id)}`;
      const item = await ustaRequest('GET', path, null, sampleAnswer);
      if (item) pick(item, true);
    } catch {
      const { loadErrorText } = await import('../../error-modal.js');
      openErrorModal(form, await loadErrorText());
    }
  })()));
}

/**
 * "Save School and Continue" (button row Style `search-add-school` in the "Add a new school"
 * section) — the source's separate add-school form: the section's fields are checked (and its
 * address verified), its own request (`POST /v1/schools/registry`, the section's `api.request`
 * row) is sent, then the new school is picked in the search (`addSchool`), the section is
 * closed (its toggle unticked) and cleared. A 50002 answer shows the sheet's Error Map text.
 */
function decorateAddSchool(form) {
  const button = form.querySelector('.search-add-school button');
  const section = button?.closest('fieldset');
  if (!section) return;
  button.addEventListener('click', async () => {
    const controls = [...section.querySelectorAll('input, select, textarea')]
      .filter((c) => !c.disabled && c.type !== 'hidden' && !c.closest('[data-visible="false"]'));
    controls.forEach((c) => checkValidation(c));
    const invalid = controls.find((c) => !c.validity.valid);
    if (invalid) { invalid.focus(); return; }
    // the section's address check (its row was taken out of the page when the form loaded:
    // checkAddresses knows the checks in `section`, and passes when there are none)
    const { checkAddresses } = await import('../wizard/address-check.js');
    if (!await checkAddresses(section, null)) return;
    const [request] = buildApiRequests(section, form).filter((r) => r.path.includes('/schools/registry'));
    if (!request) return;
    button.disabled = true;
    try {
      const created = await ustaRequest(request.method, request.path, request.body, sampleAnswer);
      form.dispatchEvent(new CustomEvent('addSchool', { detail: { id: created?.id } }));
      const toggle = form.querySelector('input[name="addNewSchool"]');
      if (toggle?.checked) toggle.click();
      controls.forEach((c) => {
        if (c.type === 'radio' || c.type === 'checkbox') c.checked = false;
        else if (!c.readOnly) c.value = '';
      });
    } catch (e) {
      openErrorModal(form, e?.signedOut ? await signInMessage() : mappedError(e, form));
    } finally {
      button.disabled = false;
    }
  });
}

/**
 * @param {HTMLFormElement} form
 */
export default function decorateSearches(form) {
  form.querySelectorAll('.field-wrapper[data-search]').forEach((wrapper) => decorate(wrapper, form));
  decorateAddSchool(form);
}
