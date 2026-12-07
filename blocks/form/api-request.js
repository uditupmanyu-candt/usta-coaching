/**
 * USTA API requests from a rendered DA-sheet form (or one wizard step) — the mapping between the
 * sheet's fields and the request bodies of services.ustacoaching.com (stage OpenAPI, README §10.3).
 * Builds requests only; sending them (base URL, user token) is Phase 2 (submit.js).
 *
 * Authoring (all in the sheet):
 * - a hidden row named `api.request` per request, Value `METHOD /path` plus optional options:
 *     `| body=<path>`    send only that part of the data (e.g. `shippingAddress`)
 *     `| body=-<path>`   send everything except that part (e.g. `-newSchool`)
 *     `| body=question`  quiz / onboarding answer:
 *                        `{ code: <group API Name / Name>, answers: [{ code, isSelected }] }`
 *                        (groups with the same API Name in the step = one question)
 *     `| with=<Name>`    add a field from elsewhere in the form (a previous wizard step)
 *     `| optional`       in a wizard step: a failure doesn't stop the step (the source ignores it)
 *   Put the row in a wizard step (Fieldset = the step) for a per-step save; in a group that can be
 *   hidden, it only applies while the group is shown. Rows are never submitted as data.
 * - `{name}` in a path is read from the page's hash, `#?id=123` (source v-form-container edit
 *   pages); a request whose `{name}` is missing from the hash is not made.
 * - a hidden row named `api.load`, Value `GET /path/{id}`: the edit pages' prefill (api-load.js).
 *   Saves then send the loaded record with the form's values written into it (fields the form
 *   has but left empty are removed), so the record's own fields (`id`, `address.id`, …) go back.
 * - column `API Name` on a field: the API path when it differs from the Name, or `-` = not sent
 *   (read-only display fields, search boxes, toggles that only drive rules).
 * - column `API Type` on a field (rarely needed):
 *   `integer` | `number` | `boolean` | `digits` | `string` (`string` also sends "" when empty) |
 *   `json` (the value is JSON, e.g. a hidden `facilities` row `[{"id":1}]` set by a search field) |
 *   `object-or-null` on a dotted field (`rspa.number`): empty → the whole object is sent as `null`
 *   (`rspa: null`, its other fields left out); filled → the object as usual (source pro numbers) |
 *   `all-options` on a checkbox group: every option with its `isSelected` (the source's wizard
 *   provider-type payloads; other groups send only the ticked ones, source v-form-option-group).
 *
 * Automatic conversions: dotted Names → nested JSON; checkbox group → [{ code, isSelected: true }]
 * for the ticked options only (API Type `all-options`: every option); radio group → its value
 * ("true" / "false" → boolean); single checkbox → boolean; number input → number; tel → digits
 * only; empty values are left out.
 */

const CONFIG = 'api.request';
const LOAD = 'api.load';

function setPath(target, path, value) {
  const keys = path.split('.');
  let node = target;
  keys.slice(0, -1).forEach((key) => {
    if (typeof node[key] !== 'object' || node[key] === null) node[key] = {};
    node = node[key];
  });
  node[keys[keys.length - 1]] = value;
}

export function getPath(source, path) {
  return path.split('.').reduce((node, key) => (node == null ? undefined : node[key]), source);
}

function convert(value, type) {
  if (value === undefined || value === null) return value;
  switch (type) {
    case 'integer': return Number.parseInt(value, 10);
    case 'number': return Number(value);
    case 'boolean': return value === true || value === 'true';
    case 'digits': return String(value).replace(/\D/g, '');
    case 'string': return String(value);
    case 'object-or-null': return value;
    case 'all-options': return value;
    case 'json':
      try { return JSON.parse(value); } catch { return undefined; }
    default: return value;
  }
}

/** sheet Name + API mapping of a field wrapper */
function fieldInfo(wrapper) {
  return {
    name: wrapper.name || wrapper.querySelector('input, select, textarea')?.name || '',
    apiName: wrapper.dataset.apiName || '',
    apiType: wrapper.dataset.apiType || '',
  };
}

function isOff(el) {
  return !!el.closest('[data-visible="false"]') || el.disabled;
}

/**
 * The data of every field in `scope` keyed by its API path.
 * @param {HTMLElement} scope a form or a wizard step
 * @returns {object}
 */
