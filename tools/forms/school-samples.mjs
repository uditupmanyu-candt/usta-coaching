#!/usr/bin/env node
/**
 * Writes the four SAMPLE school form sheets (DA-sheet JSON) for the drafts/meet/school-forms pages:
 *   schools-journey-sample.json      — "Bring tennis to your school" (account/schools-journey)
 *   partner-registration-sample.json — Register to be a School Partner (myschools/add/partner-…)
 *   team-registration-sample.json    — Add / Edit a School Team (myschools/add|edit/team-…)
 *   pe-class-registration-sample.json — Add / Edit a PE Class (myschools/add|edit/pe-class-…)
 *   team-registration-edit-sample.json / pe-class-registration-edit-sample.json — the edit pages
 *     (myschools/edit/…#?id=): prefilled from the record (`api.load`), saved with PUT
 *   school-provider-type-sample.json — the provider-type pop-up after the schools journey
 *
 * Fields, titles, messages and conditions come from the source pages' form definitions
 * (migration-work/account-forms/source-html/); option lists from the public USTA reference APIs
 * (/school/team/{role,gender,level,season}, /school/pe/{role,season}, /school/types); the Terms
 * text from the source (tools/forms/data/schools-program-terms.html). Read-only values are
 * placeholders; school / partner / facility search are plain text fields until the search APIs
 * are connected (Phase 2). All four use the `Form (account)` option.
 *
 * Usage: node tools/forms/school-samples.mjs
 */
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import {
  ROOT, opts, writeSheet, apiMap, STATES, ZIP, PHONE, SOURCE,
  addressCheckRow, gateRow, gateContent, parkedRow, PARKED, safePlayApprovedRows,
  // Node ESM needs the full file name of a local module
  // eslint-disable-next-line import/extensions
} from './sheet-lib.mjs';

const TERMS = (await readFile(join(ROOT, 'tools', 'forms', 'data', 'schools-program-terms.html'), 'utf8')).trim();
const USTA = 'https://www.usta.com';

const REQUIRED = { Mandatory: 'true', 'Required Error Message': 'Required field' };
// source pattern-type physicalAddress (case-insensitive; an HTML pattern has no `i` flag, so each
// letter is a class): no P.O. Box(es) / Post Office Box(es) / APO / DPO / FPO (FG-22)
const PHYSICAL = {
  Pattern: '(?![\\s\\S]*(\\b[Pp]\\.?[\\s\\-]*[Oo]\\.?[\\s\\-]*[Bb][Oo][Xx]([Ee][Ss])?|\\b[Pp][Oo][Ss][Tt][\\s\\-]+[Oo][Ff][Ff][Ii][Cc][Ee][\\s\\-]+[Bb][Oo][Xx]([Ee][Ss])?)(?![A-Za-z])|[\\s\\S]*\\b([Aa][Pp][Oo]|[Dd][Pp][Oo]|[Ff][Pp][Oo])\\b)[\\s\\S]*',
  'Pattern Error Message': 'P.O. Boxes are not accepted for this field. Please provide a physical address.',
};
const NAME_PATTERN = { Pattern: '^[a-zA-Z\\-\' ]+$', 'Pattern Error Message': 'Please use letters, spaces, hyphens or apostrophes only' };

// public reference lists (read 2026-12-01)
const TEAM_ROLES = [['MIDDLE_SCHOOL_COACH', 'Middle School Coach'], ['HIGH_SCHOOL_COACH', 'High School Coach'], ['COLLEGE_COACH', 'College Coach'], ['VOLUNTEER_COACH', 'Volunteer Coach']];
const TEAM_GENDERS = [['MALE', 'Male'], ['FEMALE', 'Female']];
const TEAM_LEVELS = [['MIDDLE', 'Middle'], ['FRESHMAN', 'Freshman'], ['JUNIOR_VARSITY', 'Junior Varsity'], ['VARSITY', 'Varsity'], ['COLLEGE', 'College']];
const SEASONS = [['FALL', 'Fall'], ['WINTER', 'Winter'], ['SPRING', 'Spring'], ['SUMMER', 'Summer']];
const PE_ROLES = [['ELEMENTARY_SCHOOL_TEACHER', 'Elementary School Teacher'], ['MIDDLE_SCHOOL_TEACHER', 'Middle School Teacher'], ['HIGH_SCHOOL_TEACHER', 'High School Teacher']];
const SCHOOL_TYPES = [['K-8', 'Kindergarten through 8th Grade'], ['K-12', 'Kindergarten through 12th Grade'], ['ELEMSCHL', 'Elementary school'], ['MIDDLSCHL', 'Middle School'], ['HIGHSCHL', 'High School'], ['COLLUNIV', 'College or University'], ['SCHLDIST', 'School District']];

