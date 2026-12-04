/**
 * Shared helpers for the sample form-sheet generators (wizard-samples.mjs, account-samples.mjs):
 * the DA-sheet JSON shape, the column list, options and the reference lists used by several forms.
 * Reference lists = the source's public USTA APIs (services.ustacoaching.com/v1, read 2026-12-01).
 */
import { mkdir, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
export const OUT = join(ROOT, 'content', 'drafts', 'meet', 'forms');
export const SOURCE = 'https://www.ustacoaching.com';

export const COLUMNS = ['Name', 'Type', 'Label', 'Mandatory', 'Options', 'OptionNames', 'Value', 'Max',
  'Min', 'Pattern', 'richText', 'Required Error Message', 'Pattern Error Message', 'Max Error Message',
  'Min Error Message', 'Style',
  'Fieldset', 'Custom Type', 'Column Span', 'Description', 'Placeholder', 'Autocomplete', 'Input Mode',
  'ReadOnly', 'Visible', 'Visible Expression', 'Accept', 'maxFileSize', 'Step Label', 'Back Label',
  'Next Label', 'Step Error Message', 'API Name', 'API Type', 'Min Age', 'Error Map',
  // search fields (blocks/form/components/search/search.js)
  'Search', 'No Results Message', 'Change Label', 'Item Lines',
  // component wording, one `key = text` per line (photo upload, pro numbers)
  'Labels'];

/**
 * Adds the USTA API mapping to a sheet (read by blocks/form/api-request.js):
 * - requests: [{ value: 'PUT /v1/…[ | body=… | with=…]', in: '<fieldset Name>' | undefined,
 *               when: '<Visible Expression>' }]  (listed order = send order)
 * - noSend:   field Names that are not part of the request (API Name "-")
 * - constants:[{ Name, Value, in }] hidden fixed values (e.g. a country code)
 * - types:    { <Name>: 'integer' | 'boolean' | … } (API Type)
 * Hidden rows go right after their fieldset row (or first, for the whole form).
 */
export function apiMap(rows, {
  requests = [], noSend = [], constants = [], types = {}, loads = [],
} = {}) {
  const out = rows.map((r) => ({
    ...r,
    ...(noSend.includes(r.Name) && r.Type !== 'fieldset' ? { 'API Name': '-' } : {}),
    ...(types[r.Name] ? { 'API Type': types[r.Name] } : {}),
  }));
  const hidden = [
    ...requests.map((q) => ({
      Name: 'api.request',
      Type: 'hidden',
      Value: q.value,
      Fieldset: q.in,
      // `when`: the request only applies while this rule holds (a hidden row a rule hides is skipped)
      ...(q.when ? { 'Visible Expression': q.when } : {}),
    })),
    ...constants.map((c) => ({
      Name: c.Name, Type: 'hidden', Value: c.Value, Fieldset: c.in,
    })),
    // the prefill GETs (blocks/form/api-load.js), in order
    ...loads.map((value) => ({ Name: 'api.load', Type: 'hidden', Value: value })),
  ];
  // inserted after the fieldset row, keeping the listed order (requests run in that order)
  const placed = {};
  hidden.forEach((h) => {
    const at = h.Fieldset ? out.findIndex((r) => r.Name === h.Fieldset && r.Type === 'fieldset') : -1;
    if (h.Fieldset && at < 0) throw new Error(`apiMap: no fieldset ${h.Fieldset}`);
    const key = h.Fieldset || '';
    placed[key] = (placed[key] || 0) + 1;
    out.splice(at + placed[key], 0, h);
  });
  return out;
}

export const row = (fields) => Object.fromEntries(COLUMNS.map((c) => [c, fields[c] ?? '']));

export const sheet = (rows) => ({
  total: rows.length, limit: rows.length, offset: 0, data: rows.map(row), ':type': 'sheet',
});

// one option per line (the engine splits on line breaks when present, so labels may hold commas)
export const opts = (pairs) => ({
  Options: pairs.map(([code]) => code).join('\n'),
  OptionNames: pairs.map(([, label]) => label).join('\n'),
});

// The site's forms folder (DA `/forms/`, next to subscribe / gallagher / lead-interests): every sheet is
// also written there without the `-sample` suffix (e.g. /forms/join-wizard.json). The drafts copies
// stay as they are (test pages); in the /forms copy the drafts-only Join page link becomes the
// site-wide `#join` pop-up (scripts/wizard-links.js).
export const FORMS_OUT = join(ROOT, 'content', 'forms');
const DRAFT_LINKS = [['/drafts/meet/wizard/join', '#join']];
const forSite = (rows) => rows.map((r) => Object.fromEntries(Object.entries(r).map(([k, v]) => [
  k, typeof v === 'string' ? DRAFT_LINKS.reduce((t, [from, to]) => t.split(from).join(to), v) : v,
])));

export async function writeSheet(name, rows) {
  await mkdir(OUT, { recursive: true });
  await writeFile(join(OUT, `${name}.json`), `${JSON.stringify(sheet(rows), null, 2)}\n`);
  await mkdir(FORMS_OUT, { recursive: true });
  const siteRows = forSite(rows);
  if (JSON.stringify(siteRows).includes('/drafts/')) throw new Error(`${name}: a /drafts/ link would reach /forms/`);
  await writeFile(join(FORMS_OUT, `${name.replace(/-sample$/, '')}.json`), `${JSON.stringify(sheet(siteRows), null, 2)}\n`);
}

export const STATES = [
  ['AL', 'Alabama'], ['AK', 'Alaska'], ['AZ', 'Arizona'], ['AR', 'Arkansas'], ['CA', 'California'],
  ['CO', 'Colorado'], ['CT', 'Connecticut'], ['DE', 'Delaware'], ['DC', 'District of Columbia'],
  ['FL', 'Florida'], ['GA', 'Georgia'], ['HI', 'Hawaii'], ['ID', 'Idaho'], ['IL', 'Illinois'],
  ['IN', 'Indiana'], ['IA', 'Iowa'], ['KS', 'Kansas'], ['KY', 'Kentucky'], ['LA', 'Louisiana'],
  ['ME', 'Maine'], ['MD', 'Maryland'], ['MA', 'Massachusetts'], ['MI', 'Michigan'], ['MN', 'Minnesota'],
  ['MS', 'Mississippi'], ['MO', 'Missouri'], ['MT', 'Montana'], ['NE', 'Nebraska'], ['NV', 'Nevada'],
  ['NH', 'New Hampshire'], ['NJ', 'New Jersey'], ['NM', 'New Mexico'], ['NY', 'New York'],
  ['NC', 'North Carolina'], ['ND', 'North Dakota'], ['OH', 'Ohio'], ['OK', 'Oklahoma'], ['OR', 'Oregon'],
  ['PA', 'Pennsylvania'], ['RI', 'Rhode Island'], ['SC', 'South Carolina'], ['SD', 'South Dakota'],
  ['TN', 'Tennessee'], ['TX', 'Texas'], ['UT', 'Utah'], ['VT', 'Vermont'], ['VA', 'Virginia'],
  ['WA', 'Washington'], ['WV', 'West Virginia'], ['WI', 'Wisconsin'], ['WY', 'Wyoming'],
].map(([code, name]) => [code, `${code} - ${name}`]);

export const ZIP = {
  Max: '10',
  Pattern: '^[0-9]{5}(-[0-9]{4})?$',
  'Pattern Error Message': 'Please enter a valid ZIP Code',
  'Input Mode': 'numeric',
};

// US number, optional separators (325-888-3284 / 325.888.3284 / 3258883284). Browsers compile
// `pattern` with the `v` flag: `-` ( ) must be escaped inside a character class.
export const PHONE = {
  Pattern: '^[0-9]{3}[\\s.\\-]?[0-9]{3}[\\s.\\-]?[0-9]{4}$',
  'Pattern Error Message': 'Please enter a valid phone number',
};

// /profile/coach-types
export const COACH_TYPES = [
  ['FT_PROF_COACH', 'Full-time Professional Coach (30+ hours)'],
  ['PT_PROF_COACH', 'Part-Time Professional Coach (< 30 hours)'],
  ['COLLEGE_COACH', 'College Coach'], ['SCHOOL_COACH', 'School Coach'],
  ['VOLUNTEER_OR_EMERGING_COACH', 'Volunteer or Emerging Coach'],
  ['PARENT_GUARDIAN_COACH', 'Parent / Guardian Coach'],
];

// /profile/coach-provider-types: SCHOOL_COACH → these three; every other type → SCHOOL_PARTNER
export const SCHOOL_TYPES = [
  ['PE_TEACHER', 'PE Teacher'], ['TEAM_COACH', 'Team Coach'], ['SCHOOL_PARTNER', 'School Partner'],
];

// the source account Settings form's static options (genderIdentity / raceEthnicity)
export const GENDERS = [
  ['MALE', 'Man'], ['FEMALE', 'Woman'], ['TRANSGENDER', 'Transgender'], ['NON_BINARY', 'Non-Binary'],
  ['PREFER_NOT_TO_ANSWER', 'Prefer not to answer'],
];
export const RACES = [
  ['ETHNAFRA', 'Black or African American'], ['ETHNAMIN', 'American Indian or Alaska Native'],
  ['ETHNASIA', 'Asian'], ['ETHNWHIT', 'White (Not Hispanic or Latino)'], ['ETHNHISP', 'Hispanic or Latino'],
  ['ETHNHAWA', 'Native Hawaiian or Other Pacific Islander'], ['ETHNOTHR', 'Other'],
  ['ETHNTWOM', 'Two or More Races'], ['ETHNOTSAY', 'Prefer Not to Say'],
];

/**
 * Address verification pop-up row (blocks/form/components/wizard/address-check.js): place it right
 * ABOVE the address it checks. Wording = the source page's v-form-address-check attributes
 * (forms) or the Join wizard's (wizard: no "a", "." and Accept instead of Continue).
 */
export const addressCheckRow = (Name, Fieldset, title, { wizard = false } = {}) => ({
  Name,
  Type: 'plain-text',
  richText: 'true',
  Fieldset,
  Style: wizard ? 'wizard-address-check' : 'address-check',
  Value: `<h2>${title}</h2><ul>${[
    wizard ? 'We found similar address. Please verify your address below.' : 'We found a similar address. Please verify your address below.',
    wizard ? 'No address found. Would you like to continue with this address.' : 'No address found. Would you like to continue with this address?',
    'Use this address',
    'Use the address you entered',
    wizard ? 'Accept' : 'Continue',
    'Cancel',
  ].map((line) => `<li>${line}</li>`).join('')}</ul>`,
});

/**
 * Page gate (source conditional containers, migration-work/source-logic/forms-and-gates.md): a
 * white message card (Style `account-gate`) shown by a rule on the visitor's segment; with
 * "leave out by user" (blocks/form/user-rules.js) only the matching card reaches the page.
 */
export const gateRow = (Name, expression, title, html, link) => ({
  Name,
  Type: 'plain-text',
  richText: 'true',
  Style: 'account-gate',
  Visible: 'false',
  'Visible Expression': expression,
  Value: `<h2>${title}</h2>${html}${link ? `<p><a href="${link.href}">${link.label}</a></p>` : ''}`,
});

/** sign-in parked until USTA sign-in works on our site (Phase 2): signed-out visitors see forms */
export const PARKED = 'signInParked = "yes"';
export const parkedRow = {
  Name: 'signInParked', Type: 'hidden', Value: 'yes', 'API Name': '-',
};

/**
 * Top-level sections + submit of `rows` only when `expression` holds (or signed out + parked).
 * A section's own rule (e.g. "Add School Information" = `addNewSchool = true()`) is kept: both
 * must hold.
 */
export const gateContent = (rows, expression) => rows.map((r) => {
  if (r.Fieldset || !(r.Style?.includes('account-section') || r.Type === 'submit')) return r;
  const gate = `or(${expression}, and(userState = "signedout", ${PARKED}))`;
  const own = r['Visible Expression'];
  return { ...r, Visible: 'false', 'Visible Expression': own ? `and(${gate}, ${own})` : gate };
});

/* Safe Play pop-ups (blocks/form/safe-play.js) — wording = the source pages' attributes. The
   rows need the hidden rows `userIsSafePlayApproved` (+ `userIsMember` for the approved one). */
const USTA_SAFE_PLAY = 'https://www.usta.com/en/home/safe-play/check-your-status.html';
export const safePlayRequiredRow = (Fieldset) => ({
  Name: 'safePlayRequired',
  Type: 'plain-text',
  richText: 'true',
  Fieldset,
  Style: 'safe-play-required',
  'Visible Expression': 'not(userIsSafePlayApproved = true())',
  Value: [
    '<h2>Safe Play Approval Required</h2>',
    '<p><strong>In order to purchase a USTA Coaching Rally, Pro, or Pro Plus membership, you must first be Safe Play approved.</strong></p>',
    '<p>After completing and receiving approval for Safe Play, you can return to purchase your package and unlock your USTA Coaching benefits.</p>',
    `<ol>${['Visit www.usta.com/safeplay and log in, if necessary.', 'Watch Safe Sport course', 'Complete Background Check', 'Come back to USTACoaching.com to complete your membership purchase']
      .map((step) => `<li>${step}</li>`).join('')}</ol>`,
    `<p><a href="${USTA_SAFE_PLAY}">Get started with Safe Play</a></p>`,
  ].join(''),
});
export const safePlayApprovedRows = (Fieldset) => [
  { Name: 'userIsSafePlayApproved', Type: 'hidden', ...(Fieldset ? { Fieldset } : {}) },
  { Name: 'userIsMember', Type: 'hidden', ...(Fieldset ? { Fieldset } : {}) },
  {
    Name: 'safePlayApproved',
    Type: 'plain-text',
    richText: 'true',
    ...(Fieldset ? { Fieldset } : {}),
    Style: 'safe-play-approved',
    'Visible Expression': 'and(userIsSafePlayApproved = true(), not(userIsMember = true()))',
    Value: '<h2>Safe Play Approved</h2><p><strong>Congratulations on your Safe Play approval</strong></p><p>You can now proceed to purchase a USTA Coaching package.</p><p><a href="#join">Join</a></p>',
  },
];