export function collectApiData(scope) {
  const data = {};
  const nulled = new Set(); // objects sent as null (API Type `object-or-null`)
  const underNulled = (path) => [...nulled].some((p) => path === p || path.startsWith(`${p}.`));
  const wrappers = [...scope.querySelectorAll('.field-wrapper')].filter((w) => !w.matches('.panel-wrapper:not(.radio-group-wrapper):not(.checkbox-group-wrapper)'));
  wrappers.forEach((wrapper) => {
    if (wrapper.closest('[data-visible="false"]')) return;
    const { name, apiName, apiType } = fieldInfo(wrapper);
    if (!name || name === CONFIG || name === LOAD || apiName === '-') return;
    const path = apiName || name;
    if (underNulled(path)) return;
    let value;
    if (wrapper.matches('.checkbox-group-wrapper')) {
      const boxes = [...wrapper.querySelectorAll('input[type="checkbox"]')];
      if (!boxes.length || boxes.every((b) => b.disabled)) return;
      // source v-form-option-group: only the ticked options; the wizards' provider-type payloads
      // (API Type `all-options`) send every option with its state
      value = apiType === 'all-options'
        ? boxes.map((b) => ({ code: b.value, isSelected: b.checked }))
        : boxes.filter((b) => b.checked).map((b) => ({ code: b.value, isSelected: true }));
    } else if (wrapper.matches('.radio-group-wrapper')) {
      const radios = [...wrapper.querySelectorAll('input[type="radio"]')];
      if (!radios.length || radios.every((r) => r.disabled)) return;
      const picked = radios.find((r) => r.checked);
      if (!picked) return;
      value = ['true', 'false'].includes(picked.value) ? picked.value === 'true' : picked.value;
    } else {
      const control = wrapper.querySelector(':scope > input, :scope > select, :scope > textarea');
      if (!control || isOff(control) || control.dataset.userContext || control.type === 'file') return;
      if (apiType === 'object-or-null' && control.value.trim() === '' && path.includes('.')) {
        const parent = path.slice(0, path.lastIndexOf('.'));
        setPath(data, parent, null);
        nulled.add(parent);
        return;
      }
      if (control.type === 'checkbox') value = control.checked;
      // empty values are left out, unless API Type `string` asks for "" (source certification PUT)
      else if (control.value === '' && apiType !== 'string') return;
      else if (control.type === 'number') value = Number(control.value);
      else if (control.type === 'tel') value = control.value.replace(/\D/g, '');
      else value = control.value;
    }
    setPath(data, path, apiType ? convert(value, apiType) : value);
  });
  return data;
}