// source :error-map on Team / PE (the new school's registry POST)
const SCHOOL_EXISTS = '50002 = This school already exists in our database. Please search for your school above.';

const section = (Name, Label, extra = {}) => ({
  Name, Type: 'fieldset', Label, Style: 'account-section', ...extra,
});

/* Shared school picker: State → School search (shown once a state is picked) — or "Add a new
   school", which swaps the search for the add-school fields without a reload (source: a hidden
   second form, POST /schools/registry, "Save School and Continue"). */
// the source v-form-search school picker: needs a state, lists schools, picks one (Edit to change)
const SCHOOL_SEARCH = {
  Search: 'school',
  'No Results Message': 'No results found. Add a new school by clicking the button below.',
  'Change Label': 'Edit',
};
// `registry`: where the picked school's id goes — Team `schoolRegistry.id` ({ id }), PE
// `schoolRegistry` (a plain number), as the source's additional-payload-mapping
const schoolPicker = (
  searchName, searchLabel, placeholder, extraRows = [], registry = 'schoolRegistry.id',
) => [
  section('schoolSection', 'Your School'),
  {
    Name: registry, Type: 'hidden', Fieldset: 'schoolSection', 'API Type': 'integer',
  },
  {
    Name: 'state', Type: 'select', Label: 'Select a State', Placeholder: 'State', Fieldset: 'schoolSection', 'Column Span': '4', Style: 'account-row-start', ...opts(STATES), ...REQUIRED, 'Visible Expression': 'not(addNewSchool = true())',
  },
  {
    Name: searchName, Type: 'text', Label: searchLabel, Placeholder: placeholder, Fieldset: 'schoolSection', 'Column Span': '8', Style: 'account-row-start', ...REQUIRED, ...SCHOOL_SEARCH, Visible: 'false', 'Visible Expression': 'and(not(addNewSchool = true()), state <> "")',
  },
  {
    Name: 'addNewSchool', Type: 'checkbox', Label: 'Add a new school', Value: 'true', Fieldset: 'schoolSection', Style: 'account-toggle account-row-start', 'Column Span': '12',
  },
  ...extraRows,
  section('newSchoolSection', 'Add School Information', { Visible: 'false', 'Visible Expression': 'addNewSchool = true()' }),
  {
    Name: 'newSchool.name', Type: 'text', Label: 'School Name', Fieldset: 'newSchoolSection', 'Column Span': '8', Style: 'input-trim input-capitalize', ...REQUIRED,
  },
  {
    Name: 'newSchool.phone', Type: 'tel', Label: 'Phone Number', Fieldset: 'newSchoolSection', 'Column Span': '4', Autocomplete: 'section-school tel', ...PHONE, ...REQUIRED,
  },
  // the source checks the new school's address (v-form-address-check in the Add-New-School form)
  addressCheckRow('newSchoolAddressCheck', 'newSchoolSection', 'Address Verification'),
  {
    Name: 'newSchool.address.address1', Type: 'text', Label: 'School Address (P.O Box Addresses will not be accepted)', Fieldset: 'newSchoolSection', 'Column Span': '12', Style: 'account-row-start', Autocomplete: 'section-school address-line1', ...REQUIRED,
  },
  {
    Name: 'newSchool.address.city', Type: 'text', Label: 'City', Fieldset: 'newSchoolSection', 'Column Span': '4', Style: 'account-row-start', Autocomplete: 'section-school address-level2', ...REQUIRED,
  },
  {
    Name: 'newSchool.address.state', Type: 'select', Label: 'State', Placeholder: 'State', Fieldset: 'newSchoolSection', 'Column Span': '4', ...opts(STATES), ...REQUIRED,
  },
  {
    Name: 'newSchool.address.zipcode', Type: 'text', Label: 'Zip/Postal Code', Fieldset: 'newSchoolSection', 'Column Span': '4', Autocomplete: 'section-school postal-code', ...ZIP, ...REQUIRED,
  },
  // SchoolRegistryCreateRequest.sourceName — where the new school was created
  {
    Name: 'newSchool.sourceName', Type: 'hidden', Value: 'USTACOACHING_COM', Fieldset: 'newSchoolSection',
  },
  {
    Name: 'newSchool.orgSubTypeCode', Type: 'radio-group', Label: 'School Type', Fieldset: 'newSchoolSection', Style: 'account-choices account-grid', 'Column Span': '12', ...opts(SCHOOL_TYPES), ...REQUIRED,
  },
  // source sub-form submit: POST /schools/registry, then the new school is picked in the search and
  // the form switches back (search.js `search-add-school`)
  {
    Name: 'saveSchool', Type: 'button', Label: 'Save School and Continue', Fieldset: 'newSchoolSection', Style: 'search-add-school account-row-start', 'Column Span': '12',
  },
];

