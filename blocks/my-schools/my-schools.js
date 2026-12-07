/**
 * My Schools lists — the source's `v-my-schools` (clientlib-vue, read 2026-12-04): the coach's
 * PE classes, School Teams, the School Partner invitations received, and the invitations a PE
 * teacher sent, each as cards with a filter, Edit / Remove, and Accept / Decline / Cancel.
 *
 * Variant = the list: `My Schools (pe)`, `(teams)`, `(partners-invitations)`, `(pe-invitations)`.
 * Rows (key | value), all optional except where noted:
 *   Title          the list heading (h2 / h3 as authored)
 *   Description    rich text under the heading
 *   Add            link: the "New …" button and its page (pe / teams)
 *   Edit           link: the Edit button; `{id}` in the href is the card's id (pe / teams)
 *   Renew          link: the Renew button on an expired card, `{id}` as for Edit
 *   Renew Note     text beside Renew
 *   No Items       the empty-list text (also shown when the filter leaves nothing)
 *   Filters        one `value = label` line per option (all / active / expired, or all /
 *                  PENDING / ACCEPTED / CANCELED / DECLINED); the first is selected
 *   Labels         one `key = text` line each: the card labels (role, section, chips,
 *                  participants, noCut, noCutDescription, yes, no, address, city, state, zip,
 *                  name, email, phone, partnerDetails, safePlayExpiration), the buttons (remove,
 *                  accept, decline, removePartner, cancel), the status pills (active, expired,
 *                  PENDING, ACCEPTED, CANCELED, DECLINED) and `filter` (the select's name)
 *   Remove Pop-up / Accept Pop-up / Cancel Pop-up
 *                  three lines: the question, the confirm button, the cancel button (the
 *                  school or partner name is shown under the question)
 *   Safe Play Icon image: the badge on a Safe Play approved partner (pe-invitations)
 *
 * Data: the USTA APIs through blocks/form/usta-api.js (preview hosts: samples.js; aem.live
 * signed out: no call, the "please sign in" text). Remove = DELETE (pe / teams); invitation
 * answers = POST …/invitation/{id}/action { actionType: ACCEPT | DECLINE | REMOVE | CANCEL }.
 */
import { loadCSS, toClassName } from '../../scripts/aem.js';
import ustaRequest, { signInMessage } from '../form/usta-api.js';
import mySchoolsSample from './samples.js';

const TYPES = {
  pe: {
    list: '/v1/school/me/programs/schools/pe',
    remove: '/v1/school/me/programs/schools/pe/{id}',
    references: { ROLE: '/v1/school/pe/role', SEASON: '/v1/school/pe/season' },
  },
  teams: {
    list: '/v1/school/me/team/program',
    remove: '/v1/school/me/team/program/{id}',
    references: {
      GENDER: '/v1/school/team/gender',
      LEVEL: '/v1/school/team/level',
      ROLE: '/v1/school/team/role',
      SEASON: '/v1/school/team/season',
    },
  },
  'partners-invitations': {
    list: '/v1/profile/me/school-partner/invitation',
    action: '/v1/profile/me/school-partner/invitation/{id}/action',
  },
  'pe-invitations': {
    list: '/v1/profile/me/pe-teacher/invitation',
    action: '/v1/profile/me/pe-teacher/invitation/{id}/action',
  },
};

// invitation answers → the status the card shows next (source updateCardStatus)
const NEXT_STATUS = {
  ACCEPT: 'ACCEPTED', DECLINE: 'DECLINED', REMOVE: 'CANCELED', CANCEL: 'CANCELED',
};

let uid = 0;

const api = (method, path, body) => ustaRequest(method, path, body, mySchoolsSample);

/** the lines of a cell (paragraphs, else line breaks) */
function lines(cell) {
  if (!cell) return [];
  const paras = [...cell.querySelectorAll('p')].map((p) => p.textContent.trim()).filter(Boolean);
  if (paras.length) return paras;
  return cell.innerHTML.split(/<br\s*\/?>/i).map((html) => {
    const div = document.createElement('div');
    div.innerHTML = html;
    return div.textContent.trim();
  }).filter(Boolean);
}

