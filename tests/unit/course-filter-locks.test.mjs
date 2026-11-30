import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  evaluateLocks, ageInYears, lockLabelKey, DEVELOPMENT_BADGE, normalizeConstraint, normalizeOperator,
} from '../../blocks/course-filter/locks.js';
import { label, setLabels, LABEL_ROWS } from '../../blocks/course-filter/labels.js';

const NOW = new Date('2026-11-27T12:00:00Z');
const rules = (over = {}) => ({
  isAdvancedMembershipRequired: false,
  ignoreSafePlayForMinors: false,
  constraint: '',
  requiredCourseCodes: [],
  logicalOperator: '',
  ...over,
});
const course = (api = {}, r = {}) => ({ api: { isSafePlayRequired: false, ...api }, rules: rules(r) });
const user = (over = {}) => ({
  dateOfBirth: '1990-05-01',
  safePlayStatus: 'APPROVED',
  packageCode: 'RALLY',
  membershipStatus: 'ACTIVE',
  completedBadges: [],
  ...over,
});
const lock = (c, u, done) => evaluateLocks(c, u, done, NOW);

test('signed out: never locked, unlock note shown', () => {
  const r = lock(course({ isSafePlayRequired: true }, { isAdvancedMembershipRequired: true }), null);
  assert.equal(r.locked, false);
  assert.equal(r.showUnlockNote, true);
});

test('safe play: NOTSTARTED / PENDING / NOTAPPROVED / EXPIRED lock, APPROVED and empty do not', () => {
  const c = course({ isSafePlayRequired: true });
  ['NOTSTARTED', 'PENDING', 'NOTAPPROVED', 'EXPIRED'].forEach((s) => {
    assert.equal(lock(c, user({ safePlayStatus: s })).safePlay, true, s);
  });
  assert.equal(lock(c, user({ safePlayStatus: 'APPROVED' })).safePlay, false);
  assert.equal(lock(c, user({ safePlayStatus: '' })).safePlay, false);
  assert.equal(lock(c, user({ safePlayStatus: null })).safePlay, false);
});

test('safe play: only courses that require it', () => {
  assert.equal(lock(course({ isSafePlayRequired: false }), user({ safePlayStatus: 'NOTSTARTED' })).safePlay, false);
});

test('safe play: under 18 exempt only when the course ignores it for minors', () => {
  const minor = user({ dateOfBirth: '2012-01-01', safePlayStatus: 'NOTSTARTED' });
  assert.equal(lock(course({ isSafePlayRequired: true }, { ignoreSafePlayForMinors: true }), minor).safePlay, false);
  assert.equal(lock(course({ isSafePlayRequired: true }, { ignoreSafePlayForMinors: false }), minor).safePlay, true);
  const adult = user({ safePlayStatus: 'NOTSTARTED' });
  assert.equal(lock(course({ isSafePlayRequired: true }, { ignoreSafePlayForMinors: true }), adult).safePlay, true);
});

test('badge lock: needs the exact development badge', () => {
  const c = course({}, { constraint: 'isDevelopmentBadgeRequired' });
  assert.equal(lock(c, user()).badge, true);
  assert.equal(lock(c, user({ completedBadges: ['Something else'] })).badge, true);
  assert.equal(lock(c, user({ completedBadges: [DEVELOPMENT_BADGE] })).badge, false);
  assert.equal(lock(course(), user()).badge, false);
});

test('package lock: empty or BASELINE locks, any other package unlocks', () => {
  const c = course({}, { isAdvancedMembershipRequired: true });
  assert.equal(lock(c, user({ packageCode: null })).package, true);
  assert.equal(lock(c, user({ packageCode: 'BASELINE' })).package, true);
  ['RALLY', 'PRO', 'PRO_PLUS'].forEach((p) => assert.equal(lock(c, user({ packageCode: p })).package, false, p));
  assert.equal(lock(course(), user({ packageCode: null })).package, false);
});

test('required course "||": any one completed code unlocks', () => {
  const c = course({}, {
    constraint: 'isSpecificCourseRequired',
    requiredCourseCodes: ['DEP-B1005', 'DEP-B1005-GC'],
    logicalOperator: '||',
  });
  assert.equal(lock(c, user(), { 'DEP-B1005': false, 'DEP-B1005-GC': false }).course, true);
  assert.equal(lock(c, user(), { 'DEP-B1005': true, 'DEP-B1005-GC': false }).course, false);
  assert.equal(lock(c, user(), { 'DEP-B1005': false, 'DEP-B1005-GC': true }).course, false);
});

test('required course "&&" (or any other operator): all codes must be completed', () => {
  ['&&', ''].forEach((operator) => {
    const c = course({}, {
      constraint: 'isSpecificCourseRequired', requiredCourseCodes: ['A', 'B'], logicalOperator: operator,
    });
    assert.equal(lock(c, user(), { A: true, B: false }).course, true);
    assert.equal(lock(c, user(), { A: true, B: true }).course, false);
  });
});

