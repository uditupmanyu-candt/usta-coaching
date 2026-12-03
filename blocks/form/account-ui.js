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

/**
 * @param {HTMLFormElement} form
 */
export default function decorateAccountUI(form) {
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