/** the page's hash parameters: `#?id=123` (or `#id=123`) */
export function hashParams() {
  return new URLSearchParams(window.location.hash.replace(/^#\??/, ''));
}

/**
 * `{name}` in an API path from the hash parameters.
 * @param {string} path e.g. `/v1/school/me/team/program/{id}`
 * @returns {string|null} the path, or null when a parameter is missing
 */
export function fillPath(path, params = hashParams()) {
  let missing = false;
  const filled = path.replace(/\{([\w.]+)\}/g, (all, name) => {
    const value = params.get(name);
    if (!value) missing = true;
    return encodeURIComponent(value || '');
  });
  return missing ? null : filled;
}

/** the API paths of every field in `scope` (sent or not, visible or not) */
function fieldPaths(scope) {
  return [...scope.querySelectorAll('.field-wrapper')]
    .filter((w) => !w.matches('.panel-wrapper:not(.radio-group-wrapper):not(.checkbox-group-wrapper)'))
    .map(fieldInfo)
    .filter(({ name, apiName }) => name && name !== CONFIG && name !== LOAD && apiName !== '-')
    .map(({ name, apiName }) => apiName || name);
}

function deletePath(target, path) {
  const keys = path.split('.');
  const parent = keys.length === 1 ? target : getPath(target, keys.slice(0, -1).join('.'));
  if (parent && typeof parent === 'object') delete parent[keys[keys.length - 1]];
}

function merge(target, source) {
  Object.entries(source).forEach(([key, value]) => {
    if (value && typeof value === 'object' && !Array.isArray(value)
      && target[key] && typeof target[key] === 'object' && !Array.isArray(target[key])) {
      merge(target[key], value);
    } else {
      target[key] = value;
    }
  });
  return target;
}

/** the loaded record (api-load.js) with the form's values written into it */
function withLoaded(form, scope, data) {
  if (!form.apiLoaded) return data;
  const base = structuredClone(form.apiLoaded);
  // a field `x.id` (the picked school) owns the whole `x` object: a new pick must not keep the
  // old school's name next to the new id
  fieldPaths(scope).forEach((path) => deletePath(base, path.endsWith('.id') ? path.slice(0, -3) : path));
  const result = merge(base, data);
  // a loaded text the coach emptied is sent as "" (source: the whole store goes back), so clearing
  // e.g. Address Line 2 on an edit page clears it at USTA (FG-13); hidden fields are left out
  [...scope.querySelectorAll('.field-wrapper')]
    .filter((w) => !w.closest('[data-visible="false"]')
      && w.querySelector(':scope > input:not([type="hidden"]), :scope > textarea'))
    .map(fieldInfo)
    .filter(({ name, apiName }) => name && apiName !== '-')
    .map(({ name, apiName }) => apiName || name)
    .forEach((path) => {
      const had = getPath(form.apiLoaded, path);
      if (typeof had === 'string' && had !== '' && getPath(result, path) === undefined) setPath(result, path, '');
    });
  return result;
}

function parseConfig(value) {
  const [head, ...options] = value.split('|').map((part) => part.trim());
  const [method, path] = head.split(/\s+/);
  const opts = Object.fromEntries(options.map((o) => o.split('=').map((s) => s.trim())));
  return {
    method: method.toUpperCase(),
    path,
    body: opts.body || '',
    with: opts.with ? opts.with.split(',').map((s) => s.trim()) : [],
    optional: 'optional' in opts,
  };
}

/**
 * The USTA requests of a form or wizard step.
 * @param {HTMLElement} scope the form, or one wizard step (only that step's rows + fields)
 * @param {HTMLFormElement} [form] the whole form (for `with=` lookups); defaults to scope's form
 * @returns {{ method: string, path: string, body: object }[]}
 */
export function buildApiRequests(scope, form = scope.closest('form') || scope) {
  const all = [...scope.querySelectorAll(`input[type="hidden"][name="${CONFIG}"]`)];
  // a form-level build ignores rows that belong to wizard steps (those are per-step saves)
  const rows = scope.matches('form') ? all.filter((r) => !r.closest('.wizard-step')) : all;
  return rows.filter((row) => !row.closest('[data-visible="false"]')).map((row) => {
    const cfg = parseConfig(row.value);
    const path = fillPath(cfg.path);
    if (!path) return null;
    // a whole-form save sends the loaded record back with the edits (source container); a wizard
    // step sends its own fields only (source per-step payloads)
    const data = scope.matches('form')
      ? withLoaded(form, scope, collectApiData(scope)) : collectApiData(scope);
    let body = data;
    if (cfg.body === 'question') {
      // the question = the step's first visible group, plus every other group with the same code
      // (one question split into titled groups, Style `wizard-group`)
      const groups = [...scope.querySelectorAll('.radio-group-wrapper, .checkbox-group-wrapper')]
        .filter((g) => !g.closest('[data-visible="false"]'));
      const code = groups[0] ? fieldInfo(groups[0]).apiName || groups[0].name : '';
      const same = groups.filter((g) => (fieldInfo(g).apiName || g.name) === code);
      // a question split into titled groups (Style `wizard-group`): each answer carries its
      // group's code (the group Name), as the source sends the question back with `group_code`
      body = same.length ? {
        code,
        answers: same.flatMap((g) => [...g.querySelectorAll('input')].map((i) => ({
          code: i.value,
          isSelected: i.checked,
          ...(g.classList.contains('wizard-group') && g.name ? { group_code: g.name } : {}),
        }))),
      } : {};
    } else if (cfg.body.startsWith('-')) {
      body = { ...data };
      delete body[cfg.body.slice(1)];
    } else if (cfg.body) {
      body = getPath(data, cfg.body) || {};
    }
    if (cfg.with.length) {
      const whole = collectApiData(form);
      cfg.with.forEach((name) => {
        const v = getPath(whole, name);
        if (v !== undefined) setPath(body, name, v);
      });
    }
    return {
      method: cfg.method, path, body, optional: cfg.optional,
    };
  }).filter(Boolean);
}