const shippingAddress = () => [
  section('shippingSection', 'Shipping Address'),
  {
    Name: 'address.address1', Type: 'text', Label: 'School Address', Fieldset: 'shippingSection', 'Column Span': '6', Autocomplete: 'section-school address-line1', ...PHYSICAL, ...REQUIRED,
  },
  {
    Name: 'address.address2', Type: 'text', Label: 'Address Line 2 (optional)', Fieldset: 'shippingSection', 'Column Span': '6', Autocomplete: 'section-school address-line2',
  },
  {
    Name: 'address.countryIso', Type: 'text', Label: 'Country', Value: 'United States', ReadOnly: 'true', Fieldset: 'shippingSection', 'Column Span': '3', Style: 'account-row-start',
  },
  {
    Name: 'address.city', Type: 'text', Label: 'City', Fieldset: 'shippingSection', 'Column Span': '3', Autocomplete: 'section-school address-level2', ...REQUIRED,
  },
  {
    Name: 'address.state', Type: 'select', Label: 'State', Placeholder: 'State', Fieldset: 'shippingSection', 'Column Span': '3', ...opts(STATES), ...REQUIRED,
  },
  {
    Name: 'address.zipcode', Type: 'text', Label: 'Zip/Postal Code', Fieldset: 'shippingSection', 'Column Span': '3', Autocomplete: 'section-school postal-code', ...ZIP, ...REQUIRED,
  },
];

// USTA Schools Program Terms — scroll to the end before the box can be ticked (Custom Type terms)
const termsGroup = (checkboxName) => [
  {
    Name: 'termsSection',
    Type: 'fieldset',
    // source: heading + the acceptance tile; the terms open in a pop-up (v-form-terms-checkbox)
    Label: 'USTA Schools Program Terms and Conditions',
    Style: 'account-section',
    'Custom Type': 'terms',
    Description: 'You must read and accept the T&C in the modal before this checkbox can be checked.',
    Labels: ['title = USTA SCHOOLS PARTNER PROGRAM TERMS AND CONDITIONS', 'accept = ACCEPT'].join('\n'),
  },
  {
    Name: 'termsText', Type: 'plain-text', richText: 'true', Fieldset: 'termsSection', 'Column Span': '12', Value: TERMS,
  },
  {
    Name: checkboxName,
    Type: 'checkbox',
    Value: 'true',
    Fieldset: 'termsSection',
    'Column Span': '12',
    Mandatory: 'true',
    'Required Error Message': 'Please accept the terms to continue',
    Label: 'I hereby acknowledge that I have read and agree to the USTA Schools Program Terms & Conditions which will govern my participation as a registered school in the USTA Schools Program.',
  },
];

