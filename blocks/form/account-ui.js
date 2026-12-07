/**
 * Account-form pieces of the source's Settings page (account.html), by sheet row Style:
 * - `account-date-split` on a read-only date row: the source v-form-date — Month / Day / Year in
 *   three read-only boxes (the date itself stays in the original field, hidden, for the form).
 * - `field-tooltip` on a field with a Description: the source v-tooltip — an (i) button after
 *   the label opens the help text in a white bubble (× / Escape / a click elsewhere closes it).
 *   The text still describes the field (aria-describedby).
 * - `account-link-row` plain-text rows: their buttons open usta.com in a new tab (source).
 */

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August',
  'September', 'October', 'November', 'December'];

function splitDate(wrapper) {
  const input = wrapper.querySelector('input');
  if (!input || wrapper.querySelector('.account-date-parts')) return;
  const render = () => {
    const [y, m, d] = String(input.value || '').split('-').map(Number);
    return [
      ['Month', m ? MONTHS[m - 1] : ''],
      ['Day', d ? String(d) : ''],
      ['Year', y ? String(y) : ''],
    ];
  };
  const label = wrapper.querySelector('label');
  const parts = document.createElement('div');
  parts.className = 'account-date-parts';
  parts.setAttribute('role', 'group');
  if (label) {
    label.id = label.id || `${input.id}-label`;
    parts.setAttribute('aria-labelledby', label.id);
    label.removeAttribute('for'); // the label now names the group of three boxes
  }
  const boxes = render().map(([name, value]) => {
    const box = document.createElement('input');
    box.type = 'text';
    box.readOnly = true;
    box.tabIndex = 0;
    box.value = value;
    box.setAttribute('aria-label', name);
    return box;
  });
  input.after(parts);
  input.type = 'hidden';
  // inside the group: a field whose direct child is a hidden input is itself hidden (form.css)
  parts.append(input, ...boxes);
  // prefilled later (Phase 2): keep the boxes in step
  input.addEventListener('change', () => render().forEach(([, value], i) => { boxes[i].value = value; }));
}

const INFO_ICON = '<svg viewBox="0 0 20 20" fill="none" aria-hidden="true" focusable="false"><circle cx="10" cy="10" r="9" stroke="currentColor" stroke-width="1.5"/><path d="M10 9v5" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/><circle cx="10" cy="6.2" r="1" fill="currentColor"/></svg>';

let openBubble = null;
const closeOpen = (focusButton = false) => {
  if (!openBubble) return;
  const { bubble, button } = openBubble;
  bubble.hidden = true;
  button.setAttribute('aria-expanded', 'false');
  if (focusButton) button.focus();
  openBubble = null;
};

function addTooltip(wrapper) {
  const label = wrapper.querySelector(':scope > label.field-label');
  const help = wrapper.querySelector(':scope > .field-description');
  if (!label || !help || wrapper.querySelector('.field-tooltip-button')) return;
  // the label stays where it is (its styles, the required *); the (i) button follows it
  const tip = document.createElement('span');
  tip.className = 'field-tooltip-anchor';
  label.after(tip);

  const bubble = document.createElement('div');
  bubble.className = 'field-tooltip-bubble';
  bubble.id = `${help.id || `${wrapper.dataset.id}-help`}-bubble`;
  // the help moves into the bubble under its own id: the field's error message (util.js
  // updateOrCreateInvalidMsg) takes the original `…-description` id, so the two never share one
  // and a screen reader reads the error, then the help
  if (help.id) {
    const oldId = help.id;
    help.id = `${oldId}-tip`;
    wrapper.querySelectorAll('[aria-describedby]').forEach((control) => {
      const ids = control.getAttribute('aria-describedby').split(/\s+/)
        .map((id) => (id === oldId ? help.id : id));
      control.setAttribute('aria-describedby', ids.join(' '));
    });
  }
  bubble.hidden = true;
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'field-tooltip-button';
  button.setAttribute('aria-expanded', 'false');
  button.setAttribute('aria-controls', bubble.id);
  button.setAttribute('aria-label', `More information: ${label.textContent.trim()}`);
  button.innerHTML = INFO_ICON;
  const close = document.createElement('button');
  close.type = 'button';
  close.className = 'field-tooltip-close';
  close.setAttribute('aria-label', 'Close');
  close.textContent = '×';
  bubble.append(help, close);
  tip.append(button, bubble);
  // the help now lives in the bubble: a later check of the field must not put it back under the
  // field (util.js updateOrCreateInvalidMsg restores `data-description` when a field is valid)
  delete wrapper.dataset.description;

  button.addEventListener('click', (e) => {
    e.stopPropagation();
    const isOpen = openBubble?.bubble === bubble;
    closeOpen();
    if (isOpen) return;
    bubble.hidden = false;
    button.setAttribute('aria-expanded', 'true');
    openBubble = { bubble, button };
  });
  close.addEventListener('click', (e) => { e.stopPropagation(); closeOpen(true); });
  bubble.addEventListener('click', (e) => e.stopPropagation());
}