/** `key = text` lines of a cell */
function pairs(cell) {
  return lines(cell).map((line) => {
    const at = line.indexOf('=');
    return at > 0 ? [line.slice(0, at).trim(), line.slice(at + 1).trim()] : null;
  }).filter(Boolean);
}

function readConfig(block) {
  const config = {};
  [...block.children].forEach((row) => {
    const [keyCell, valueCell] = row.children;
    if (!keyCell || !valueCell) return;
    config[toClassName(keyCell.textContent)] = valueCell;
  });
  return config;
}

const link = (cell) => {
  const a = cell?.querySelector('a[href]');
  if (!a) return null;
  // DA may encode the `{id}` placeholder
  return { label: a.textContent.trim(), href: a.getAttribute('href').replace(/%7Bid%7D/gi, '{id}') };
};

const withId = (href, id) => href.replace('{id}', encodeURIComponent(id));

/** 'YYYY-MM-DD…' → its year (no time-zone shift) */
const yearOf = (date) => Number(String(date || '').slice(0, 4)) || null;

/** the source's year line: "2026-2029" */
function years(start, end) {
  const a = yearOf(start);
  const b = yearOf(end);
  return a && b ? `${a}-${b}` : '';
}

/** 'YYYY-MM-DD' → 'MM/DD/YYYY' */
function usDate(date) {
  const m = String(date || '').match(/^(\d{4})-(\d{2})-(\d{2})/);
  return m ? `${m[2]}/${m[3]}/${m[1]}` : '';
}

/** a US phone as (xxx) xxx-xxxx; other values as given (source getValidUsMobilePhone) */
function usPhone(value) {
  const digits = String(value || '').replace(/\D/g, '').replace(/^1(?=\d{10}$)/, '');
  return digits.length === 10 ? `(${digits.slice(0, 3)}) ${digits.slice(3, 6)}-${digits.slice(6)}` : String(value || '');
}

/** source addIsActiveProperty: the end date is after today (by day, local calendar) */
function isActive(item) {
  const now = new Date();
  const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  return String(item.endDate || '').slice(0, 10) > today;
}

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined && text !== null) node.textContent = text;
  return node;
}

/** a "LABEL • value" line (value: text or nodes) */
function property(label, ...values) {
  const row = el('div', 'my-schools-property');
  row.append(el('span', 'my-schools-property-name', label), el('span', 'my-schools-property-separator'));
  values.forEach((value) => row.append(typeof value === 'string' ? el('span', 'my-schools-property-value', value) : value));
  return row;
}

const chip = (text) => el('span', 'my-schools-chip', text);

function button(label, onClick, primary = false, prefix = 'my-schools') {
  const b = el('button', `${prefix}-button ${prefix}-${primary ? 'primary' : 'link'}`, label);
  b.type = 'button';
  b.addEventListener('click', onClick);
  return b;
}

function linkButton(label, href) {
  const a = el('a', 'my-schools-button my-schools-primary', label);
  a.href = href;
  return a;
}

/** the confirm pop-up (source v-modal: question, the school / partner name, two buttons) */
function confirm(texts, name) {
  const [question, yes, no] = texts;
  return new Promise((resolve) => {
    uid += 1;
    const dialog = el('dialog', 'my-schools-modal');
    dialog.setAttribute('aria-labelledby', `my-schools-modal-${uid}`);
    const title = el('h2', 'my-schools-modal-title', question);
    title.id = `my-schools-modal-${uid}`;
    dialog.append(title);
    if (name) dialog.append(el('p', 'my-schools-modal-subtitle', name));
    const actions = el('div', 'my-schools-modal-actions');
    let answer = false;
    const ok = button(yes || 'OK', () => { answer = true; dialog.close(); }, true, 'my-schools-modal');
    actions.append(ok, button(no || 'Cancel', () => dialog.close(), false, 'my-schools-modal'));
    dialog.append(actions);
    dialog.addEventListener('close', () => {
      dialog.remove();
      resolve(answer);
    });
    document.body.append(dialog);
    dialog.showModal();
    ok.focus();
  });
}