/* ---------------------------------------------- Bring tennis to your school -- */
const schoolsJourney = [
  section('journeySection', ''), // the source form has no panel heading
  {
    Name: 'firstName', Type: 'text', Label: 'First Name', Fieldset: 'journeySection', 'Column Span': '6', Style: 'input-trim input-capitalize lock-if-filled', Autocomplete: 'given-name', ...NAME_PATTERN, ...REQUIRED,
  },
  {
    Name: 'lastName', Type: 'text', Label: 'Last Name', Fieldset: 'journeySection', 'Column Span': '6', Style: 'input-trim input-capitalize lock-if-filled', Autocomplete: 'family-name', ...NAME_PATTERN, Pattern: '^[a-zA-Z\\-\' .]+$', ...REQUIRED,
  },
  {
    Name: 'dateOfBirth', Type: 'date', Label: 'Date of Birth', Fieldset: 'journeySection', 'Column Span': '6', Style: 'account-row-start lock-if-filled date-selects', 'Min Age': '13', 'Max Error Message': 'You must be 13 years or older to create a USTA account.', Autocomplete: 'bday', ...REQUIRED,
  },
  addressCheckRow('shippingAddressCheck', 'journeySection', 'Shipping Address Verification'),
  {
    Name: 'shippingAddress.addressLine1', Type: 'text', Label: 'Mailing Address 1', Fieldset: 'journeySection', 'Column Span': '6', Style: 'account-row-start', Autocomplete: 'shipping address-line1', ...REQUIRED,
  },
  {
    Name: 'shippingAddress.addressLine2', Type: 'text', Label: 'Address 2', Fieldset: 'journeySection', 'Column Span': '6', Autocomplete: 'shipping address-line2',
  },
  {
    Name: 'shippingAddress.city', Type: 'text', Label: 'City', Fieldset: 'journeySection', 'Column Span': '3', Style: 'account-row-start', Autocomplete: 'shipping address-level2', ...REQUIRED,
  },
  {
    Name: 'shippingAddress.state', Type: 'select', Label: 'State', Placeholder: 'State', Fieldset: 'journeySection', 'Column Span': '3', ...opts(STATES), ...REQUIRED,
  },
  {
    Name: 'shippingAddress.zip', Type: 'text', Label: 'Zip Code', Fieldset: 'journeySection', 'Column Span': '3', Autocomplete: 'shipping postal-code', ...ZIP, ...REQUIRED,
  },
  { Name: 'shippingAddress.latitude', Type: 'hidden', Fieldset: 'journeySection' },
  { Name: 'shippingAddress.longitude', Type: 'hidden', Fieldset: 'journeySection' },
  {
    Name: 'shippingAddress.country', Type: 'text', Label: 'Country', Value: 'United States', ReadOnly: 'true', Fieldset: 'journeySection', 'Column Span': '3',
  },
  {
    Name: 'email', Type: 'email', Label: 'Email Address', Fieldset: 'journeySection', 'Column Span': '6', Style: 'account-row-start', Autocomplete: 'email', 'Pattern Error Message': 'Please enter a valid email address', ...REQUIRED,
  },
  {
    Name: 'mobilePhone', Type: 'tel', Label: 'Mobile Phone', Fieldset: 'journeySection', 'Column Span': '6', Autocomplete: 'tel', ...PHONE, ...REQUIRED,
  },
  {
    Name: 'isTcAccepted',
    Type: 'checkbox',
    Value: 'true',
    richText: 'true',
    Fieldset: 'journeySection',
    'Column Span': '12',
    Style: 'account-row-start',
    Mandatory: 'true',
    'Required Error Message': 'Please accept the terms to continue',
    Label: `I agree to USTA Coaching Program <a href="/en/home/membership-benefits/coaching-membership-terms-and-conditions">Terms and Conditions</a> and USTA <a href="${USTA}/en/home/about-usta/who-we-are/national/usta-privacy-policy.html">Privacy Policy</a>`,
  },
  {
    // after the save the source asks for the school provider types (pop-up, then My Schools)
    Name: 'bringTennis', Type: 'submit', Label: 'Bring tennis to your school', Style: 'save-when-changed', Value: '#schoolProviderType', 'Error Map': '50002 = Account already exists, Please sign in.',
  },
];

/* Page gates (source conditional containers on the My Schools pages, read 2026-12-02): the forms
   need membership ACTIVE, CANCELED/PENDING_EXPIRATION or SUSPENDED (`userHasAccess`); otherwise
   "USTA Coaching Package Required" with Renew (LAPSED) or Join. Partner registration also needs
   Safe Play APPROVED, else the source's "Safe Play Required" steps. */
