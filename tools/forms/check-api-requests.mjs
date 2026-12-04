#!/usr/bin/env node
/**
 * Offline check of the forms' USTA API requests against the stage OpenAPI specs — nothing is sent.
 * For each sample form: open it in the local preview, fill every visible field with a valid sample
 * value (walking wizard steps), build the requests with blocks/form/api-request.js (the code the
 * forms use) and validate every body against the request schema of its endpoint.
 *
 * Usage: npm run check:forms-api  (= node tools/forms/check-api-requests.mjs [specDir] [baseUrl])
 *   specDir  default migration-work/account-forms/usta-openapi-stage (the 6 stage OpenAPI JSON files)
 *   baseUrl  default http://localhost:3000/content (dev server running)
 * Env CHROMIUM_PATH = a Chromium executable when Playwright's own is not installed.
 * Exit code 1 when any request has an error (missing required field, wrong type, pattern …).
 */
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

const [specDir = 'migration-work/account-forms/usta-openapi-stage', base = 'http://localhost:3000/content'] = process.argv.slice(2);

/* ---------------------------------------------------------- the specs -- */
const ops = [];
const schemas = {};
readdirSync(specDir).filter((f) => f.endsWith('.json')).forEach((f) => {
  const spec = JSON.parse(readFileSync(join(specDir, f), 'utf8'));
  if (!spec.paths) return;
  Object.assign(schemas, spec.components?.schemas || {});
  const root = new URL(spec.servers?.[0]?.url || '/').pathname.replace(/\/$/, '');
  Object.entries(spec.paths).forEach(([p, item]) => Object.entries(item).forEach(([method, op]) => {
    if (!['get', 'post', 'put', 'patch', 'delete'].includes(method)) return;
    const full = `/v1${(root + p).replace(/^\/v1/, '')}`.replace(/\/+/g, '/');
    const body = op.requestBody?.content?.['application/json']?.schema;
    ops.push({
      method: method.toUpperCase(), re: new RegExp(`^${full.replace(/\{[^}]+\}/g, '[^/]+')}$`), schema: body, full,
    });
  }));
});

const resolve = (s) => (s?.$ref ? schemas[s.$ref.split('/').pop()] : s);

/** a small OpenAPI 3.1 schema check (the subset these schemas use) */
function validate(value, schema, path, out) {
  const s = resolve(schema);
  if (!s) return;
  const typeOf = (v) => {
    if (Array.isArray(v)) return 'array';
    if (v === null) return 'null';
    if (Number.isInteger(v)) return 'integer';
    return typeof v;
  };
  const t = typeOf(value);
  if (s.type && !(s.type === t || (s.type === 'number' && t === 'integer'))) {
    out.push(`${path}: expected ${s.type}, got ${t} (${JSON.stringify(value)})`);
    return;
  }
  if (s.enum && !s.enum.includes(value)) out.push(`${path}: "${value}" not in ${s.enum.join('|')}`);
  if (t === 'string') {
    if (s.pattern && !new RegExp(s.pattern).test(value)) out.push(`${path}: "${value}" does not match ${s.pattern}`);
    if (s.maxLength && value.length > s.maxLength) out.push(`${path}: longer than ${s.maxLength}`);
    if (s.format === 'date' && !/^\d{4}-\d{2}-\d{2}$/.test(value)) out.push(`${path}: "${value}" is not a date (yyyy-mm-dd)`);
  }
  if ((t === 'integer' || t === 'number') && s.minimum !== undefined && value < s.minimum) out.push(`${path}: below ${s.minimum}`);
  if (t === 'array' && s.items) value.forEach((v, i) => validate(v, s.items, `${path}[${i}]`, out));
  if (t === 'object') {
    (s.required || []).forEach((k) => { if (value[k] === undefined) out.push(`${path}.${k}: required, missing`); });
    Object.entries(value).forEach(([k, v]) => {
      if (s.properties?.[k]) validate(v, s.properties[k], `${path}.${k}`, out);
      else if (s.properties) out.push(`${path}.${k}: not in the schema (would be ignored or rejected)`);
    });
  }
}