/** the source's error pop-up; `onLoad`: a failed list GET (source showErrorModalOnGet text) */
async function showError(block, onLoad = false) {
  const { default: openErrorModal, loadErrorText } = await import('../form/error-modal.js');
  loadCSS(`${window.hlx?.codeBasePath || ''}/blocks/form/error-modal.css`);
  openErrorModal(block.querySelector('.my-schools-list') || block, onLoad ? await loadErrorText() : '');
}

export default async function decorate(block) {
  const type = Object.keys(TYPES).find((t) => block.classList.contains(t)) || 'pe';
  const spec = TYPES[type];
  const config = readConfig(block);
  const labels = Object.fromEntries(pairs(config.labels));
  const label = (key, fallback = '') => labels[key] ?? fallback;
  const filters = pairs(config.filters);
  const add = link(config.add);
  const edit = link(config.edit);
  const renew = link(config.renew);
  const renewNote = config['renew-note']?.textContent.trim() || '';
  const noItems = config['no-items']?.textContent.trim() || '';
  const icon = config['safe-play-icon']?.querySelector('picture, img');
  const popups = {
    remove: lines(config['remove-pop-up']),
    accept: lines(config['accept-pop-up']),
    cancel: lines(config['cancel-pop-up']),
  };

  uid += 1;
  const titleId = `my-schools-title-${uid}`;
  const header = el('div', 'my-schools-header');
  const bar = el('div', 'my-schools-bar');
  const heading = config.title?.querySelector('h1, h2, h3, h4, h5, h6')
    || el('h2', '', config.title?.textContent.trim() || '');
  heading.classList.add('my-schools-title');
  heading.id = titleId;
  // the card names are one level under the list heading
  const nameTag = `h${Math.min(6, Number(heading.tagName.slice(1)) + 1)}`;
  bar.append(heading);
  if (add && (type === 'pe' || type === 'teams')) {
    const a = linkButton(add.label, add.href);
    a.classList.add('my-schools-add');
    bar.append(a);
  }
  let select;
  if (filters.length) {
    const wrap = el('div', 'my-schools-filter');
    select = el('select');
    select.id = `my-schools-filter-${uid}`;
    const name = el('label', 'my-schools-sr-only', label('filter', 'Filter the list'));
    name.htmlFor = select.id;
    filters.forEach(([value, text]) => {
      const option = el('option', '', text);
      option.value = value;
      select.append(option);
    });
    wrap.append(name, select);
    wrap.hidden = true;
    bar.append(wrap);
  }
  header.append(bar);
  if (config.description) {
    const description = el('div', 'my-schools-description');
    description.append(...config.description.childNodes);
    header.append(description);
  }
  const listArea = el('div', 'my-schools-list');
  listArea.setAttribute('aria-live', 'polite');
  block.replaceChildren(header, listArea);

  let items = [];
  let references = {};
  const ref = (name, code) => references[name]?.[code] || code || '';

  const status = (text, value, partner = false) => {
    const pill = el('span', `my-schools-status${partner ? ' my-schools-status-partner' : ''}`, text);
    pill.dataset.status = value;
    return pill;
  };

  // invitation answer (source updateInviteStatus): POST, then the card's new status
  async function answer(item, actionType) {
    try {
      await api('POST', withId(spec.action, item.id), { actionType });
      item.status = NEXT_STATUS[actionType];
      // eslint-disable-next-line no-use-before-define
      render();
    } catch {
      showError(block);
    }
  }

  async function removeProgram(item) {
    try {
      await api('DELETE', withId(spec.remove, item.id));
      items = items.filter((other) => other !== item);
      // eslint-disable-next-line no-use-before-define
      render();
    } catch {
      showError(block);
    }
  }

  function programCard(item) {
    const card = el('div', 'my-schools-card');
    const active = isActive(item);
    const year = years(item.startDate, item.endDate);
    if (year) card.append(el('div', 'my-schools-year', year));
    const school = item.schoolRegistry || {};
    if (school.name) {
      const head = el('div', 'my-schools-heading');
      head.append(el(nameTag, 'my-schools-name', school.name), status(label(active ? 'active' : 'expired', active ? 'active' : 'expired'), active ? 'active' : 'expired'));
      card.append(head);
    }
    const role = ref('ROLE', item.role || item.schoolPeRole);
    if (label('role') && role) card.append(property(label('role'), role));
    if (label('chips')) {
      const chips = type === 'pe'
        ? (item.seasons || []).filter((s) => s.isSelected !== false).map((s) => ref('SEASON', s.code))
        : [ref('GENDER', item.gender), ref('LEVEL', item.level), ref('SEASON', item.season)];
      if (item.participantCount !== undefined && item.participantCount !== null) {
        chips.push(`${item.participantCount} ${label('participants')}`.trim());
      }
      card.append(property(label('chips'), ...chips.filter(Boolean).map(chip)));
    }
    if (label('section') && school.section) card.append(property(label('section'), school.section));
    if (type === 'teams' && label('noCut') && typeof item.isNoCut === 'boolean') {
      const row = property(label('noCut'), item.isNoCut ? label('yes', 'yes') : label('no', 'no'));
      if (label('noCutDescription')) {
        row.classList.add('my-schools-property-described');
        row.append(el('span', 'my-schools-property-description', label('noCutDescription')));
      }
      card.append(row);
    }
    const buttons = el('div', 'my-schools-buttons');
    if (active) {
      if (edit) buttons.append(linkButton(edit.label, withId(edit.href, item.id)));
      if (label('remove')) {
        buttons.append(button(label('remove'), async () => {
          if (await confirm(popups.remove, school.name)) removeProgram(item);
        }));
      }
    } else if (renew) {
      buttons.append(linkButton(renew.label, withId(renew.href, item.id)));
      if (renewNote) buttons.append(el('p', 'my-schools-buttons-note', renewNote));
    }
    if (buttons.children.length) card.append(buttons);
    return card;
  }

  function receivedCard(item) {
    const card = el('div', 'my-schools-card');
    if (item.status) card.append(status(label(item.status, item.status), item.status, true));
    const year = years(item.programStartDate, item.programEndDate);
    if (year) card.append(el('div', 'my-schools-year', year));
    const school = item.school || {};
    const address = school.address || {};
    if (school.name) {
      const head = el('div', 'my-schools-heading');
      head.append(el(nameTag, 'my-schools-name', school.name));
      card.append(head);
    }
    if (label('address') && address.address1) card.append(property(label('address'), address.address1));
    if (label('city') && address.city) {
      const row = el('div', 'my-schools-address');
      row.append(
        property(label('city'), address.city),
        property(label('state'), address.state || ''),
        property(label('zip'), address.zipcode || address.zip || ''),
      );
      card.append(row);
    }
    const teacher = item.teacher || {};
    const name = teacher.firstName && teacher.lastName ? `${teacher.firstName} ${teacher.lastName}` : '';
    if (label('name') && name) card.append(property(label('name'), name));
    if (label('email') && teacher.email) card.append(property(label('email'), teacher.email));
    const phone = usPhone(teacher.phoneNumber);
    if (label('phone') && phone) card.append(property(label('phone'), phone));
    const buttons = el('div', 'my-schools-buttons');
    if (item.status === 'PENDING') {
      buttons.append(
        button(label('accept', 'Accept'), async () => {
          if (await confirm(popups.accept, school.name)) answer(item, 'ACCEPT');
        }, true),
        button(label('decline', 'Decline'), () => answer(item, 'DECLINE')),
      );
    } else if (item.status === 'ACCEPTED') {
      buttons.append(button(label('removePartner', 'Remove Partner'), async () => {
        if (await confirm(popups.remove, school.name)) answer(item, 'REMOVE');
      }, true));
    }
    if (buttons.children.length) card.append(buttons);
    return card;
  }

  function sentCard(item) {
    const card = el('div', 'my-schools-card');
    if (item.status) card.append(status(label(item.status, item.status), item.status, true));
    const partner = item.schoolPartner || {};
    if (icon && partner.safePlayStatus === 'APPROVED') {
      const badge = icon.cloneNode(true);
      badge.classList.add('my-schools-safe-play');
      card.append(badge);
    }
    const year = years(item.programStartDate, item.programEndDate);
    if (year) card.append(el('div', 'my-schools-year', year));
    if (item.schoolName) {
      const head = el('div', 'my-schools-heading');
      head.append(el(nameTag, 'my-schools-name', item.schoolName));
      card.append(head);
    }
    if (label('partnerDetails')) {
      const row = el('div', 'my-schools-property');
      row.append(el('span', 'my-schools-property-name', label('partnerDetails')));
      card.append(row);
    }
    const name = partner.firstName && partner.lastName ? `${partner.firstName} ${partner.lastName}` : '';
    if (label('name') && name) card.append(property(label('name'), name));
    if (label('email') && partner.email) card.append(property(label('email'), partner.email));
    const phone = usPhone(partner.phoneNumber);
    if (label('phone') && phone) card.append(property(label('phone'), phone));
    const expires = usDate(partner.safePlayExpirationDate);
    if (label('safePlayExpiration') && expires) card.append(property(label('safePlayExpiration'), expires));
    const buttons = el('div', 'my-schools-buttons');
    if (item.status === 'PENDING') {
      buttons.append(button(label('cancel', 'Cancel'), async () => {
        if (await confirm(popups.cancel, name)) answer(item, 'CANCEL');
      }, true));
    } else if (item.status === 'ACCEPTED') {
      buttons.append(button(label('remove', 'Remove'), async () => {
        if (await confirm(popups.remove, name)) answer(item, 'REMOVE');
      }, true));
    }
    if (buttons.children.length) card.append(buttons);
    return card;
  }

  const cardFor = {
    pe: programCard,
    teams: programCard,
    'partners-invitations': receivedCard,
    'pe-invitations': sentCard,
  }[type];

  function render() {
    const choice = select?.value || 'all';
    const shown = items.filter((item) => {
      if (choice === 'all') return true;
      if (choice === 'active') return isActive(item);
      if (choice === 'expired') return !isActive(item);
      return item.status === choice;
    });
    if (select) select.parentElement.hidden = !items.length;
    if (!shown.length) {
      listArea.replaceChildren(el('p', 'my-schools-empty', noItems));
      return;
    }
    const ul = el('ul', 'my-schools-items');
    ul.setAttribute('aria-labelledby', titleId);
    shown.forEach((item) => {
      const li = el('li', 'my-schools-item');
      li.append(cardFor(item));
      ul.append(li);
    });
    listArea.replaceChildren(ul);
  }

  select?.addEventListener('change', render);

  try {
    const [answerList, refs] = await Promise.all([
      api('GET', `${spec.list}?pageSize=100`),
      // reference names (code → name); a failed list keeps the codes
      Promise.all(Object.entries(spec.references || {}).map(([name, path]) => api('GET', path)
        .then((resp) => [name, Object.fromEntries((resp?.data || []).map((r) => [r.code, r.name]))])
        .catch(() => [name, {}]))),
    ]);
    items = Array.isArray(answerList?.data) ? answerList.data : [];
    references = Object.fromEntries(refs);
    render();
  } catch (error) {
    if (error?.signedOut) {
      listArea.replaceChildren(el('p', 'my-schools-empty', await signInMessage()));
      return;
    }
    // source showErrorModalOnGet: the pop-up, and an empty list
    render();
    showError(block, true);
  }
}
