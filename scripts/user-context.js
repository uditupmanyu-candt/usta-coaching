/**
 * User context for forms — the segment values a form sheet's rules can use (`userState`,
 * `userPackage`, `userIsMember`…). Forms vary by SEGMENT (membership status, package, Safe Play,
 * age, school partner), never per person: the person's own values come from the form's API prefill.
 *
 * Source of the values:
 * - Phase 2: the signed-in visitor's `GET /profile/lightweight` (one cached call per page).
 * - Demo / QA ("preview as"): `?as=<persona>` on local or *.aem.page preview hosts ONLY — a persona
 *   is a fake /profile/lightweight response, pushed through the same rules as a real one. Never
 *   active on *.aem.live or the production domain. `?as=off` clears it.
 *
 * The rules are the source site's (clientlib-vue / clientlib-base, read 2026-12-01):
 * - active member  = membership.status ACTIVE or CANCELED/PENDING_EXPIRATION (any package)
 * - paid package   = (active or SUSPENDED) and packageCode RALLY / PRO / PRO_PLUS
 * - Safe Play ok   = safePlayStatus APPROVED
 * This only shows / hides UI. The USTA APIs enforce every rule themselves.
 */
const STORAGE_KEY = 'form-preview-as';

// fake /profile/lightweight responses (demo / QA only)
const PERSONAS = {
  'signed-out': { label: 'Signed out', profile: null },
  'no-membership': { label: 'Signed in, no membership', profile: { dateOfBirth: '1990-11-27', safePlayStatus: 'NOTSTARTED', membership: {} } },
  baseline: { label: 'Baseline member', profile: { dateOfBirth: '1990-11-27', safePlayStatus: 'NOTSTARTED', membership: { status: 'ACTIVE', packageCode: 'BASELINE' } } },
  rally: { label: 'Rally member', profile: { dateOfBirth: '1990-11-27', safePlayStatus: 'APPROVED', membership: { status: 'ACTIVE', packageCode: 'RALLY' } } },
  pro: { label: 'Pro member', profile: { dateOfBirth: '1990-11-27', safePlayStatus: 'APPROVED', membership: { status: 'ACTIVE', packageCode: 'PRO' } } },
  'pro-plus': { label: 'Pro Plus member', profile: { dateOfBirth: '1990-11-27', safePlayStatus: 'APPROVED', membership: { status: 'ACTIVE', packageCode: 'PRO_PLUS' } } },
  lapsed: { label: 'Lapsed member (expired)', profile: { dateOfBirth: '1990-11-27', safePlayStatus: 'APPROVED', membership: { status: 'LAPSED', packageCode: 'PRO' } } },
  suspended: { label: 'Suspended member (Safe Play)', profile: { dateOfBirth: '1990-11-27', safePlayStatus: 'EXPIRED', membership: { status: 'SUSPENDED', packageCode: 'RALLY' } } },
  'under-18': { label: 'Under 18, no membership', profile: { dateOfBirth: '2011-05-01', safePlayStatus: 'NOTSTARTED', membership: {} } },
  'school-partner': {
    label: 'Pro member, school partner',
    profile: {
      dateOfBirth: '1990-11-27', safePlayStatus: 'APPROVED', isSchoolPartner: true, membership: { status: 'ACTIVE', packageCode: 'PRO' },
    },
  },
};

export const PERSONA_NAMES = Object.keys(PERSONAS);

const ACTIVE = ['ACTIVE', 'CANCELED/PENDING_EXPIRATION'];
const PAID = ['RALLY', 'PRO', 'PRO_PLUS'];

function age(dateOfBirth) {
  const dob = new Date(dateOfBirth);
  if (Number.isNaN(dob.getTime())) return null;
  const now = new Date();
  let years = now.getFullYear() - dob.getFullYear();
  if (now < new Date(now.getFullYear(), dob.getMonth(), dob.getDate())) years -= 1;
  return years;
}

/**
 * The segment values from a /profile/lightweight response (null = signed out).
 * @param {object|null} profile
 * @returns {Record<string, string|boolean>}
 */
export function contextFromProfile(profile) {
  if (!profile) {
    return {
      userIsSignedIn: false, userState: 'signedout', userPackage: '', userIsMember: false, userIsPaid: false, userSafePlay: '', userIsUnder18: false, userIsSchoolPartner: false,
    };
  }
  const status = profile.membership?.status || '';
  const pkg = profile.membership?.packageCode || '';
  let state = 'none';
  if (ACTIVE.includes(status)) state = 'active';
  else if (status === 'LAPSED') state = 'lapsed';
  else if (status === 'SUSPENDED') state = 'suspended';
  const years = age(profile.dateOfBirth);
  return {
    userIsSignedIn: true,
    userState: state,
    userPackage: state === 'none' ? '' : pkg,
    userIsMember: state === 'active',
    userIsPaid: (state === 'active' || state === 'suspended') && PAID.includes(pkg),
    userSafePlay: profile.safePlayStatus || '',
    userIsUnder18: years !== null && years < 18,
    userIsSchoolPartner: !!profile.isSchoolPartner,
  };
}

/** "preview as" is allowed on local and preview hosts only — never live / production. */
function previewAllowed() {
  const { hostname } = window.location;
  return hostname === 'localhost' || hostname.endsWith('.aem.page');
}

function previewPersona() {
  if (!previewAllowed()) return null;
  try {
    const param = new URLSearchParams(window.location.search).get('as');
    if (param === 'off') sessionStorage.removeItem(STORAGE_KEY);
    else if (param && PERSONAS[param]) sessionStorage.setItem(STORAGE_KEY, param);
    const name = sessionStorage.getItem(STORAGE_KEY);
    return name && PERSONAS[name] ? { name, ...PERSONAS[name] } : null;
  } catch {
    return null;
  }
}

let cached;

/**
 * The user context for this page (cached).
 * @returns {Promise<{ values: Record<string, string|boolean>, persona: object|null }>}
 */
export async function getUserContext() {
  if (!cached) {
    cached = (async () => {
      const persona = previewPersona();
      if (persona) return { values: contextFromProfile(persona.profile), persona };
      // Phase 2: when usta-account.js isSignedIn(), GET …/v1/profile/lightweight with the user's
      // token and return contextFromProfile(response). Until the USTA sign-in works on our hosts,
      // every visitor gets the safe (signed-out) view.
      return { values: contextFromProfile(null), persona: null };
    })();
  }
  return cached;
}