// source: the gate buttons open the Join wizard (button-action wizard) — scripts/wizard-links.js
const JOIN = { href: '#join', label: 'Join' };
const RENEW = { href: '#join', label: 'Renew' };
const PACKAGE_REQUIRED = 'USTA Coaching Package Required';
const ACCESS = 'userHasAccess = true()';
const gates = (prefix, text) => [
  { Name: 'userState', Type: 'hidden' },
  { Name: 'userHasAccess', Type: 'hidden' },
  parkedRow,
  ...safePlayApprovedRows(), // + userIsSafePlayApproved / userIsMember (source: My Schools pages)
  gateRow(`${prefix}GateSignedOut`, `and(userState = "signedout", not(${PARKED}))`, 'Sign in', '<p>Sign in to continue.</p>', { href: `${SOURCE}/en/home/account/dashboard.html`, label: 'Sign In' }),
  gateRow(`${prefix}GateLapsed`, 'userState = "lapsed"', PACKAGE_REQUIRED, `<p>${text}</p>`, RENEW),
  gateRow(`${prefix}GateNoPackage`, 'userState = "none"', PACKAGE_REQUIRED, `<p>${text}</p>`, JOIN),
];
const SAFE_PLAY_STEPS = [
  `Visit <a href="${USTA}/">USTA.com</a> and log in to your account (same credentials)`,
  'Navigate to Safe Play Program section',
  'Complete Safesport and background check',
  'Return to “My Schools” and complete registration',
];

/* --------------------------------------------------- School Partner registration -- */
const partnerRegistration = [
  section('partnerSection', 'School Partner Registration'),
  {
    Name: 'firstName', Type: 'text', Label: 'First Name', Value: 'Sample', ReadOnly: 'true', Fieldset: 'partnerSection', 'Column Span': '6', Autocomplete: 'given-name',
  },
  {
    Name: 'lastName', Type: 'text', Label: 'Last Name', Value: 'Coach', ReadOnly: 'true', Fieldset: 'partnerSection', 'Column Span': '6', Autocomplete: 'family-name',
  },
  {
    Name: 'email', Type: 'email', Label: 'Preferred Contact Email Address', Value: 'sample.coach@example.com', ReadOnly: 'true', Fieldset: 'partnerSection', 'Column Span': '6', Style: 'account-row-start', Autocomplete: 'email',
  },
  {
    Name: 'organizationName', Type: 'text', Label: 'Organization Name (optional)', Fieldset: 'partnerSection', 'Column Span': '6', Autocomplete: 'organization',
  },
  {
    Name: 'facilitySearch', Type: 'text', Label: 'Facility Search', Placeholder: 'Search by zip code or name', Fieldset: 'partnerSection', 'Column Span': '8', Style: 'account-row-start', Search: 'facility', 'No Results Message': 'No results found. Try searching by zip code or add a new facility by clicking the link above.', 'Change Label': 'Remove',
  },
  // the linked facilities (search.js) → SchoolPartnerRegistrationRequest.facilities [{ id }]
  {
    Name: 'facilities', Type: 'hidden', Fieldset: 'partnerSection', 'API Type': 'json',
  },
  ...termsGroup('isTcAccepted'),
  {
    // source post-submit redirect: My Schools, School Partners tab (our My Schools page)
    Name: 'save', Type: 'submit', Label: 'Save', Style: 'save-when-changed', Value: `/en/home/account/myschools#tab=schoolpartners`, 'Error Map': '50002 = You are already registered to be a School Partner.',
  },
];