const valueOf = (form, name) => form.querySelector(`[name="${name}"]`)?.value || '';
const isTrue = (form, name) => String(valueOf(form, name)) === 'true';

/**
 * Edit Profile, Profile visibility (source v-form-profile-visibility + v-form-listing-eligibility):
 * - the switch (`account-directory-toggle`, `isPublic`) only works for a coach who is 18+, Safe
 *   Play approved and has a linked facility (`userIsUnder18`, `userIsSafePlayApproved`,
 *   `facilities`); otherwise it is disabled and switched off (the "off" is saved with the form);
 * - the switch + its status lines and the "Listing eligibility" title + chips become two columns
 *   (side by side from 1280px, as on the source), the chips grouped: met (green) then missing.
 */
function profileVisibility(form) {
  const toggle = form.querySelector('.account-directory-toggle input[type="checkbox"]');
  const title = form.querySelector('.field-wrapper.account-eligibility-title');
  if (title) {
    const group = document.createElement('div');
    group.className = 'account-eligibility-group';
    const met = document.createElement('div');
    met.className = 'account-eligibility-chips account-eligibility-met';
    const missing = document.createElement('div');
    missing.className = 'account-eligibility-chips account-eligibility-missing';
    title.before(group);
    met.append(...form.querySelectorAll('.account-eligibility-chip.account-chip-met'));
    missing.append(...form.querySelectorAll('.account-eligibility-chip.account-chip-missing'));
    group.append(title, met, missing);
    const visibility = toggle?.closest('.field-wrapper');
    if (visibility) {
      const left = document.createElement('div');
      left.className = 'account-visibility-group';
      visibility.before(left);
      left.append(visibility, ...form.querySelectorAll('.field-wrapper.account-status'));
    }
  }
  if (!toggle) return;
  const hasFacility = () => {
    try { return [].concat(JSON.parse(valueOf(form, 'facilities') || '[]')).length > 0; } catch { return false; }
  };
  // locked with aria-disabled, not `disabled`: a disabled control is left out of the save, and
  // the forced "off" must be saved (source)
  let locked = false;
  toggle.addEventListener('click', (e) => { if (locked) e.preventDefault(); });
  const update = () => {
    const eligible = !isTrue(form, 'userIsUnder18') && isTrue(form, 'userIsSafePlayApproved')
      && hasFacility();
    locked = !eligible;
    toggle.setAttribute('aria-disabled', String(locked));
    toggle.closest('.field-wrapper').classList.toggle('account-toggle-locked', locked);
    if (!eligible && toggle.checked) {
      toggle.checked = false;
      toggle.dispatchEvent(new Event('change', { bubbles: true }));
    }
  };
  ['userIsUnder18', 'userIsSafePlayApproved', 'facilities'].forEach((name) => {
    form.querySelector(`[name="${name}"]`)?.addEventListener('change', update);
  });
  toggle.addEventListener('change', () => window.dispatchEvent(
    new CustomEvent('profileVisibility:changed', { detail: { isPublic: toggle.checked } }),
  ));
  update();
}

