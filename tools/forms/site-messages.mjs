#!/usr/bin/env node
/**
 * Writes content/drafts/meet/forms/site-messages.json — the wording of the site-wide membership
 * pieces (scripts/membership.js): package-card labels, the header's Upgrade / Renew labels, the
 * downgrade notice and the Safe Play Approved pop-up. One row per piece (Name / Value); authors
 * change the wording in DA, the code reads it by Name.
 *
 * Wording = the source's component attributes (v-tiers, v-wizard-downgrade-notice,
 * v-safe-play-approved-modal, header buttons — read from the source pages 2026-12-03).
 *
 * Usage: node tools/forms/site-messages.mjs
 */
// Node ESM needs the full file name of a local module
// eslint-disable-next-line import/extensions
import { writeSheet } from './sheet-lib.mjs';

const label = (Name, Value) => ({ Name, Type: 'plain-text', Value });

const rows = [
  // package cards (v-tiers: current-package-label, upgrade-label, expired-label,
  // recommended-label)
  label('currentPackageLabel', 'Current package'),
  label('upgradeLabel', 'Upgrade'),
  label('expiredLabel', 'Expired'),
  label('recommendedLabel', 'Recommended'),
  // header buttons (VUpgradeButton / VRenewButton); Join keeps the nav's own link text
  label('renewLabel', 'Renew'),
  {
    // VWizardDowngradeNotice: an active member picking their own or a lower package
    Name: 'downgradeNotice',
    Type: 'plain-text',
    richText: 'true',
    Value: '<p>Membership package renewals and downgrades are available when your current package has expired.</p><p><a href="#close">Close</a></p>',
  },
  {
    // v-safe-play-approved-modal (every page): approved, no active membership, not snoozed 7 days
    Name: 'safePlayApproved',
    Type: 'plain-text',
    richText: 'true',
    Value: '<h2>Safe Play Approved</h2><p><strong>Congratulations on your Safe Play approval</strong></p><p>You can now proceed to purchase a USTA Coaching package.</p><p><a href="#join">Join</a></p>',
  },
  {
    // shown when a USTA search / photo / add-school is tried signed out (no USTA call is made)
    Name: 'signInRequired',
    Type: 'plain-text',
    Value: 'Please sign in to continue.',
  },
  {
    // Google Maps JavaScript API browser key for "Find a School Partner → By location" (the
    // source's key, public in every source page). Google only accepts it on the domains it is
    // restricted to: USTA must add our hosts, or replace it with a key that allows them.
    Name: 'googleMapsApiKey',
    Type: 'plain-text',
    Value: 'AIzaSyCLov3ymbgvbvzWQ0UuD2HY1O9IYmjnwnk',
  },
];

await writeSheet('site-messages', rows);
// eslint-disable-next-line no-console
console.log(`wrote ${rows.length} rows`);