/* ---------------------------------------------------------- the forms -- */
const FORMS = [
  ['Quiz', 'drafts/meet/wizard/quiz'],
  ['Join wizard (no membership)', 'drafts/meet/wizard/join?as=no-membership'],
  ['Onboarding', 'drafts/meet/wizard/onboarding'],
  ['Settings', 'drafts/meet/account-forms/settings?as=off'],
  ['Edit Profile (Pro Plus)', 'drafts/meet/account-forms/edit-profile?as=pro-plus'],
  ['Bring tennis to your school', 'drafts/meet/school-forms/schools-journey'],
  ['School Partner registration', 'drafts/meet/school-forms/partner-registration'],
  ['School Team (+ add a new school)', 'drafts/meet/school-forms/team-registration'],
  ['PE Class (+ add a new school)', 'drafts/meet/school-forms/pe-class-registration'],
  // edit pages: prefilled from the preview sample record (`#?id=`), saved with PUT
  ['Edit School Team (#?id=3101)', 'en/home/account/myschools/edit/team-registration?as=pro-plus#?id=3101'],
  ['Edit PE Class (#?id=5201)', 'en/home/account/myschools/edit/pe-class-registration?as=pro-plus#?id=5201'],
];

// runs in the page: fill every visible, editable field of `scope` with a valid sample value
async function fill(scopeSelector) {
  const scope = document.querySelector(scopeSelector);
  const fire = (el) => { el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true })); };
  const off = (el) => el.disabled || el.readOnly || el.closest('[data-visible="false"]') || el.closest('[hidden]');
  const sample = (el) => {
    const n = (el.name || '').toLowerCase();
    if (el.type === 'email') return 'sample.coach@example.com';
    if (el.type === 'tel') return '325-888-3284';
    if (el.type === 'number') return String(el.min || 1);
    if (el.type === 'date') return '1990-11-27';
    if (/zip/.test(n)) return '32801';
    if (/city/.test(n)) return 'Orlando';
    if (/address/.test(n)) return '12 Main St';
    if (/firstname/.test(n)) return 'Sample';
    if (/lastname/.test(n)) return 'Coach';
    if (/rspa|ptr/.test(n)) return '123456';
    return 'Sample';
  };
  for (let pass = 0; pass < 2; pass += 1) {
    scope.querySelectorAll('.terms-text').forEach((b) => { b.scrollTop = b.scrollHeight; b.dispatchEvent(new Event('scroll')); });
    scope.querySelectorAll('input:not([type=hidden]):not([type=radio]):not([type=checkbox]):not([type=file]), textarea').forEach((el) => {
      if (off(el) || el.value) return; el.value = sample(el); fire(el);
    });
    scope.querySelectorAll('select').forEach((el) => {
      if (off(el) || el.value) return;
      const opt = [...el.options].find((o) => o.value === 'FL') || [...el.options].find((o) => o.value);
      if (opt) { el.value = opt.value; fire(el); }
    });
    scope.querySelectorAll('.radio-group-wrapper, .checkbox-group-wrapper').forEach((g) => {
      const inputs = [...g.querySelectorAll('input')];
      if (off(g) || inputs.some((i) => i.checked)) return;
      const pick = inputs.find((i) => !i.disabled);
      if (pick) { pick.click(); }
    });
    scope.querySelectorAll('.checkbox-wrapper:not(.checkbox-group-wrapper *) > input[type=checkbox]').forEach((el) => {
      if (off(el) || el.checked || el.closest('.checkbox-group-wrapper')) return;
      // terms boxes only tick through their pop-up (read + ACCEPT): accepted directly here
      if (el.closest('fieldset.terms')) { el.checked = true; fire(el); return; }
      el.click();
    });
    // eslint-disable-next-line no-await-in-loop
    await new Promise((r) => { setTimeout(r, 150); });
  }
}

const { chromium } = await import('@playwright/test');
const browser = await chromium.launch(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {});
const page = await (await browser.newContext({ viewport: { width: 1280, height: 900 } })).newPage();
page.setDefaultTimeout(15000);
let errorCount = 0;