/* ------------------------------------------------------------- School Team -- */
const teamRegistration = [
  ...schoolPicker('schoolSearch', 'Enter the School Name to select', 'School Name'),
  ...shippingAddress(),
  section('teamSection', 'Team Details'),
  {
    Name: 'role', Type: 'radio-group', Label: 'What is your primary role for this team?', Fieldset: 'teamSection', Style: 'account-choices account-grid', 'Column Span': '12', ...opts(TEAM_ROLES), ...REQUIRED,
  },
  {
    Name: 'gender', Type: 'select', Label: 'Gender', Placeholder: 'Select', Fieldset: 'teamSection', 'Column Span': '4', Style: 'account-row-start', ...opts(TEAM_GENDERS), ...REQUIRED,
  },
  {
    Name: 'level', Type: 'select', Label: 'Level', Placeholder: 'Select', Fieldset: 'teamSection', 'Column Span': '4', ...opts(TEAM_LEVELS), ...REQUIRED,
  },
  {
    Name: 'season', Type: 'select', Label: 'Team Season', Placeholder: 'Select', Fieldset: 'teamSection', 'Column Span': '4', ...opts(SEASONS), ...REQUIRED,
  },
  {
    Name: 'participantCount', Type: 'number', Label: 'Number of Players', Min: '1', Max: '500', 'Min Error Message': 'Please enter a number from 1 to 500', 'Max Error Message': 'Please enter a number from 1 to 500', Fieldset: 'teamSection', 'Column Span': '4', Style: 'account-row-start', 'Input Mode': 'numeric', ...REQUIRED,
  },
  {
    Name: 'isNoCut', Type: 'radio-group', Label: 'Are you a no-cut Coach/Team?', Fieldset: 'teamSection', Style: 'account-choices', 'Column Span': '4', ...opts([['true', 'Yes'], ['false', 'No']]), ...REQUIRED,
  },
  {
    // source post-submit redirect: My Schools, School Teams tab (our My Schools page)
    // hidden while "Add a new school" is open: that sub-form has its own Save School (source:
    // the program form is hidden meanwhile, FG-29)
    Name: 'save', Type: 'submit', Label: 'Save', Style: 'save-when-changed', Value: `/en/home/account/myschools#tab=myschoolteams`, 'Visible Expression': 'not(addNewSchool = true())',
    // read by "Save School and Continue" (search.js; the form's one Error Map)
    'Error Map': SCHOOL_EXISTS,
  },
];

/* --------------------------------------------------------------- PE Class -- */
const peClassRegistration = [
  ...schoolPicker('schoolSearch', 'School Name', 'Enter the School Name to select', [
    {
      Name: 'schoolAdminEmail', Type: 'email', Label: 'School Admin Email Address (Principal, Administrative Assistant, etc.)', Fieldset: 'schoolSection', 'Column Span': '8', Style: 'account-row-start', 'Pattern Error Message': 'Please enter a valid email address', ...REQUIRED,
    },
  ], 'schoolRegistry'),
  ...shippingAddress(),
  section('classSection', 'Class Details'),
  {
    Name: 'schoolPeRole', Type: 'radio-group', Label: 'What is your Primary role for this class?', Fieldset: 'classSection', Style: 'account-choices account-grid', 'Column Span': '12', ...opts(PE_ROLES), ...REQUIRED,
  },
  {
    Name: 'participantCount', Type: 'number', Label: 'How many total students are in your school?', Min: '1', Max: '10000', 'Min Error Message': 'Please enter a number from 1 to 10000', 'Max Error Message': 'Please enter a number from 1 to 10000', Fieldset: 'classSection', 'Column Span': '6', Style: 'account-row-start', 'Input Mode': 'numeric', ...REQUIRED,
  },
  {
    Name: 'seasons', Type: 'checkbox-group', Label: 'When is your PE Tennis unit?', Fieldset: 'classSection', Style: 'account-choices account-grid', 'Column Span': '12', ...opts(SEASONS), ...REQUIRED,
  },
  // Find a School Partner (Required) — the source's two search tabs; one search mode at a time
  section('partnerSection', 'Find a School Partner (Required)'),
  // the picked partner (search.js), sent as the source's additional-payload-mapping schoolPartnerId
  {
    Name: 'schoolPartnerId', Type: 'hidden', Fieldset: 'partnerSection', 'API Type': 'integer',
  },
  {
    Name: 'partnerSearchBy', Type: 'radio-group', Label: 'Search by', Value: 'NAME', Fieldset: 'partnerSection', Style: 'account-choices', 'Column Span': '6', ...opts([['NAME', 'Search by coach name'], ['LOCATION', 'Search by location']]), ...REQUIRED,
  },
  {
    // optional, as on the source (v-form-search without is-required; "…to your School Partner, if
    // added"), FG-32
    Name: 'partnerByName', Type: 'text', Label: 'Search by coach name', Placeholder: 'Enter coach name', Fieldset: 'partnerSection', 'Column Span': '8', Style: 'account-row-start', Search: 'partner-name', 'No Results Message': 'No matching results found. Please try your search again.', 'Change Label': 'Change', 'Visible Expression': 'partnerSearchBy <> "LOCATION"',
  },
  {
    Name: 'partnerByLocation', Type: 'text', Label: 'Search by location', Placeholder: 'Search by Zip code, City or State', Fieldset: 'partnerSection', 'Column Span': '8', Style: 'account-row-start', Search: 'partner-location', 'No Results Message': 'We can’t find a school partner in your area. Please try again.', 'Change Label': 'Change', Visible: 'false', 'Visible Expression': 'partnerSearchBy = "LOCATION"',
  },
  ...termsGroup('tcAccepted'),
  // source additional-payload-mapping: a static `isRenewed: false` on every PE save (FG-14)
  {
    Name: 'isRenewed', Type: 'hidden', Value: 'false', 'API Type': 'boolean',
  },
  {
    // source v-modal "School Saved!" (dark, no close): Continue → My Schools, PE classes tab
    Name: 'save',
    Type: 'submit',
    Label: 'Save',
    Style: 'save-when-changed success-modal',
    Value: `<h2>School Saved!</h2><p>A USTA Coaching invitation was sent to your School Partner, if added.</p><p><a href="/en/home/account/myschools#tab=mypeclasses">Continue</a></p>`,
    'Visible Expression': 'not(addNewSchool = true())', // FG-29, as on Team
    'Error Map': SCHOOL_EXISTS,
  },
];