/**
 * RSPA / PTR member numbers (Style `pro-number`, source v-form-pro-number): USTA's check of the
 * number (`<n>.status` VALID / INVALID / PENDING, `<n>.certificationType`) as white pills beside
 * the field; typing a new number turns it into "Pending" (USTA checks it after Save). The
 * `pro-number-baseline-note` row's text (shown by its rule for Baseline members) appears under
 * each field that has a number.
 */
function proNumbers(form) {
  const note = form.querySelector('.field-wrapper.pro-number-baseline-note');
  form.querySelectorAll('.field-wrapper.pro-number').forEach((wrapper) => {
    const input = wrapper.querySelector('input');
    if (!input) return;
    const prefix = input.name.replace(/\.number$/, '');
    const status = form.querySelector(`[name="${prefix}.status"]`);
    const type = form.querySelector(`[name="${prefix}.certificationType"]`);
    const labels = Object.fromEntries((wrapper.dataset.labels || '').split(/\n|\\n/)
      .map((line) => line.split(/=(.*)/s).map((part) => part.trim()))
      .filter(([key]) => key));
    const pills = document.createElement('div');
    pills.className = 'pro-number-statuses';
    pills.setAttribute('aria-live', 'polite');
    const credit = document.createElement('p');
    credit.className = 'pro-number-credit';
    credit.textContent = note?.textContent.trim() || '';
    wrapper.append(pills, credit);
    const render = () => {
      const s = (status?.value || '').toUpperCase();
      const lines = [];
      if (s === 'VALID') {
        lines.push(labels.valid);
        // the label ends with ": " in the sheet; trimmed cells lose the space, so add it back
        if (type?.value) lines.push(`${labels.certificationType || ''} ${type.value}`.trim());
      } else if (s === 'INVALID') lines.push(labels.invalid);
      else if (s === 'PENDING') lines.push(labels.pending);
      pills.replaceChildren(...lines.filter(Boolean).map((text) => {
        const pill = document.createElement('span');
        pill.className = 'pro-number-status';
        pill.textContent = text;
        return pill;
      }));
      credit.hidden = !input.value.trim() || !note || note.dataset.visible === 'false';
    };
    // source: an edited number is "Pending" until USTA checks it; a cleared one has no status
    input.addEventListener('input', () => {
      if (status) status.value = input.value.trim() ? 'PENDING' : '';
      if (type) type.value = '';
      render();
    });
    input.addEventListener('pro-number:render', render);
    // prefill (Phase 2) fills the status after this
    status?.addEventListener('change', render);
    render();
  });
  if (note) {
    note.classList.add('pro-number-note-source');
    // its rule may run after this: follow its visibility
    new MutationObserver(() => form.querySelectorAll('.field-wrapper.pro-number input')
      .forEach((i) => i.dispatchEvent(new Event('pro-number:render'))))
      .observe(note, { attributes: true, attributeFilter: ['data-visible'] });
  }
}

/**
 * @param {HTMLFormElement} form
 */
export default function decorateAccountUI(form) {
  profileVisibility(form);
  proNumbers(form);
  form.querySelectorAll('.field-wrapper.account-date-split').forEach(splitDate);
  form.querySelectorAll('.field-wrapper.field-tooltip').forEach(addTooltip);
  form.querySelectorAll('.account-link-row a[href^="http"]').forEach((a) => {
    a.target = '_blank';
    a.rel = 'noopener';
  });
  if (form.querySelector('.field-tooltip-button')) {
    document.addEventListener('click', () => closeOpen());
    form.addEventListener('keydown', (e) => { if (e.key === 'Escape' && openBubble) closeOpen(true); });
  }
}
