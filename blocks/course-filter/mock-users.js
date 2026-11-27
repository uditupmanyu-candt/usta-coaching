/*
 * course-filter — FAKE test personas for ?mockUser=<id> (dev hosts only).
 * Lets every lock combination be checked without a login. Contains no real
 * person's data; dates of birth are computed relative to today.
 *
 * e.g. /en/courses?mockUser=new-baseline
 */

import { DEVELOPMENT_BADGE } from './locks.js';

const yearsAgo = (n) => {
  const d = new Date();
  d.setFullYear(d.getFullYear() - n);
  return d.toISOString().slice(0, 10);
};

const base = (over = {}) => ({
  dateOfBirth: yearsAgo(35),
  safePlayStatus: 'NOTSTARTED',
  packageCode: null,
  membershipStatus: 'ACTIVE',
  completedBadges: [],
  ...over,
});

const MOCK_USERS = {
  // free baseline member, nothing done: Safe Play + package locks
  'new-baseline': { user: base() },
  // Safe Play approved but still baseline: only the package locks remain
  'safeplay-baseline': { user: base({ safePlayStatus: 'APPROVED', packageCode: 'BASELINE' }) },
  // Rally member, Safe Play approved, no badge yet: badge-gated courses locked
  'rally-no-badge': { user: base({ safePlayStatus: 'APPROVED', packageCode: 'RALLY' }) },
  // Rally + badge: badge-gated courses open; Applied Coaching Skills still needs a required course
  'rally-badge': {
    user: base({ safePlayStatus: 'APPROVED', packageCode: 'RALLY', completedBadges: [DEVELOPMENT_BADGE] }),
  },
  // everything done
  'pro-complete': {
    user: base({ safePlayStatus: 'APPROVED', packageCode: 'PRO', completedBadges: [DEVELOPMENT_BADGE] }),
    completedCodes: ['DEP-B1005', 'ACC-B1003'],
  },
  // equivalency code only (-GC) satisfies the "||" rule
  'pro-equivalency': {
    user: base({ safePlayStatus: 'APPROVED', packageCode: 'PRO', completedBadges: [DEVELOPMENT_BADGE] }),
    completedCodes: ['DEP-B1005-GC', 'ACC-B1003-GC'],
  },
  // under 18: exempt from Safe Play on courses that ignore it for minors
  minor: { user: base({ dateOfBirth: yearsAgo(15), packageCode: 'RALLY' }) },
  // Safe Play expired
  'safeplay-expired': { user: base({ safePlayStatus: 'EXPIRED', packageCode: 'RALLY' }) },
};

export default MOCK_USERS;
