#!/usr/bin/env node
/**
 * Importer — the My Schools page (template `account-my-schools`, source
 * /en/home/account/myschools.html). Selector-based, hash-free; read from the source page's
 * SERVER HTML with scripts off (the live page is behind USTA sign-in, so a scripted browser
 * would be sent to sign-in; the server HTML has every tab, gate and component setting).
 *
 * Source → EDS:
 *   core-tabs (`cmp-tabs__tab`)          → `Toc (narrow)`: label | anchor | coach provider
 *                                          types (from v-my-schools-tabs-switcher
 *                                          tabs-mapping); one or more sections per tab with
 *                                          Section Metadata `toc-anchor`
 *   conditional containers               → Section Metadata `Show When` (scripts/show-when.js):
 *     membership.status sets → userState / userHasAccess; school-partner/info flags →
 *     userIsSchoolPartner, userHasReceivedInvitations, userIsPeTeacher, userHasSentInvitations;
 *     nested containers are AND-ed. A content container (members pass) also shows to signed-out
 *     visitors while USTA sign-in is parked (as the forms do); gates never do.
 *   package-required XF                   → one `package-gate` section per button state
 *                                          (Renew = lapsed, Join = no membership), button #join
 *   v-my-schools                          → `My Schools (<type>)`, rows from its props
 *   white-bordered containers             → `bordered` sections (centred copy → `center`)
 *   a row of tile containers (h3 + text)  → `Cards (text)`
 *   USTA Sans size-preset texts           → h2; lime spans → <em> (the lime accent)
 *   button components                     → strong links (primary buttons)
 * Images keep their source URL here; then run tools/assets/fetch-page-images.mjs.
 *
 * Usage: node tools/importer/import-my-schools.mjs [--from <saved server html>] [--force]
 *        (default: fetches https://www.ustacoaching.com/en/home/account/myschools.html)
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { chromium } from 'playwright';

const ROOT = process.cwd();
const SOURCE = 'https://www.ustacoaching.com/en/home/account/myschools.html';
const PAGE = 'en/home/account/myschools';
const OUT = join(ROOT, 'content', `${PAGE}.plain.html`);

const args = process.argv.slice(2);
const fromAt = args.indexOf('--from');
const from = fromAt >= 0 ? args[fromAt + 1] : null;
if (existsSync(OUT) && !args.includes('--force')) {
  console.error(`✖ ${PAGE} exists — pass --force to re-import`);
  process.exit(1);
}

const html = from ? readFileSync(from, 'utf8') : await (await fetch(SOURCE)).text();

/* runs in the page: source DOM → the .plain.html sections */
function transform() {
  const ORIGIN = 'https://www.ustacoaching.com';
  const norm = (s) => String(s || '').replace(/\s+/g, ' ').trim();
  const sitePath = (href) => {
    const url = new URL(href, ORIGIN);
    if (url.origin !== ORIGIN) return url.href;
    return url.pathname.replace(/^\/content\/coaching/, '').replace(/\.html$/, '') + url.hash;
  };
  const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

  /* ---- conditions → Show When (DNF: alternatives of tests) ---- */
  const STATES = {
    active: ['ACTIVE', 'CANCELED/PENDING_EXPIRATION'],
    suspended: ['SUSPENDED'],
    lapsed: ['LAPSED'],
    none: ['', 'INACTIVE', 'CANCELED'],
  };
  const FLAGS = {
    isSchoolPartner: 'userIsSchoolPartner',
    hasReceivedInvitations: 'userHasReceivedInvitations',
    isPeTeacher: 'userIsPeTeacher',
    hasSentInvitations: 'userHasSentInvitations',
  };
  const compare = (actual, { type, value }) => (type === '=' ? actual === value : actual !== value);
  const and = (a, b) => a.flatMap((x) => b.map((y) => [...new Set([...x, ...y])]));
  function parseContainer(c) {
    const conditions = JSON.parse(c.dataset.conditions || '[]');
    if (!conditions.length) return null;
    const op = c.dataset.logicalOperator === '||' ? 'or' : 'and';
    if (conditions.every((k) => k.element === 'membership.status')) {
      const pass = (status) => (op === 'or'
        ? conditions.some((k) => compare(status, k)) : conditions.every((k) => compare(status, k)));
      const states = Object.keys(STATES).filter((s) => {
        const results = STATES[s].map(pass);
        if (results.some((r) => r !== results[0])) throw new Error(`mixed state ${s} in ${c.id}`);
        return results[0];
      });
      const out = [];
      if (states.includes('active') && states.includes('suspended')) out.push(['userHasAccess']);
      else if (states.includes('active')) out.push(['userIsMember']);
      states.filter((s) => (s === 'lapsed' || s === 'none' || (s === 'suspended' && !states.includes('active'))))
        .forEach((s) => out.push([`userState = ${s}`]));
      // members' content shows to signed-out visitors while sign-in is parked; gates never
      if (states.includes('active') && c.dataset.authenticationCheck !== 'logged') out.push(['not userIsSignedIn']);
      return out;
    }
    const tests = conditions.map((k) => {
      const name = FLAGS[k.element];
      if (!name) throw new Error(`unknown condition ${k.element} in ${c.id}`);
      const positive = compare('true', k);
      return positive ? name : `not ${name}`;
    });
    return op === 'or' ? tests.map((t) => [t]) : [tests];
  }
  // signed out: every school flag is false → drop impossible alternatives / always-true tests
  const MEMBER = ['userHasAccess', 'userIsMember'];
  const contradicts = (alt) => {
    const states = alt.filter((t) => t.startsWith('userState = '));
    if (new Set(states).size > 1) return true;
    if (states.length && alt.some((t) => MEMBER.includes(t))) return true;
    return alt.includes('not userIsSignedIn') && (states.length || alt.some((t) => MEMBER.includes(t)));
  };
  const simplify = (dnf) => [...new Map(dnf.filter((alt) => !contradicts(alt)).map((alt) => {
    if (!alt.includes('not userIsSignedIn')) return alt;
    if (alt.some((t) => /^user(Is|Has)(SchoolPartner|PeTeacher|ReceivedInvitations|SentInvitations)$/.test(t))) return null;
    return alt.filter((t) => !t.startsWith('not user') || t === 'not userIsSignedIn');
  }).filter(Boolean).map((alt) => [alt.join(' and '), alt])).values()];
  const showWhen = (dnf) => (dnf ? simplify(dnf).map((alt) => alt.join(' and ')).join(' or ') : '');

  /* ---- components ---- */
  const kind = (el) => {
    const cls = el.classList;
    if (cls.contains('experiencefragment')) return 'xf';
    if (cls.contains('container')) return 'container';
    if (cls.contains('text')) return 'text';
    if (cls.contains('image')) return 'image';
    if (cls.contains('button')) return 'button';
    if (cls.contains('aem-my-schools')) return 'my-schools';
    return 'other';
  };
  const children = (c) => {
    const grid = c.querySelector(':scope > .aem-Grid') || c;
    return [...grid.children].filter((el) => el.matches('div'));
  };

  function inline(node) {
    let out = '';
    node.childNodes.forEach((n) => {
      if (n.nodeType === 3) { out += esc(n.textContent.replace(/ /g, ' ')); return; }
      if (n.nodeType !== 1) return;
      const tag = n.tagName.toLowerCase();
      const inner = inline(n);
      if (tag === 'br') out += '<br>';
      else if (tag === 'b' || tag === 'strong') out += inner.trim() ? `<strong>${inner}</strong>` : inner;
      else if (tag === 'i' || tag === 'em') out += `<em>${inner}</em>`;
      else if (tag === 'a') out += `<a href="${esc(sitePath(n.getAttribute('href')))}">${inner}</a>`;
      else if (tag === 'span' && /207,\s*255,\s*5|cfff05/i.test(n.getAttribute('style') || '')) out += `<em>${inner.trim()}</em>`;
      else out += inner;
    });
    return out;
  }

  function textHtml(t) {
    const body = t.querySelector('.cmp-text');
    const big = /text--font-size--\d+px/.test(t.className) && /usta-sans-bold/.test(t.className);
    const blocks = [...body.children].filter((el) => /^(P|H[1-6]|UL|OL)$/.test(el.tagName) && norm(el.textContent));
    if (big && blocks.every((b) => b.tagName === 'P')) {
      return `<h2>${blocks.map((b) => inline(b).trim()).join('<br>')}</h2>`;
    }
    return blocks.map((b) => {
      const tag = b.tagName.toLowerCase();
      if (tag === 'ul' || tag === 'ol') return `<${tag}>${[...b.children].map((li) => `<li>${inline(li).trim()}</li>`).join('')}</${tag}>`;
      return `<${tag}>${inline(b).trim()}</${tag}>`;
    }).join('');
  }

  function imageHtml(c) {
    const img = c.querySelector('img');
    if (!img) return '';
    return `<p><img src="${esc(new URL(img.getAttribute('src'), ORIGIN).href)}" alt="${esc(img.getAttribute('alt') || '')}"></p>`;
  }

  function buttonHtml(c) {
    const el = c.querySelector('a.cmp-button, button.cmp-button');
    if (!el) return '';
    const label = norm(el.textContent);
    const href = el.dataset.buttonAction === 'wizard' ? '#join' : sitePath(el.getAttribute('href') || '#');
    return `<p><strong><a href="${esc(href)}">${esc(label)}</a></strong></p>`;
  }

  const cell = (key, value) => `<div><div>${key}</div><div>${value}</div></div>`;
  const lines = (list) => list.filter(Boolean).map((l) => `<p>${esc(l)}</p>`).join('');
  const LABELS = {
    participantCountLabel: 'participants',
    roleLabel: 'role',
    sectionLabel: 'section',
    chipsLabel: 'chips',
    removeButtonLabel: 'remove',
    noCutLabel: 'noCut',
    noCutDescription: 'noCutDescription',
    declineButtonLabel: 'decline',
    removePartnerButtonLabel: 'removePartner',
    schoolAddressLabel: 'address',
    acceptButtonLabel: 'accept',
    teacherPhoneLabel: 'phone',
    teacherNameLabel: 'name',
    teacherEmailLabel: 'email',
    schoolZipLabel: 'zip',
    schoolStateLabel: 'state',
    schoolCityLabel: 'city',
    removePeInvitationButtonLabel: 'remove',
    cancelButtonLabel: 'cancel',
    partnerNameLabel: 'name',
    partnerPhoneLabel: 'phone',
    partnerEmailLabel: 'email',
    partnerSafePlayExpirationDateLabel: 'safePlayExpiration',
    partnerDetailsLabel: 'partnerDetails',
  };
  // the source component's own (hard-coded) texts: filters, status pills, yes / no
  const PROGRAM_FILTERS = [['all', 'All'], ['active', 'Active'], ['expired', 'Expired']];
  const INVITE_FILTERS = [['all', 'All'], ['PENDING', 'Pending'], ['ACCEPTED', 'Accepted'], ['CANCELED', 'Canceled'], ['DECLINED', 'Declined']];
  const PROGRAM_TEXTS = [['active', 'active'], ['expired', 'expired'], ['yes', 'yes'], ['no', 'no'], ['filter', 'Filter the list']];
  const INVITE_TEXTS = [['PENDING', 'Invitation Pending'], ['DECLINED', 'Declined'], ['ACCEPTED', 'Accepted'], ['CANCELED', 'Invitation Cancelled'], ['filter', 'Filter the list']];

  function mySchoolsHtml(c) {
    const v = c.querySelector('v-my-schools');
    const prop = (name) => {
      try { return JSON.parse(v.getAttribute(`:${name}`) || '{}'); } catch { return {}; }
    };
    const type = v.getAttribute('type');
    const header = prop('header-config');
    const card = prop('card-config');
    const programs = type === 'pe' || type === 'teams';
    const rows = [];
    const tag = header.titleElement || 'h2';
    rows.push(cell('Title', `<${tag}>${esc(header.title || '')}</${tag}>`));
    if (header.description) {
      const div = document.createElement('div');
      div.innerHTML = header.description;
      rows.push(cell('Description', [...div.children].map((p) => `<p>${inline(p).trim()}</p>`).join('')));
    }
    if (header.isAddButton === 'true' && v.getAttribute('add-button-page')) {
      rows.push(cell('Add', `<a href="${esc(sitePath(v.getAttribute('add-button-page')))}">${esc(header.addButtonLabel)}</a>`));
    }
    if (card.isEditButton === 'true' && v.getAttribute('edit-button-page')) {
      rows.push(cell('Edit', `<a href="${esc(sitePath(v.getAttribute('edit-button-page')))}">${esc(card.editButtonLabel)}</a>`));
    }
    if (card.isRenewButton === 'true' && v.getAttribute('renew-button-page')) {
      rows.push(cell('Renew', `<a href="${esc(sitePath(v.getAttribute('renew-button-page')))}">${esc(card.renewButtonLabel)}</a>`));
      if (card.renewAdditionalDescription) rows.push(cell('Renew Note', esc(card.renewAdditionalDescription)));
    }
    rows.push(cell('No Items', esc(v.getAttribute('no-current-items-message') || '')));
    rows.push(cell('Filters', lines((programs ? PROGRAM_FILTERS : INVITE_FILTERS).map(([k, t]) => `${k} = ${t}`))));
    const labels = Object.entries(LABELS).filter(([k]) => card[k]).map(([k, key]) => `${key} = ${norm(card[k])}`);
    (programs ? PROGRAM_TEXTS : INVITE_TEXTS).forEach(([k, t]) => labels.push(`${k} = ${t}`));
    rows.push(cell('Labels', lines(labels)));
    [['Remove Pop-up', 'remove-modal-config'], ['Accept Pop-up', 'accept-invite-modal-config'], ['Cancel Pop-up', 'cancel-invite-modal-config']].forEach(([key, name]) => {
      const m = prop(name);
      if (m.title) rows.push(cell(key, lines([m.title, m.primaryButtonLabel, m.secondaryButtonLabel])));
    });
    if (card.safePlayApprovedIconReference) {
      rows.push(cell('Safe Play Icon', `<img src="${esc(new URL(card.safePlayApprovedIconReference, ORIGIN).href)}" alt="Safe Play Approved">`));
    }
    return `<div class="my-schools ${type}">${rows.join('')}</div>`;
  }

  /* ---- walk a tab panel into sections ---- */
  const sections = [];
  const condKey = (dnf) => JSON.stringify(dnf || null);
  function emit(htmlPart, ctx) {
    if (!htmlPart) return;
    const last = sections[sections.length - 1];
    if (last && !last.closed && last.anchor === ctx.anchor && condKey(last.cond) === condKey(ctx.cond)
      && last.group === ctx.group) {
      last.parts.push(htmlPart);
      if (ctx.center) last.center = true;
      return;
    }
    sections.push({
      parts: [htmlPart], cond: ctx.cond, anchor: ctx.anchor, group: ctx.group, styles: [...(ctx.styles || [])], center: ctx.center,
    });
  }
  const close = () => { if (sections.length) sections[sections.length - 1].closed = true; };
  const andCond = (a, b) => (a && b ? and(a, b) : a || b);

  function gate(xf, ctx) {
    const box = xf.querySelector('.cmp-container .cmp-container') || xf;
    const inner = [...box.querySelectorAll('.conditional-container')];
    const texts = [...box.querySelectorAll('.text')].filter((t) => !inner.some((cc) => cc.contains(t)));
    const title = norm(texts[0]?.textContent);
    const body = texts.slice(1).map((t) => `<p>${inline(t.querySelector('.cmp-text p') || t).trim()}</p>`).join('');
    inner.forEach((bc) => {
      close();
      sections.push({
        parts: [`<h2>${esc(title)}</h2>${body}${buttonHtml(bc)}`],
        cond: andCond(ctx.cond, parseContainer(bc)),
        anchor: ctx.anchor,
        styles: ['package-gate'],
        closed: true,
      });
    });
  }

  let groups = 0;
  function walk(container, ctx) {
    children(container).forEach((comp) => {
      const k = kind(comp);
      if (k === 'xf' && comp.querySelector('.cmp-experiencefragment--package-required-modal')) { gate(comp, ctx); return; }
      if (k === 'text') { emit(textHtml(comp), { ...ctx, center: /alignment-center/.test(comp.className) }); return; }
      if (k === 'image') { emit(imageHtml(comp), ctx); return; }
      if (k === 'button') { emit(buttonHtml(comp), ctx); return; }
      if (k === 'my-schools') { emit(mySchoolsHtml(comp), ctx); return; }
      if (k !== 'container') return;
      const inner = comp.querySelector(':scope > .cmp-container');
      if (!inner) return;
      const cond = inner.classList.contains('conditional-container') ? andCond(ctx.cond, parseContainer(inner)) : ctx.cond;
      // a row of tiles (containers each holding a title text and its copy) → Cards (text)
      const tiles = children(inner).filter((x) => kind(x) === 'container'
        && !x.querySelector('.conditional-container') && x.querySelectorAll('.text').length >= 2);
      if (tiles.length >= 2) {
        children(inner).filter((x) => kind(x) === 'text').forEach((t) => emit(textHtml(t), { ...ctx, cond, center: /alignment-center/.test(t.className) }));
        const rows = tiles.map((tile) => {
          const [first, ...rest] = [...tile.querySelectorAll('.text')];
          const titleText = norm(first.textContent);
          return `<div><div><h3>${esc(titleText)}</h3>${rest.map(textHtml).join('')}</div></div>`;
        });
        emit(`<div class="cards text">${rows.join('')}</div>`, { ...ctx, cond });
        return;
      }
      if (/container--border--white/.test(comp.className)) {
        close();
        groups += 1;
        walk(inner, {
          ...ctx, cond, styles: ['bordered'], group: groups,
        });
        close();
        return;
      }
      walk(inner, { ...ctx, cond });
    });
  }

  const tabsEl = document.querySelector('#mainContent .cmp-tabs');
  const host = tabsEl.closest('.core-tabs');
  const labels = [...tabsEl.querySelectorAll('.cmp-tabs__tab')].map((t) => norm(t.textContent));
  const slug = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');
  const key = (s) => slug(s).replace(/-/g, '');
  let mapping = [];
  const switcher = document.querySelector('v-my-schools-tabs-switcher');
  try { mapping = JSON.parse(switcher?.getAttribute(':tabs-mapping') || '[]'); } catch { mapping = []; }
  const tocRows = labels.map((label) => {
    const types = mapping.find((m) => m.tabId === key(label))?.coachSubtypes || '';
    return `<div><div>${esc(label)}</div><div>${slug(label)}</div>${types ? `<div>${esc(types)}</div>` : ''}</div>`;
  });
  const variant = host.classList.contains('core-tabs__coaching--narrow') ? ' narrow' : '';
  const title = norm(document.title) || 'My Schools';

  [...tabsEl.querySelectorAll('.cmp-tabs__tabpanel')].forEach((panel, i) => {
    close();
    walk(panel.querySelector('.cmp-container') || panel, { anchor: slug(labels[i]), cond: null });
  });

  const meta = (rows) => `<div class="section-metadata">${rows.map(([k, v]) => cell(k, esc(v))).join('')}</div>`;
  const out = [`<div><h1>${esc(title)}</h1><div class="toc${variant}">${tocRows.join('')}</div>${meta([['Style', 'sr-heading']])}</div>`];
  sections.forEach((s) => {
    const styles = [...s.styles];
    if (s.center && !styles.includes('package-gate')) styles.push('center');
    const rows = [];
    if (styles.length) rows.push(['Style', styles.join(', ')]);
    rows.push(['toc-anchor', s.anchor]);
    const when = showWhen(s.cond);
    if (when) rows.push(['Show When', when]);
    out.push(`<div>${s.parts.join('')}${meta(rows)}</div>`);
  });
  out.push(`<div>${meta([['Title', title], ['Subscribe Form', 'false']]).replace('section-metadata', 'metadata')}</div>`);
  return out.join('\n');
}

const browser = await chromium.launch(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {});
try {
  const context = await browser.newContext({ javaScriptEnabled: false });
  const page = await context.newPage();
  page.setDefaultTimeout(15000);
  // the server HTML only (no stylesheets, scripts or images are needed to read it)
  const bare = html.replace(/<link\b[^>]*>/gi, '').replace(/<script\b[\s\S]*?<\/script>/gi, '');
  await page.setContent(bare, { waitUntil: 'domcontentloaded', timeout: 15000 });
  const result = await page.evaluate(transform);
  writeFileSync(OUT, `${result}\n`);
  console.log(`✔ ${PAGE} (${result.split('\n').length} sections) → content/${PAGE}.plain.html`);
  await context.close();
} finally {
  await browser.close();
}
