/*
 * course-filter — the signed-in user's data (read-only).
 *
 * Reads the same endpoints as the source site's course list and normalizes them
 * for evaluateLocks (locks.js). Nothing is written, cached or stored: the data is
 * fetched on every page load so a user who just finished Safe Play, a course or a
 * badge sees the unlocked card on the next load.
 *
 *   GET /profile/lightweight                  safePlayStatus, dateOfBirth, membership.*
 *   GET /lms/courses/me/achievements          completedBadges[]
 *   GET /lms/courses/me/all                   the course list with startDate / completionDate
 *   GET /lms/courses/me/{code}/status         { status: "COMPLETED" } per required course
 *
 * Signed out = the profile call is not OK (or fails, e.g. cross-origin without
 * credentials): the block then shows the public view with no locks.
 *
 * Test personas (?mockUser=<id>) are honoured only where `allowMock` is true
 * (localhost and the -dev site), never on the production site.
 */

// Same host the public course list uses. The base for the profile endpoints was
// not confirmed from the source; keep both here so they change in one place.
const API_BASE = 'https://services.ustacoaching.com/v1';
const PROFILE_BASE = API_BASE;

const CODE_PATTERN = /^[A-Za-z0-9_-]+$/;

const getJson = async (url) => {
  const resp = await fetch(url, { credentials: 'include' });
  if (!resp.ok) throw new Error(`${resp.status}`);
  return resp.json();
};

/** Course codes the sheet requires, deduplicated, valid for use in a URL path. */
export const requiredCodes = (courses) => [...new Set(courses
  .filter((c) => c.rules.constraint === 'isSpecificCourseRequired')
  .flatMap((c) => c.rules.requiredCourseCodes))].filter((code) => CODE_PATTERN.test(code));

/** Normalizes the lightweight profile + achievements into the shape locks.js reads. */
export function normalizeUser(profile = {}, achievements = {}) {
  const membership = profile.membership || {};
  return {
    dateOfBirth: profile.dateOfBirth || null,
    safePlayStatus: profile.safePlayStatus || '',
    packageCode: membership.packageCode || null,
    membershipStatus: membership.status || null,
    completedBadges: Array.isArray(achievements.completedBadges)
      ? achievements.completedBadges : [],
  };
}

async function loadMock(id) {
  const { default: MOCK_USERS } = await import('./mock-users.js');
  const persona = MOCK_USERS[id];
  if (!persona) return null;
  const completed = new Set(persona.completedCodes || []);
  return {
    user: persona.user,
    myCourses: null,
    courseStatus: async (code) => completed.has(code),
  };
}

/**
 * @returns {Promise<null | {user: object, myCourses: object|null,
 *   courseStatus: (code: string) => Promise<boolean|undefined>}>}
 *   null = signed out.
 */
export async function loadUserState({ allowMock = false } = {}) {
  const mockId = new URLSearchParams(window.location.search).get('mockUser');
  if (mockId && allowMock) return loadMock(mockId);

  let profile;
  try {
    profile = await getJson(`${PROFILE_BASE}/profile/lightweight`);
  } catch (e) {
    return null; // signed out (401) or the API is not reachable with credentials
  }

  const [achievements, myCourses] = await Promise.all([
    getJson(`${API_BASE}/lms/courses/me/achievements`).catch(() => ({})),
    getJson(`${API_BASE}/lms/courses/me/all`).catch(() => null),
  ]);

  return {
    user: normalizeUser(profile, achievements),
    myCourses,
    // true = COMPLETED, false = not, undefined = lookup failed (card stays locked)
    courseStatus: async (code) => {
      try {
        const data = await getJson(`${API_BASE}/lms/courses/me/${encodeURIComponent(code)}/status`);
        return data?.status === 'COMPLETED';
      } catch (e) {
        return undefined;
      }
    },
  };
}

/** Statuses of all required codes, fetched once each, as { code: true|false|undefined }. */
export async function loadCompleted(state, codes) {
  const entries = await Promise.all(
    codes.map(async (code) => [code, await state.courseStatus(code)]),
  );
  return Object.fromEntries(entries);
}