for (const [label, path] of FORMS) {
  // eslint-disable-next-line no-await-in-loop
  await page.goto(`${base}/${path}`);
  // eslint-disable-next-line no-await-in-loop
  await page.waitForSelector('main form', { state: 'attached', timeout: 15000 });
  // eslint-disable-next-line no-await-in-loop
  await page.waitForTimeout(1200);
  const requests = [];
  // eslint-disable-next-line no-await-in-loop
  const isWizard = await page.evaluate(() => !!document.querySelector('.wizard'));
  if (isWizard) {
    for (let i = 0; i < 12; i += 1) {
      // eslint-disable-next-line no-await-in-loop
      await page.evaluate(fill, '.current-wizard-step');
      // eslint-disable-next-line no-await-in-loop
      const step = await page.evaluate(async () => {
        const { buildApiRequests } = await import('../../../../../../blocks/form/api-request.js');
        const s = document.querySelector('.current-wizard-step');
        return { name: s.name, requests: buildApiRequests(s), last: s.classList.contains('wizard-result') || document.querySelector('.wizard-next').hidden };
      });
      requests.push(...step.requests.map((r) => ({ ...r, step: step.name })));
      if (step.last) break;
      // eslint-disable-next-line no-await-in-loop
      await page.click('.wizard-next', { force: true });
      // Next saves the step first (per-step requests, sample answers on preview): wait until the
      // wizard has really moved on
      // eslint-disable-next-line no-await-in-loop
      await page.waitForFunction((name) => document.querySelector('.current-wizard-step')?.name !== name, step.name, { timeout: 8000 }).catch(() => {});
      // eslint-disable-next-line no-await-in-loop
      await page.waitForTimeout(200);
    }
  } else {
    // eslint-disable-next-line no-await-in-loop
    await page.evaluate(fill, 'main form');
    // an existing school is picked (the generic fill ticks "Add a new school", which hides the search)
    // eslint-disable-next-line no-await-in-loop
    await page.evaluate(() => { const t = document.querySelector('input[name="addNewSchool"]'); if (t?.checked) t.click(); });
    // eslint-disable-next-line no-await-in-loop
    await page.waitForTimeout(300);
    // search fields (school / partner / facility): type, then pick the first sample result
    const searches = await page.$$eval('.form-search', (els) => els.filter((e) => !e.closest('[data-visible="false"]') && e.getClientRects().length).map((e) => e.dataset.search));
    for (const kind of searches) {
      const term = { school: 'linc', facility: 'orlando' }[kind] || 'tennis';
      const input = `.form-search-${kind} input[role="combobox"]`;
      // eslint-disable-next-line no-await-in-loop
      if (kind === 'school') await page.selectOption('select[name="state"]', 'FL').catch(() => {});
      // eslint-disable-next-line no-await-in-loop
      await page.fill(input, term).catch(() => {});
      // eslint-disable-next-line no-await-in-loop
      const option = await page.waitForSelector(`.form-search-${kind} li[role="option"]`, { timeout: 5000 }).catch(() => null);
      // eslint-disable-next-line no-await-in-loop
      if (option) await option.click();
    }
    // eslint-disable-next-line no-await-in-loop
    requests.push(...await page.evaluate(async () => {
      const { buildApiRequests } = await import('../../../../../../blocks/form/api-request.js');
      return buildApiRequests(document.querySelector('main form'));
    }));
  }
  console.log(`\n■ ${label} — ${requests.length} request(s)`);
  requests.forEach((r) => {
    const op = ops.find((o) => o.method === r.method && o.re.test(r.path.replace(/\{[^}]+\}/g, 'x')));
    const problems = [];
    if (!op) problems.push('endpoint not in the stage specs');
    else validate(r.body, op.schema, 'body', problems);
    const hard = problems.filter((p) => !p.includes('not in the schema'));
    errorCount += hard.length;
    console.log(`  ${hard.length ? '✗' : '✓'} ${r.method} ${r.path}${r.step ? `  [${r.step}]` : ''}  → ${op?.schema?.$ref?.split('/').pop() || '-'}`);
    console.log(`      body ${JSON.stringify(r.body).slice(0, 300)}`);
    problems.forEach((p) => console.log(`      ${p.includes('not in the schema') ? '·' : '!'} ${p}`));
  });
}
await browser.close();
console.log(`\n${errorCount ? `✗ ${errorCount} schema error(s)` : '✓ every request matches its schema'}`);
process.exit(errorCount ? 1 : 0);