/* School provider types (source v-school-provider-type-modal on account/schools-journey): opens
   after the journey form is saved (its submit Value `#schoolProviderType`), one question, Next =
   PUT the types with coachType SCHOOL_COACH, then My Schools. × asks "BEFORE YOU GO" first. */
const PROVIDER_TYPES = [
  ['PE_TEACHER', 'PE Teacher: Access free standards-based curricula and equipment to help grow tennis in your PE classes.'],
  ['TEAM_COACH', 'Team Coach: Access free practice plans and additional resources to help your team succeed.'],
  ['SCHOOL_PARTNER', 'School Partner: Become a school partner and grow the game of tennis — and your business.'],
];
const schoolProviderType = [
  {
    Name: 'schoolProviderType',
    Type: 'fieldset',
    'Custom Type': 'wizard',
    Style: 'wizard-join wizard-modal',
    'Next Label': 'Next',
    'Step Error Message': 'Please complete required fields to continue',
  },
  {
    Name: 'providerTypeStep', Type: 'fieldset', Label: 'Choose your provider type', Fieldset: 'schoolProviderType',
  },
  {
    Name: 'coachProviderTypes',
    Type: 'checkbox-group',
    // source wizard provider-type payload: every option with isSelected (FG-25 exception)
    'API Type': 'all-options',
    Label: 'Choose your provider type',
    Mandatory: 'true',
    Fieldset: 'providerTypeStep',
    Style: 'wizard-choices wizard-provider-cards', // source v-school-provider-type cards
    Labels: 'select = Select',
    ...opts(PROVIDER_TYPES),
  },
  {
    Name: 'coachType', Type: 'hidden', Value: 'SCHOOL_COACH', Fieldset: 'providerTypeStep',
  },
  {
    Name: 'providerTypeExit',
    Type: 'plain-text',
    richText: 'true',
    Fieldset: 'schoolProviderType',
    Style: 'wizard-exit',
    Value: '<h2>Before you go</h2><p>Required information has not yet been submitted. If you exit now, your input will be discarded and you will be returned to the registration page. To continue registering, please make your selections and click ‘Next’ to continue to submit and create USTA Coaching Dashboard.</p><p><a href="#continue">Complete Registration</a> <a href="#exit">Cancel and exit now</a></p>',
  },
  {
    Name: 'providerTypeNext', Type: 'submit', Label: 'Next', Fieldset: 'schoolProviderType', Value: `/en/home/account/myschools`,
  },
];
await writeSheet('school-provider-type-sample', apiMap(schoolProviderType, {
  requests: [{ value: 'PUT /v1/profile/me/coach-provider-types' }],
  // source loadExistingSelections: the saved provider types are ticked on opening (WP-32)
  loads: ['GET /v1/profile/me/coach-provider-types | pick=coachProviderTypes'],
}));