test('required course: unknown status (failed lookup) keeps the card locked; no codes never locks', () => {
  const c = course({}, { constraint: 'isSpecificCourseRequired', requiredCourseCodes: ['A', 'B'], logicalOperator: '||' });
  assert.equal(lock(c, user(), { A: true }).course, true);
  const none = course({}, { constraint: 'isSpecificCourseRequired', requiredCourseCodes: [] });
  assert.equal(lock(none, user(), {}).course, false);
});

test('a completed course is never shown locked', () => {
  const c = course({ isSafePlayRequired: true, completionDate: '2026-01-01' });
  const r = lock(c, user({ safePlayStatus: 'NOTSTARTED' }));
  assert.equal(r.locked, false);
  assert.equal(r.labelKey, '');
});

test('label precedence matches the source', () => {
  const k = (safePlay, badge, pkg, cs) => lockLabelKey({
    safePlay, badge, package: pkg, course: cs,
  });
  assert.equal(k(true, true, true, false), 'completeAll');
  assert.equal(k(true, false, true, true), 'completeAll');
  assert.equal(k(true, true, false, false), 'completeSafePlayAndConstraint');
  assert.equal(k(false, true, true, false), 'completeConstraintAndRally');
  assert.equal(k(true, false, true, false), 'completeSafePlayAndRally');
  assert.equal(k(true, false, false, false), 'completeSafePlay');
  assert.equal(k(false, false, false, true), 'completeConstraint');
  assert.equal(k(false, false, true, false), 'upgradeToRallyPackage');
  assert.equal(k(false, false, false, false), '');
});

test('unlock note: shown for badge/course/package locks, not for a Safe Play-only lock', () => {
  const sp = lock(course({ isSafePlayRequired: true }), user({ safePlayStatus: 'NOTSTARTED' }));
  assert.equal(sp.locked, true);
  assert.equal(sp.showUnlockNote, false);
  const pk = lock(course({}, { isAdvancedMembershipRequired: true }), user({ packageCode: null }));
  assert.equal(pk.showUnlockNote, true);
});

test('real fragments: Applied Coaching Skills combines safe play + course + package', () => {
  const acs = course({ isSafePlayRequired: true }, {
    isAdvancedMembershipRequired: true,
    constraint: 'isSpecificCourseRequired',
    requiredCourseCodes: ['DEP-B1005', 'DEP-B1005-GC'],
    logicalOperator: '||',
  });
  const r = lock(acs, user({ safePlayStatus: 'NOTSTARTED', packageCode: 'BASELINE' }), { 'DEP-B1005': false, 'DEP-B1005-GC': false });
  assert.equal(r.labelKey, 'completeAll');
});

test('ageInYears handles birthdays and bad input', () => {
  assert.equal(ageInYears('2008-11-27', NOW), 18);
  assert.equal(ageInYears('2008-11-28', NOW), 17);
  assert.equal(ageInYears('not a date', NOW), null);
});

test('sheet labels and source constants normalize to the same values', () => {
  assert.equal(normalizeConstraint('Development Badge Required'), 'isDevelopmentBadgeRequired');
  assert.equal(normalizeConstraint('isDevelopmentBadgeRequired'), 'isDevelopmentBadgeRequired');
  assert.equal(normalizeConstraint('Specific Course Required'), 'isSpecificCourseRequired');
  assert.equal(normalizeConstraint('isSpecificCourseRequired'), 'isSpecificCourseRequired');
  assert.equal(normalizeConstraint(''), '');
  assert.equal(normalizeConstraint('something else'), '');
  assert.equal(normalizeOperator('OR'), '||');
  assert.equal(normalizeOperator('||'), '||');
  assert.equal(normalizeOperator('AND'), '&&');
  assert.equal(normalizeOperator(''), '&&');
});

test('labels: built-in text, {name} fill, language fallback', () => {
  setLabels([]);
  assert.equal(label('completeSafePlay', 'English'), 'Complete Safe Play to Access');
  assert.equal(label('completeSafePlay', 'Spanish'), 'Completa Safe Play para obtener acceso');
  assert.equal(label('completeConstraint', 'English', 'Associate 1'), 'Complete the Associate 1 to Access');
  assert.equal(label('completeConstraint', 'English'), 'Complete the Development Coach Badge to Access');
  assert.equal(label('startCourse', 'French'), 'Start Course'); // unknown language -> English
  assert.equal(label('nope', 'English'), '');
});

test('labels: sheet rows override per language, blanks fall back, reset on each call', () => {
  setLabels([
    { key: 'startCourse', English: 'Begin', Spanish: '' },
    { key: 'lockerNameDefault', English: 'Dev Badge', Spanish: 'Insignia' },
    { key: '', English: 'ignored' },
  ]);
  assert.equal(label('startCourse', 'English'), 'Begin');
  assert.equal(label('startCourse', 'Spanish'), 'Iniciar curso'); // blank cell -> built-in
  assert.equal(label('completeSafePlayAndConstraint', 'Spanish'), 'Completa Safe Play y la Insignia para obtener acceso');
  setLabels([]);
  assert.equal(label('startCourse', 'English'), 'Start Course');
});

test('labels: every row has a key and both languages', () => {
  LABEL_ROWS.forEach((r) => assert.ok(r.key && r.English && r.Spanish, r.key));
  assert.equal(new Set(LABEL_ROWS.map((r) => r.key)).size, LABEL_ROWS.length);
});
