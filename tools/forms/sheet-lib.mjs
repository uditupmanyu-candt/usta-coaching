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
  'Next Label', 'Step Error Message', 'API Name', 'API Type'];

/**
 * Adds the USTA API mapping to a sheet (read by blocks/form/api-request.js):
 * - requests: [{ value: 'PUT /v1/…[ | body=… | with=…]', in: '<fieldset Name>' | undefined }]
 * - noSend:   field Names that are not part of the request (API Name "-")
 * - constants:[{ Name, Value, in }] hidden fixed values (e.g. a country code)
 * - types:    { <Name>: 'integer' | 'boolean' | … } (API Type)
 * Hidden rows go right after their fieldset row (or first, for the whole form).
 */
export function apiMap(rows, {
  requests = [], noSend = [], constants = [], types = {},
} = {}) {
  const out = rows.map((r) => ({
    ...r,
    ...(noSend.includes(r.Name) && r.Type !== 'fieldset' ? { 'API Name': '-' } : {}),
    ...(types[r.Name] ? { 'API Type': types[r.Name] } : {}),
  }));
  const hidden = [
    ...requests.map((q) => ({
      Name: 'api.request', Type: 'hidden', Value: q.value, Fieldset: q.in,
    })),
    ...constants.map((c) => ({
      Name: c.Name, Type: 'hidden', Value: c.Value, Fieldset: c.in,
    })),
  ];
  hidden.forEach((h) => {
    const at = h.Fieldset ? out.findIndex((r) => r.Name === h.Fieldset && r.Type === 'fieldset') : -1;
    if (h.Fieldset && at < 0) throw new Error(`apiMap: no fieldset ${h.Fieldset}`);
    out.splice(at + 1, 0, h);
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

export async function writeSheet(name, rows) {
  await mkdir(OUT, { recursive: true });
  await writeFile(join(OUT, `${name}.json`), `${JSON.stringify(sheet(rows), null, 2)}\n`);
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
