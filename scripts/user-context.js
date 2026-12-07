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
 * The rules are the source site's own predicates (migration-work/source-logic/*.md, read from
 * clientlib-vue 2026-12-02; fields confirmed by USTA: membership.status, membership.packageCode,
 * safePlayStatus, dateOfBirth). "Active" means three things on the source:
 * - `userIsMember` / userState "active" = ACTIVE or CANCELED/PENDING_EXPIRATION
 *   (purchase, benefits, the Join wizard's provider steps, Edit Profile / Achievements)
 * - `userHasAccess` = the above or SUSPENDED (learning, My Schools, Team / PE / Partner pages)
 * - `userHasMembership` = any membership record, even LAPSED / INACTIVE (onboarding teaser)
 * - paid package = (active or SUSPENDED) and packageCode RALLY / PRO / PRO_PLUS
 * - Safe Play ok = safePlayStatus APPROVED
 * - age = whole years since dateOfBirth (source adapt `age`)
 * This only decides what is put on the page. The USTA APIs enforce every rule themselves.
 */
const STORAGE_KEY = 'form-preview-as';

// fake /profile/lightweight responses (demo / QA only)
const PERSONAS = {
  'signed-out': { label: 'Signed out', profile: null },
  'no-membership': { label: 'Signed in, no membership', profile: { dateOfBirth: '1990-11-27', safePlayStatus: 'NOTSTARTED', membership: {} } },
  'approved-no-membership': {
    label: 'Safe Play approved, no membership',
    profile: { dateOfBirth: '1990-11-27', safePlayStatus: 'APPROVED', membership: {} },
  },
  baseline: {
    label: 'Baseline member',
    profile: {
      dateOfBirth: '1990-11-27', safePlayStatus: 'NOTSTARTED', coachType: 'PARENT_GUARDIAN_COACH', membership: { status: 'ACTIVE', packageCode: 'BASELINE' },
    },
  },
  rally: {
    label: 'Rally member',
    profile: {
      dateOfBirth: '1990-11-27', safePlayStatus: 'APPROVED', coachType: 'VOLUNTEER_OR_EMERGING_COACH', membership: { status: 'ACTIVE', packageCode: 'RALLY' },
    },
  },
  pro: {
    label: 'Pro member',
    profile: {
      dateOfBirth: '1990-11-27', safePlayStatus: 'APPROVED', coachType: 'PT_PROF_COACH', membership: { status: 'ACTIVE', packageCode: 'PRO' },
    },
  },
  'pro-plus': {
    label: 'Pro Plus member',
    profile: {
      dateOfBirth: '1990-11-27', safePlayStatus: 'APPROVED', coachType: 'FT_PROF_COACH', membership: { status: 'ACTIVE', packageCode: 'PRO_PLUS' },
    },
  },
  'pending-expiration': {
    label: 'Pro member, cancelled (active until it ends)',
    profile: {
      dateOfBirth: '1990-11-27', safePlayStatus: 'APPROVED', coachType: 'COLLEGE_COACH', membership: { status: 'CANCELED/PENDING_EXPIRATION', packageCode: 'PRO' },
    },
  },
  lapsed: { label: 'Lapsed member (expired)', profile: { dateOfBirth: '1990-11-27', safePlayStatus: 'APPROVED', membership: { status: 'LAPSED', packageCode: 'PRO' } } },
  suspended: { label: 'Suspended member (Safe Play)', profile: { dateOfBirth: '1990-11-27', safePlayStatus: 'EXPIRED', membership: { status: 'SUSPENDED', packageCode: 'RALLY' } } },
  inactive: { label: 'Inactive membership', profile: { dateOfBirth: '1990-11-27', safePlayStatus: 'NOTSTARTED', membership: { status: 'INACTIVE', packageCode: 'BASELINE' } } },
  canceled: { label: 'Cancelled membership', profile: { dateOfBirth: '1990-11-27', safePlayStatus: 'NOTSTARTED', membership: { status: 'CANCELED', packageCode: 'RALLY' } } },
  'under-18': { label: 'Under 18, no membership', profile: { dateOfBirth: '2011-05-01', safePlayStatus: 'NOTSTARTED', membership: {} } },
  'school-partner': {
    label: 'Pro member, school partner (invitations received)',
    profile: {
      dateOfBirth: '1990-11-27',
      safePlayStatus: 'APPROVED',
      coachType: 'SCHOOL_COACH',
      membership: { status: 'ACTIVE', packageCode: 'PRO' },
      schoolInfo: { isSchoolPartner: true, hasReceivedInvitations: true },
      providerTypes: ['SCHOOL_PARTNER'],
    },
  },
  'new-school-partner': {
    label: 'Rally member, school partner (no invitations yet)',
    profile: {
      dateOfBirth: '1990-11-27',
      safePlayStatus: 'APPROVED',
      coachType: 'SCHOOL_COACH',
      membership: { status: 'ACTIVE', packageCode: 'RALLY' },
      schoolInfo: { isSchoolPartner: true },
      providerTypes: ['SCHOOL_PARTNER'],
    },
  },
  'school-coach': {
    label: 'Pro member, PE teacher + school team coach',
    profile: {
      dateOfBirth: '1990-11-27',
      safePlayStatus: 'APPROVED',
      coachType: 'SCHOOL_COACH',
      membership: { status: 'ACTIVE', packageCode: 'PRO' },
      schoolInfo: { isPeTeacher: true, hasSentInvitations: true },
      providerTypes: ['PE_TEACHER', 'TEAM_COACH'],
    },
  },
};

export const PERSONA_NAMES = Object.keys(PERSONAS);

const ACTIVE = ['ACTIVE', 'CANCELED/PENDING_EXPIRATION'];
const PAID = ['RALLY', 'PRO', 'PRO_PLUS'];
// source TIER_ORDER (downgrade guard, tier cards): -1 = no package
const TIER_ORDER = ['BASELINE', 'RALLY', 'PRO', 'PRO_PLUS'];

/** whole years since a yyyy-mm-dd date, in local time (null when missing / invalid) */
function age(dateOfBirth) {
  const [y, m, d] = String(dateOfBirth || '').split('-').map(Number);
  if (!y || !m || !d) return null;
  const now = new Date();
  let years = now.getFullYear() - y;
  // before this year's birthday (local calendar: a `new Date('yyyy-mm-dd')` would be UTC midnight)
  if (now.getMonth() + 1 < m || (now.getMonth() + 1 === m && now.getDate() < d)) years -= 1;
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
      userIsSignedIn: false,
      userState: 'signedout',
      userMembershipStatus: '',
      userPackage: '',
      userPackageCode: '',
      userTierOrder: -1,
      userIsMember: false,
      userHasAccess: false,
      userHasMembership: false,
      userIsPaid: false,
      userSafePlay: '',
      userIsSafePlayApproved: false,
      userAge: -1,
      userIsUnder18: false,
      userCoachType: '',
      userIsSchoolPartner: false,
      userIsPeTeacher: false,
      userHasReceivedInvitations: false,
      userHasSentInvitations: false,
    };
  }
  const status = profile.membership?.status || '';
  const pkg = profile.membership?.packageCode || '';
  let state = 'none';
  if (ACTIVE.includes(status)) state = 'active';
  else if (status === 'LAPSED') state = 'lapsed';
  else if (status === 'SUSPENDED') state = 'suspended';
  const years = age(profile.dateOfBirth);
  const hasPackage = state !== 'none';
  return {
    userIsSignedIn: true,
    userState: state,
    userMembershipStatus: status,
    userPackage: hasPackage ? pkg : '',
    // the package code whatever the status (source hasBaselineMembershipOnly, QO-16)
    userPackageCode: pkg,
    userTierOrder: hasPackage ? TIER_ORDER.indexOf(pkg) : -1,
    userIsMember: state === 'active',
    userHasAccess: state === 'active' || state === 'suspended',
    userHasMembership: !!status,
    userIsPaid: (state === 'active' || state === 'suspended') && PAID.includes(pkg),
    userSafePlay: profile.safePlayStatus || '',
    userIsSafePlayApproved: profile.safePlayStatus === 'APPROVED',
    userAge: years ?? -1,
    userIsUnder18: years !== null && years < 18,
    userCoachType: profile.coachType || '',
    // not in /profile/lightweight (USTA): Phase 2 reads GET /profile/me/school-partner/info
    // (SchoolMeInfoResponse) on the pages that use these values (My Schools)
    userIsSchoolPartner: !!profile.schoolInfo?.isSchoolPartner,
    userIsPeTeacher: !!profile.schoolInfo?.isPeTeacher,
    userHasReceivedInvitations: !!profile.schoolInfo?.hasReceivedInvitations,
    userHasSentInvitations: !!profile.schoolInfo?.hasSentInvitations,
  };
}

/** "preview as" is allowed on local and preview hosts only — never live / production. */
export function previewAllowed() {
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
