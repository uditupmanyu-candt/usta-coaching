/*
 * course-filter — access rules (pure, no DOM, no network).
 *
 * Mirrors the source site's VCourse / VCourseList lock logic. Nothing here
 * writes or stores anything: the lock is recomputed from the course, the
 * authored rules (the DA sheet row, kept on `course.rules`) and the signed-in
 * user's data on every page load. Safe Play, badges, packages and completions
 * are changed by the systems that own them.
 */

export const DEVELOPMENT_BADGE = 'USTA Development Coach Badge';
export const SAFE_PLAY_APPROVED = 'APPROVED';
export const BASELINE_PACKAGE = 'BASELINE';
export const MEMBERSHIP_ACTIVE = ['ACTIVE', 'CANCELED/PENDING_EXPIRATION', 'SUSPENDED'];

// values of the sheet's `constraint` column
export const CONSTRAINT_BADGE = 'isDevelopmentBadgeRequired';
export const CONSTRAINT_COURSE = 'isSpecificCourseRequired';
// `logicalOperator` "||" = any one required course unlocks; anything else = all
export const OPERATOR_ANY = '||';

/**
 * The DA sheet stores the authoring labels ("Development Badge Required",
 * "Specific Course Required", "OR" / "AND"); the source's code uses
 * isDevelopmentBadgeRequired / isSpecificCourseRequired and "||". Accept both.
 */
export function normalizeConstraint(value) {
  const v = String(value || '').trim().toLowerCase().replace(/[\s_-]+/g, '');
  if (v === 'isdevelopmentbadgerequired' || v === 'developmentbadgerequired') return CONSTRAINT_BADGE;
  if (v === 'isspecificcourserequired' || v === 'specificcourserequired') return CONSTRAINT_COURSE;
  return '';
}

export function normalizeOperator(value) {
  const v = String(value || '').trim().toLowerCase();
  return v === '||' || v === 'or' ? OPERATOR_ANY : '&&';
}

/** Whole years between a date of birth and `now` (the source's moment diff in years). */
export function ageInYears(dateOfBirth, now = new Date()) {
  const dob = new Date(dateOfBirth);
  if (Number.isNaN(dob.getTime())) return null;
  let years = now.getFullYear() - dob.getFullYear();
  const beforeBirthday = now.getMonth() < dob.getMonth()
    || (now.getMonth() === dob.getMonth() && now.getDate() < dob.getDate());
  if (beforeBirthday) years -= 1;
  return years;
}

/** True when the membership status counts as an active membership (source isActiveMembership). */
export const hasActiveMembership = (user) => !!user
  && MEMBERSHIP_ACTIVE.includes(user.membershipStatus);

const NO_LOCK = Object.freeze({
  locked: false,
  safePlay: false,
  badge: false,
  package: false,
  course: false,
  labelKey: '',
  showUnlockNote: true, // signed out: the source shows the unlock note to everyone
});

/**
 * Lock label key (a key of the labels table), in the source's precedence order.
 * `constraint` = the badge or the specific-course lock (they share one label slot).
 */
export function lockLabelKey({
  safePlay, badge, package: pkg, course,
}) {
  const constraint = badge || course;
  if (safePlay && constraint && pkg) return 'completeAll';
  if (safePlay && constraint) return 'completeSafePlayAndConstraint';
  if (constraint && pkg) return 'completeConstraintAndRally';
  if (safePlay && pkg) return 'completeSafePlayAndRally';
  if (safePlay) return 'completeSafePlay';
  if (constraint) return 'completeConstraint';
  if (pkg) return 'upgradeToRallyPackage';
  return '';
}

/**
 * Evaluates the four locks for one course.
 *
 * @param {object} course  { api: LMS course, rules: authored rules } (see toCourse)
 * @param {object|null} user  null when signed out (no locks); otherwise
 *   { dateOfBirth, safePlayStatus, packageCode, membershipStatus, completedBadges[] }
 * @param {object} completed  required-course status by code: true = COMPLETED,
 *   false = not completed, undefined = unknown (lookup failed → locked, as the source)
 * @param {Date} now  injectable clock for tests
 * @returns {{locked:boolean, safePlay:boolean, badge:boolean, package:boolean,
 *   course:boolean, labelKey:string, showUnlockNote:boolean}}
 */
export function evaluateLocks(course, user, completed = {}, now = new Date()) {
  if (!user) return NO_LOCK;
  const { api = {}, rules = {} } = course;

  const age = user.dateOfBirth ? ageInYears(user.dateOfBirth, now) : null;
  const isUnder18 = age !== null && age < 18;

  // an empty status never locks (source: `isSafePlayRequired && status && status !== APPROVED`)
  const safePlay = !(isUnder18 && rules.ignoreSafePlayForMinors)
    && !!api.isSafePlayRequired
    && !!user.safePlayStatus
    && user.safePlayStatus !== SAFE_PLAY_APPROVED;

  const badge = rules.constraint === CONSTRAINT_BADGE
    && !(user.completedBadges || []).includes(DEVELOPMENT_BADGE);

  const hasPackage = !!user.packageCode && user.packageCode !== BASELINE_PACKAGE;
  const pkg = !!rules.isAdvancedMembershipRequired && !hasPackage;

  let specific = false;
  const codes = rules.requiredCourseCodes || [];
  if (rules.constraint === CONSTRAINT_COURSE && codes.length) {
    const results = codes.map((code) => completed[code]);
    if (results.includes(undefined)) {
      specific = true; // a failed lookup keeps the card locked (source behaviour)
    } else if (rules.logicalOperator === OPERATOR_ANY) {
      specific = results.every((done) => !done);
    } else {
      specific = results.some((done) => !done);
    }
  }

  const flags = {
    safePlay, badge, package: pkg, course: specific,
  };
  // a completed course is never shown locked (source isLocked)
  const locked = (safePlay || badge || pkg || specific) && !api.completionDate;
  return {
    ...flags,
    locked,
    labelKey: locked ? lockLabelKey(flags) : '',
    // source: the unlock note shows while signed out or when the badge, course or
    // package lock applies (a Safe Play-only lock shows no note)
    showUnlockNote: badge || specific || pkg,
  };
}
