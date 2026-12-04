/**
 * Date as three dropdowns (sheet Style `date-selects` on an editable date row) — the source's
 * v-form-date / v-date-input (migration-work/source-logic/forms-and-gates.md §3.8, clientlib-vue):
 * Month (month names, values 01–12) · Day (the days of that month) · Year (this year down to
 * 1900), each with a first "Select …" option and a visually hidden label; side by side, 22px
 * apart (one under the other below 768px).
 *
 * The date itself stays in the row's own input (`YYYY-MM-DD`, visually hidden), so everything
 * that reads it keeps working: Mandatory, `Min Age` (+ its message), rules such as
 * `age(dateOfBirth)`, the USTA request, prefill, `lock-if-filled` (the dropdowns follow its
 * read-only state) and the wizard's reset. A message about the date shows under the dropdowns.
 *
 * Wording: sheet column `Labels` (`month = …`, `day = …`, `year = …`); default the source's
 * "Select Month" / "Select Day" / "Select Year". Month names: the page language (Intl).
 */
const DEFAULT_LABELS = { month: 'Select Month', day: 'Select Day', year: 'Select Year' };
const START_YEAR = 1900; // source start-year

const labelsOf = (wrapper) => ({
  ...DEFAULT_LABELS,
  ...Object.fromEntries((wrapper.dataset.labels || '').split(/\n|\\n/)
    .map((line) => line.split('=').map((part) => part.trim()))
    .filter(([key, text]) => key && text)),
});

const pad = (n) => String(n).padStart(2, '0');

function option(value, text) {
  const o = document.createElement('option');
  o.value = value;
  o.textContent = text;
  return o;
}

function decorate(wrapper) {
  const input = wrapper.querySelector('input[type="date"]');
  if (!input || wrapper.querySelector('.date-selects-group')) return;
  const labels = labelsOf(wrapper);
  const lang = document.documentElement.lang || 'en';
  const monthName = new Intl.DateTimeFormat(lang, { month: 'long' });

  const group = document.createElement('div');
  group.className = 'date-selects-group';
  group.setAttribute('role', 'group');
  const fieldLabel = wrapper.querySelector(':scope > label');
  if (fieldLabel) {
    fieldLabel.id = fieldLabel.id || `${input.id}-label`;
    group.setAttribute('aria-labelledby', fieldLabel.id);
  }

  const make = (part) => {
    const id = `${input.id}-${part}`;
    const label = document.createElement('label');
    label.className = 'date-selects-label';
    label.htmlFor = id;
    label.textContent = labels[part];
    const select = document.createElement('select');
    select.id = id;
    select.className = `date-selects-${part}`;
    // the dropdowns are not form data: the date goes in the row's own input
    select.dataset.dateSelect = part;
    select.append(option('', labels[part]));
    const cell = document.createElement('div');
    cell.className = 'date-selects-cell';
    cell.append(label, select);
    group.append(cell);
    return select;
  };
  const month = make('month');
  const day = make('day');
  const year = make('year');
  for (let m = 1; m <= 12; m += 1) {
    month.append(option(pad(m), monthName.format(new Date(2000, m - 1, 1))));
  }
  // this year first, like the source
  for (let y = new Date().getFullYear(); y >= START_YEAR; y -= 1) {
    year.append(option(String(y), String(y)));
  }

  const fillDays = () => {
    const keep = day.value;
    // days of the chosen month (a leap year when no year is chosen yet, like 29 Feb)
    const count = new Date(Number(year.value) || 2000, Number(month.value) || 1, 0).getDate();
    day.replaceChildren(option('', labels.day));
    for (let d = 1; d <= count; d += 1) day.append(option(pad(d), String(d)));
    day.value = Number(keep) <= count ? keep : '';
  };
  fillDays();

  // the date → the dropdowns (load, prefill, reset)
  const show = () => {
    const [y, m, d] = (input.value || '').split('-');
    year.value = y && year.querySelector(`option[value="${y}"]`) ? y : '';
    month.value = m || '';
    fillDays();
    day.value = d || '';
  };
  // the dropdowns → the date (only a complete date counts)
  const update = () => {
    fillDays();
    const value = year.value && month.value && day.value
      ? `${year.value}-${month.value}-${day.value}` : '';
    if (value === input.value) return;
    input.value = value;
    input.dispatchEvent(new Event('input', { bubbles: true }));
    input.dispatchEvent(new Event('change', { bubbles: true }));
  };
  [month, day, year].forEach((select) => {
    select.addEventListener('change', (e) => {
      e.stopPropagation(); // the rule engine listens to the date, not to the dropdowns
      update();
    });
  });

  // read-only (Style `lock-if-filled` after a prefill, or the sheet): the dropdowns can't change
  const syncLock = () => {
    [month, day, year].forEach((select) => {
      select.disabled = input.readOnly || input.disabled;
    });
  };
  new MutationObserver(syncLock).observe(input, { attributes: true, attributeFilter: ['readonly', 'disabled'] });

  input.classList.add('date-selects-value');
  input.tabIndex = -1;
  input.setAttribute('aria-hidden', 'true');
  // a check that moves the focus to the date (Next, Save) lands on the first empty dropdown
  input.addEventListener('focus', () => ([month, day, year].find((s) => !s.value) || month).focus());
  // set from elsewhere (prefill, the wizard's reset): show it in the dropdowns
  input.addEventListener('change', () => { if (!group.contains(document.activeElement)) show(); });
  input.after(group);
  if (fieldLabel) fieldLabel.htmlFor = month.id;
  show();
  syncLock();
}

/**
 * @param {HTMLFormElement} form
 */
export default function decorateDateSelects(form) {
  form.querySelectorAll('.field-wrapper.date-selects').forEach(decorate);
}
