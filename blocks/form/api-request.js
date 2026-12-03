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
 *   Put the row in a wizard step (Fieldset = the step) for a per-step save; in a group that can be
 *   hidden, it only applies while the group is shown. Rows are never submitted as data.
 * - column `API Name` on a field: the API path when it differs from the Name, or `-` = not sent
 *   (read-only display fields, search boxes, toggles that only drive rules).
 * - column `API Type` on a field (rarely needed):
 *   `integer` | `number` | `boolean` | `digits` | `string` (`string` also sends "" when empty).
 *
 * Automatic conversions: dotted Names → nested JSON; checkbox group → [{ code, isSelected }] (every
 * option); radio group → its value ("true" / "false" → boolean); single checkbox → boolean; number
 * input → number; tel → digits only; empty values are left out.
 */

const CONFIG = 'api.request';

function setPath(target, path, value) {
  const keys = path.split('.');
  let node = target;
  keys.slice(0, -1).forEach((key) => {
    if (typeof node[key] !== 'object' || node[key] === null) node[key] = {};
    node = node[key];
  });
  node[keys[keys.length - 1]] = value;
}

function getPath(source, path) {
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
  const wrappers = [...scope.querySelectorAll('.field-wrapper')].filter((w) => !w.matches('.panel-wrapper:not(.radio-group-wrapper):not(.checkbox-group-wrapper)'));
  wrappers.forEach((wrapper) => {
    if (wrapper.closest('[data-visible="false"]')) return;
    const { name, apiName, apiType } = fieldInfo(wrapper);
    if (!name || name === CONFIG || apiName === '-') return;
    const path = apiName || name;
    let value;
    if (wrapper.matches('.checkbox-group-wrapper')) {
      const boxes = [...wrapper.querySelectorAll('input[type="checkbox"]')];
      if (!boxes.length || boxes.every((b) => b.disabled)) return;
      value = boxes.map((b) => ({ code: b.value, isSelected: b.checked }));
    } else if (wrapper.matches('.radio-group-wrapper')) {
      const radios = [...wrapper.querySelectorAll('input[type="radio"]')];
      if (!radios.length || radios.every((r) => r.disabled)) return;
      const picked = radios.find((r) => r.checked);
      if (!picked) return;
      value = ['true', 'false'].includes(picked.value) ? picked.value === 'true' : picked.value;
    } else {
      const control = wrapper.querySelector(':scope > input, :scope > select, :scope > textarea');
      if (!control || isOff(control) || control.dataset.userContext || control.type === 'file') return;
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

function parseConfig(value) {
  const [head, ...options] = value.split('|').map((part) => part.trim());
  const [method, path] = head.split(/\s+/);
  const opts = Object.fromEntries(options.map((o) => o.split('=').map((s) => s.trim())));
  return {
    method: method.toUpperCase(), path, body: opts.body || '', with: opts.with ? opts.with.split(',').map((s) => s.trim()) : [],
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
    const data = collectApiData(scope);
    let body = data;
    if (cfg.body === 'question') {
      // the question = the step's first visible group, plus every other group with the same code
      // (one question split into titled groups, Style `wizard-group`)
      const groups = [...scope.querySelectorAll('.radio-group-wrapper, .checkbox-group-wrapper')]
        .filter((g) => !g.closest('[data-visible="false"]'));
      const code = groups[0] ? fieldInfo(groups[0]).apiName || groups[0].name : '';
      const same = groups.filter((g) => (fieldInfo(g).apiName || g.name) === code);
      body = same.length ? {
        code,
        answers: same.flatMap((g) => [...g.querySelectorAll('input')])
          .map((i) => ({ code: i.value, isSelected: i.checked })),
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
    return { method: cfg.method, path: cfg.path, body };
  });
}