// source FG-42: a signed-out visitor is sent to sign up first. Here: the same parked sign-in gate
// as the other forms (shows once sign-in is live, Phase 2); parked, the form shows as today
const journeyGated = [
  { Name: 'userState', Type: 'hidden' },
  parkedRow,
  // source init(true): signed-out visitors are sent to USTA sign-UP (screen_hint=signup); Phase 2
  // points the link at the sign-up flow (usta-account.js)
  gateRow('journeyGateSignedOut', `and(userState = "signedout", not(${PARKED}))`, 'Sign up', '<p>Create your USTA account to continue.</p>', { href: `${SOURCE}/en/home/account/schools-journey.html`, label: 'Sign Up' }),
  ...gateContent(schoolsJourney, 'userState <> "signedout"'),
];
await writeSheet('schools-journey-sample', apiMap(journeyGated, {
  requests: [{ value: 'PUT /v1/profile/me/account/onboard-school-partner' }],
  loads: ['GET /v1/profile/me/coaching'], // prefill (source container get-endpoint)
  noSend: ['shippingAddress.country'],
  constants: [{ Name: 'shippingAddress.country', Value: 'US', in: 'journeySection' }],
}));
const partnerGated = [
  ...gates('partner', 'You need an active membership package in order to be a USTA School Partner. Click the Join button below in order to get started.'),
  gateRow('partnerGateSafePlay', `and(${ACCESS}, not(userIsSafePlayApproved = true()))`, 'Safe Play Required', [
    '<p>In order to be a registered school partner you have to be Safe Play approved.</p>',
    '<p>Once your Safe Play certification is complete and approved, you’ll be ready to register as a School Partner.</p>',
    `<ol>${SAFE_PLAY_STEPS.map((step) => `<li>${step}</li>`).join('')}</ol>`,
  ].join(''), { href: `${USTA}/safeplay`, label: 'Get started with Safe Play' }),
  ...gateContent(partnerRegistration, `and(${ACCESS}, userIsSafePlayApproved = true())`),
];
await writeSheet('partner-registration-sample', apiMap(partnerGated, {
  requests: [{ value: 'POST /v1/school/me/partner/register' }],
  loads: ['GET /v1/profile/schoolPartner'], // prefill: name + email (read-only), linked facilities
  noSend: ['firstName', 'lastName', 'email', 'facilitySearch'],
}));
const schoolApi = (request, extraNoSend = []) => ({
  requests: [
    { value: `${request} | body=-newSchool` },
    { value: 'POST /v1/schools/registry | body=newSchool', in: 'newSchoolSection' },
  ],
  noSend: [...['state', 'schoolSearch', 'addNewSchool', 'address.countryIso'], ...extraNoSend],
  constants: [{ Name: 'address.countryIso', Value: 'US', in: 'shippingSection' }],
});
const teamGated = [
  ...gates('team', 'You need an active membership to view the My Schools page and your School Teams.'),
  ...gateContent(teamRegistration, ACCESS),
];
const peGated = [
  ...gates('pe', 'You need an active membership to view the My Schools page and your PE Classes.'),
  ...gateContent(peClassRegistration, ACCESS),
];
const PE_NO_SEND = ['partnerSearchBy', 'partnerByName', 'partnerByLocation'];
await writeSheet('team-registration-sample', apiMap(teamGated, schoolApi('POST /v1/school/me/team/program')));
await writeSheet('pe-class-registration-sample', apiMap(peGated, schoolApi('POST /v1/school/me/programs/schools/pe', PE_NO_SEND)));

/* Edit a School Team / PE Class (source myschools/edit/…#?id=123): the same form, prefilled from
   the record (`api.load` GET, api-load.js) and saved with PUT to the same path; `{id}` comes
   from the page's hash. Only wording differs (PE: the admin email title is shorter). */
const editSheet = (rows, path, extraNoSend = [], labels = {}) => {
  const api = schoolApi(`PUT ${path}`, extraNoSend);
  api.constants = [...api.constants, { Name: 'api.load', Value: `GET ${path}` }];
  return apiMap(rows.map((r) => (labels[r.Name] ? { ...r, Label: labels[r.Name] } : r)), api);
};
await writeSheet('team-registration-edit-sample', editSheet(teamGated, '/v1/school/me/team/program/{id}'));
await writeSheet('pe-class-registration-edit-sample', editSheet(peGated, '/v1/school/me/programs/schools/pe/{id}', PE_NO_SEND, {
  schoolAdminEmail: 'School Admin Email Address',
}));
// eslint-disable-next-line no-console
console.log(`wrote ${schoolsJourney.length} + ${partnerRegistration.length} + ${teamRegistration.length} + ${peClassRegistration.length} rows`);
