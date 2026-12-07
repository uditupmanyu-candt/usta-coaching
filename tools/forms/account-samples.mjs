#!/usr/bin/env node
/**
 * Writes the two SAMPLE account-area form sheets (DA-sheet JSON) for the drafts/meet pages:
 *   content/drafts/meet/forms/account-sample.json — Settings / Account (account.html)
 *   content/drafts/meet/forms/profile-sample.json — Edit Profile (account/edit-profile.html)
 *
 * Fields, titles, help text, conditions and option lists come from the source: the form
 * definitions in the account pages' server HTML (migration-work/account-forms/source-html/) and
 * the public USTA reference lists (services.ustacoaching.com/v1/profile/…, read 2026-12-01).
 * Values in read-only fields are PLACEHOLDER data; on the live site every field is prefilled
 * from the profile API (GET /profile/me/account, /profile/me) and saved with one PUT.
 * Both pages use the `Form (account)` option (blocks/form/account.css).
 *
 * Usage: node tools/forms/account-samples.mjs
 */
import {
  opts, writeSheet, apiMap, SOURCE, STATES, ZIP, PHONE, COACH_TYPES, SCHOOL_TYPES, GENDERS, RACES,
  addressCheckRow, safePlayApprovedRows,
  // Node ESM needs the full file name of a local module
  // eslint-disable-next-line import/extensions
} from './sheet-lib.mjs';

const USTA = 'https://www.usta.com';
const REQUIRED = { Mandatory: 'true', 'Required Error Message': 'Required field' };
const sub = (name, label, section) => ({
  Name: name, Type: 'plain-text', Value: label, Fieldset: section, Style: 'account-subheading', 'Column Span': '12',
});

/* ------------------------------------------------------------ Settings -- */
// source spans (aem-GridColumn--default--8 / tablet 12; State + Zip 4 + 4, tablet 6 + 6); the
// source ZIP has no character counter (no max-length: the ZIP mask keeps it to 10 characters)
const address = (prefix, section, required, ac) => {
  const req = required ? REQUIRED : {};
  return [
    {
      Name: `${prefix}.addressLine1`, Type: 'text', Label: 'Address line 1', Fieldset: section, 'Column Span': '8', Style: 'account-row-start', Autocomplete: `${ac} address-line1`, ...req,
    },
    {
      Name: `${prefix}.addressLine2`, Type: 'text', Label: 'Address line 2', Fieldset: section, 'Column Span': '8', Style: 'account-row-start', Autocomplete: `${ac} address-line2`,
    },
    {
      Name: `${prefix}.city`, Type: 'text', Label: 'City', Fieldset: section, 'Column Span': '8', Style: 'account-row-start', Autocomplete: `${ac} address-level2`, ...req,
    },
    {
      Name: `${prefix}.state`, Type: 'select', Label: 'State', Placeholder: 'State', Fieldset: section, 'Column Span': '4', Style: 'account-row-start account-half', ...opts(STATES), ...req,
    },
    {
      Name: `${prefix}.zip`, Type: 'text', Label: prefix === 'businessInfo' ? 'Zip code' : 'Zip Code', Fieldset: section, 'Column Span': '4', Style: 'account-half', Autocomplete: `${ac} postal-code`, ...ZIP, Max: '', ...req,
    },
  ];
};

const choice = (name, label, description, options, span, extra = {}) => ({
  Name: name,
  Type: 'radio-group',
  Label: label,
  Description: description,
  Fieldset: 'privateSection',
  Style: 'account-choices',
  'Column Span': span,
  ...REQUIRED,
  ...opts(options),
  ...extra,
});

const ANSWERS = [['YES', 'Yes'], ['NO', 'No'], ['PREFER_NOT_TO_ANSWER', 'Prefer not to answer']];
// the source's three link rows to the USTA account (usta.com): one dark panel each — title, an
// optional line, the lime button with the external-link icon on the right (new tab)
const linkCard = (name, title, text, cta, href) => ({
  Name: name,
  Type: 'plain-text',
  richText: 'true',
  Fieldset: 'linksCard',
  Style: 'account-link-row',
  Value: `<h2>${title}</h2>${text ? `<p>${text}</p>` : ''}<p><a href="${href}">${cta}</a></p>`,
});
// a card = the source's white-outlined outer container; its sections are the dark panels
const card = (Name) => ({ Name, Type: 'fieldset', Style: 'account-card' });

const account = [
  card('memberCard'),
  {
    Name: 'memberSection', Type: 'fieldset', Label: 'Member Information (Read Only)', Style: 'account-section', Fieldset: 'memberCard',
  },
  {
    Name: 'uaid', Type: 'text', Label: 'USTA Number', Value: '2001234567', ReadOnly: 'true', Fieldset: 'memberSection', 'Column Span': '8',
  },
  {
    Name: 'firstName', Type: 'text', Label: 'First Name', Value: 'Sample', ReadOnly: 'true', Fieldset: 'memberSection', 'Column Span': '3', Style: 'account-row-start', Autocomplete: 'given-name',
  },
  {
    Name: 'lastName', Type: 'text', Label: 'Last Name', Value: 'Coach', ReadOnly: 'true', Fieldset: 'memberSection', 'Column Span': '5', Autocomplete: 'family-name',
  },
  {
    // source v-form-date (read-only): Month / Day / Year boxes (Style `account-date-split`)
    Name: 'dateOfBirth', Type: 'date', Label: 'Date of Birth', Value: '1990-11-27', ReadOnly: 'true', Fieldset: 'memberSection', 'Column Span': '8', Style: 'account-row-start account-date-split', Autocomplete: 'bday',
  },
  {
    Name: 'email', Type: 'email', Label: 'Email (Login Credential)', Value: 'sample.coach@example.com', ReadOnly: 'true', Fieldset: 'memberSection', 'Column Span': '8', Style: 'account-row-start', Autocomplete: 'email',
  },
  {
    Name: 'memberHelp',
    Type: 'plain-text',
    richText: 'true',
    Fieldset: 'memberSection',
    'Column Span': '8',
    Style: 'account-row-start account-note',
    Value: '<p>As per USTA policy, Name, Date of Birth cannot be changed online.</p><p>Need help? Contact <a href="mailto:coachcare@usta.com">coachcare@usta.com</a>.</p>',
  },
  card('linksCard'),
  linkCard('accountSettings', 'Update Account Settings', 'Update settings such as your email, phone number, or address.', 'Update', `${USTA}/en/home/myaccount/profile.html`),
  linkCard('communicationPreferences', 'Update Communication Preferences', '', 'Update', `${USTA}/en/home/myaccount/notifications.html`),
  linkCard('dataPrivacy', 'Data Privacy', '', 'View', `${USTA}/en/home/myaccount/data-privacy.html`),
  card('contactCard'),
  // Contact Information — saved with PUT /profile/me/account
  {
    Name: 'contactSection', Type: 'fieldset', Label: 'Contact Information', Style: 'account-section account-section-top', Fieldset: 'contactCard',
  },
  {
    Name: 'contactIntro',
    Type: 'plain-text',
    richText: 'true',
    Fieldset: 'contactSection',
    'Column Span': '8',
    Style: 'account-row-start account-intro',
    Value: '<p>Before you can save, make sure all required fields are completed in the Contact Information and Private Profile sections below.</p>',
  },
  {
    Name: 'shippingNote',
    Type: 'plain-text',
    richText: 'true',
    Fieldset: 'contactSection',
    'Column Span': '8',
    Style: 'account-row-start account-note',
    Value: '<p>Please provide your preferred mailing address. Your USTA Coaching welcome gifts will be delivered to this address.</p><p>(Note: We can only ship to U.S. addresses at this time)</p>',
  },
  {
    Name: 'requiredNote', Type: 'plain-text', richText: 'true', Fieldset: 'contactSection', 'Column Span': '8', Style: 'account-row-start account-required-note', Value: '<p><em>*</em> Required fields</p>',
  },
  sub('mailingHeading', 'Mailing Address', 'contactSection'),
  addressCheckRow('shippingAddressCheck', 'contactSection', 'Shipping Address Verification'),
  ...address('shippingAddress', 'contactSection', true, 'shipping'),
  { Name: 'shippingAddress.latitude', Type: 'hidden', Fieldset: 'contactSection' },
  { Name: 'shippingAddress.longitude', Type: 'hidden', Fieldset: 'contactSection' },
  {
    Name: 'coachContactEmail',
    Type: 'email',
    Label: 'Contact Email Address',
    Fieldset: 'contactSection',
    'Column Span': '8',
    Style: 'account-row-start field-tooltip',
    Autocomplete: 'email',
    'Pattern Error Message': 'Please enter a valid email address',
    ...REQUIRED,
    Description: 'Used by benefit partners and for player messages. Your email won’t be publicly visible on your profile.',
  },
  {
    Name: 'mobilePhone',
    Type: 'tel',
    Label: 'Mobile Phone Number',
    Fieldset: 'contactSection',
    'Column Span': '8',
    Style: 'account-row-start field-tooltip',
    Autocomplete: 'tel',
    Max: '12', // the source counter (12 / 12, the 10 digits + 2 dashes of the phone mask)
    ...PHONE,
    ...REQUIRED,
    Description: 'Your mobile phone number will not appear on your public profile.',
  },
  {
    Name: 'businessInfo.businessName',
    Type: 'text',
    Label: 'Business Name',
    Max: '50',
    'Max Error Message': 'Business Names must be 50 characters or less. Please edit and Save.',
    Fieldset: 'contactSection',
    'Column Span': '8',
    Style: 'account-row-start field-tooltip',
    Autocomplete: 'organization',
    Description: 'Tell us if you work with a business or USTA organization so we can provide you with relevant resources and opportunities.',
  },
  sub('businessHeading', 'Business Address', 'contactSection'),
  addressCheckRow('businessAddressCheck', 'contactSection', 'Business Address Verification'),
  ...address('businessInfo', 'contactSection', false, 'section-business'),
  {
    Name: 'businessInfo.businessPhone',
    Type: 'tel',
    Label: 'Business Phone Number',
    Fieldset: 'contactSection',
    'Column Span': '8',
    Style: 'account-row-start field-tooltip',
    Autocomplete: 'work tel',
    Max: '12', // the source counter (12 / 12, the 10 digits + 2 dashes of the phone mask)
    ...PHONE,
    Description: 'Your business phone number will not appear on your public profile.',
  },
  // Profile Information (Private) — demographics, all required
  {
    Name: 'privateSection', Type: 'fieldset', Label: 'Profile Information (Private)', Style: 'account-section account-section-bottom', Fieldset: 'contactCard',
  },
  {
    Name: 'privateIntro',
    Type: 'plain-text',
    richText: 'true',
    Fieldset: 'privateSection',
    'Column Span': '12',
    Style: 'account-row-start account-intro',
    Value: '<p>The following fields are for USTA use only and will not appear on your public profile page. As the National Governing Body for tennis, our mission is to promote an inclusive, welcoming, and fun environment for the growth of the sport and all its participants. The USTA believes that tennis is for everyone and the more diverse our sport is, the better off we would be. Help us more fully understand the make-up of our sport by answering a few questions.</p><p>We’ll keep your responses confidential and secure and we will never share or sell this information with third-party companies.</p>',
  },
  choice('raceEthnicity', 'Race and Ethnicity', 'Which of the following best describes your racial or ethnic heritage?', RACES, '6', { Style: 'account-choices account-row-start' }),
  choice(
    'genderIdentity',
    'Gender Identity',
    `Which of the following best describes your Gender Identity?<br><br>(This is separate from the competition category in which you compete. USTA recreational play in USTA-sanctioned tournaments and/or USTA Leagues requires that a player declare whether they will compete in the female or male competition category and must remain in that category for a minimum of two years. For more information on our Transgender Inclusion Policy <a href="${USTA}/en/home/about-usta/who-we-are/national/transgender-inclusion-policy.html">click here</a>.)`,
    GENDERS,
    '6',
  ),
  choice('sexualOrientation', 'Sexual Orientation', 'Please select which of the following applies to you', [
    ['STRAIGHT_HETEROSEXUAL', 'Straight/Heterosexual'], ['GAY_LESBIAN', 'Gay or Lesbian'], ['BISEXUAL', 'Bisexual'],
    ['PREFER_NOT_TO_ANSWER', 'Prefer not to answer'], ['DIFFERENT_TERM', 'I use a different term'],
  ], '4', { Style: 'account-choices account-row-start' }),
  choice('personWithDisabilities', 'Person with Disabilities', 'Do you consider yourself to be a person with a disability?', ANSWERS, '4'),
  choice('veteranStatus', 'Veteran Status', 'Have you ever served on active duty in the U.S. Armed Forces?', ANSWERS, '4'),
  // source conditional block: only for "I use a different term" (required while shown)
  {
    Name: 'differentSexualOrientationTerm',
    Type: 'text',
    Label: 'Enter your preferred term (required)',
    Placeholder: 'Enter your preferred term',
    Max: '255',
    'Max Error Message': 'Maximum 255 characters allowed',
    Mandatory: 'true',
    'Required Error Message': 'Please provide a custom term or select a different option',
    Fieldset: 'privateSection',
    'Column Span': '4',
    Style: 'account-row-start',
    Visible: 'false',
    'Visible Expression': 'sexualOrientation = "DIFFERENT_TERM"',
  },
  // the source's sticky Save: shown once something changed, "Updates Saved" for 3 s after saving
  {
    Name: 'save', Type: 'submit', Label: 'Save', Value: 'Updates Saved', Style: 'sticky-save',
  },
];

/* -------------------------------------------------------- Edit Profile -- */
// "Year Started …" = the source's is-fill-with-years: the current year back 100 years
const YEAR = new Date().getFullYear();
const YEARS = Array.from({ length: 101 }, (_, i) => String(YEAR - i)).map((y) => [y, y]);

const EXPERIENCES = [
  ['HS_TENNIS', 'Played high school tennis'], ['INTRA_CLUB_COLLEGE_TENNIS', 'Played intramural / club college tennis'],
  ['VARSITY_COLLEGE_UNIVERSITY_TENNIS', 'Played varsity college / university tennis'], ['PROFESSIONAL_TENNIS', 'Played professional tennis'],
  ['ADULT_LEAGUES_TOURNAMENTS', 'Played adult leagues / tournaments'], ['COMPLETED_ITF_COACHING_COURSES', 'Completed ITF Coaching Courses'],
  ['COMPLETED_USTA_HIGH_PERFORMANCE_COACH_PROGRAM', 'Completed USTA High-Performance Coach Program'], ['ITPA_CERTIFIED', 'ITPA Certified'],
  ['WTA_COACH_PROGRAM_MEMBER', 'WTA Coach Program Member'], ['ATP_COACH_PROGRAM_MEMBER', 'ATP Coach Program Member'],
];
const PLAYER_TYPES = [
  ['ADULTS', 'Adults'], ['YOUTH', 'Youth'], ['MY_OWN_KIDS', 'My own kid(s)'], ['COLLEGE_TEAMS', 'College teams'],
  ['HIGH_SCHOOL_TEAMS', 'High school teams'], ['MIDDLE_SCHOOL_TEAMS', 'Middle school teams'],
  ['HIGH_PERFORMANCE_JUNIORS', 'High-performance juniors'], ['HIGH_PERFORMANCE_ADULTS', 'High-performance adults'],
  ['RED_ORANGE_GREEN_BALL', 'Red, orange, and green ball progression'], ['SOCIAL_PLAY', 'Social play'],
  ['FRIENDS_OF_MINE', 'Friends of mine'], ['WHEELCHAIR_ADAPTIVE_PLAYERS', 'Wheelchair / Adaptive Players'],
];
const ADAPTIVE = [
  ['WHEELCHAIR', 'Wheelchair'], ['PARA_STANDING', 'Para Standing'], ['BLIND_VISUALLY_IMPAIRED', 'Blind / Visually Impaired'],
  ['COGNITIVE_DEVELOPMENTAL_DISABILITIES', 'Cognitive / Developmental Disabilities'], ['DEAF_HARD_OF_HEARING', 'Deaf / Hard of Hearing'],
];
const LANGUAGES = [
  ['CANTONESE', 'Cantonese'], ['MANDARIN', 'Mandarin'], ['PORTUGUESE', 'Portuguese'], ['FRENCH', 'French'], ['SPANISH', 'Spanish'],
];
const NOT_SCHOOL = ['FT_PROF_COACH', 'PT_PROF_COACH', 'COLLEGE_COACH', 'VOLUNTEER_OR_EMERGING_COACH', 'PARENT_GUARDIAN_COACH'];
const SUBTYPES_DESC = 'Select the option that best describes your role within your school community.';

const checks = (name, label, description, options, section, extra = {}) => ({
  Name: name,
  Type: 'checkbox-group',
  Label: label,
  Description: description,
  Fieldset: section,
  Style: 'account-choices',
  'Column Span': '12',
  ...opts(options),
  ...extra,
});

// a listing-eligibility line: ✓ (met) or ✕ (missing), shown while its rule holds
const chip = (Name, expression, html, met) => ({
  Name,
  Type: 'plain-text',
  richText: 'true',
  Fieldset: 'visibilitySection',
  Style: `account-eligibility-chip ${met ? 'account-chip-met' : 'account-chip-missing'} account-row-start`,
  'Column Span': '12',
  Visible: 'false',
  'Visible Expression': expression,
  Value: `<p>${html}</p>`,
});

const PRO_NUMBER_LABELS = [
  'certificationType = Certification type: ', 'valid = Number valid', 'invalid = Number invalid', 'pending = Pending',
].join('\n');

const profile = [
  // Profile visibility — the directory switch + its two status lines (live, Visible Expression;
  // the rule engine turns a checked "true" into the boolean true, hence `= true()`)
  {
    Name: 'visibilitySection', Type: 'fieldset', Label: 'Profile visibility', Style: 'account-section',
  },
  {
    // source v-form-profile-visibility: locked off until the eligibility below is complete
    Name: 'isPublic', Type: 'checkbox', Label: 'Appear in public coach directory', Value: 'true', Fieldset: 'visibilitySection', Style: 'account-toggle account-directory-toggle', 'Column Span': '12',
  },
  {
    Name: 'visibilityOff', Type: 'plain-text', Value: 'You are NOT currently listed in the public coach directory.', Fieldset: 'visibilitySection', Style: 'account-status', 'Column Span': '12', 'Visible Expression': 'not(isPublic = true())',
  },
  {
    Name: 'visibilityOn', Type: 'plain-text', Value: 'You’re currently listed in the public coach directory. Please allow up to 15 minutes for your profile to appear after opting in.', Fieldset: 'visibilitySection', Style: 'account-status', 'Column Span': '12', Visible: 'false', 'Visible Expression': 'isPublic = true()',
  },
  // Listing eligibility (source v-form-listing-eligibility): one line per condition, decided by the
  // visitor's values (user rows) and the linked facilities (the `facilities` row the facility
  // search fills); "leave out by user" drops the lines that can't apply to this visitor
  {
    Name: 'eligibilityTitle', Type: 'plain-text', Value: 'Listing eligibility', Fieldset: 'visibilitySection', Style: 'account-eligibility-title account-row-start', 'Column Span': '12',
  },
  chip('chipUnder18', 'userIsUnder18 = true()', 'Coaches under 18 years old are not allowed to appear in the Coach Directory', false),
  chip('chipSafePlay', 'and(not(userIsUnder18 = true()), userIsSafePlayApproved = true())', 'Safe Play Approved', true),
  chip('chipSafePlayExpired', 'and(not(userIsUnder18 = true()), userSafePlay = "EXPIRED")', 'Safe Play expired · <a href="https://www.usta.com/en/home/safe-play/check-your-status.html">Renew Safe Play</a>', false),
  chip('chipSafePlayPending', 'and(not(userIsUnder18 = true()), userSafePlay = "PENDING")', 'Safe Play Approval Pending · <a href="https://www.usta.com/en/home/safe-play/check-your-status.html">Check Safe Play status</a>', false),
  // source: NOTAPPROVED shows the not-started link label (a source bug, kept)
  chip('chipSafePlayNotApproved', 'and(not(userIsUnder18 = true()), userSafePlay = "NOTAPPROVED")', 'Safe Play Not Approved · <a href="https://www.usta.com/en/home/safe-play/check-your-status.html">Get Safe Play Approved</a>', false),
  chip('chipSafePlayNotStarted', 'and(not(userIsUnder18 = true()), not(userIsSafePlayApproved = true()), userSafePlay <> "EXPIRED", userSafePlay <> "PENDING", userSafePlay <> "NOTAPPROVED")', 'Safe Play Not Started · <a href="https://www.usta.com/en/home/safe-play/check-your-status.html">Get Safe Play Approved</a>', false),
  chip('chipOver18', 'not(userIsUnder18 = true())', 'Over 18 years old', true),
  // `facilities` is "" before the search starts, then the JSON list (`[]` when none)
  chip('chipFacility', 'and(not(userIsUnder18 = true()), facilities <> "", facilities <> "[]")', 'Linked Facility', true),
  chip('chipNoFacility', 'and(not(userIsUnder18 = true()), or(facilities = "", facilities = "[]"))', 'Link a facility to appear in search results. <a href="#linkedfacilities">Link Facility</a>', false),
  // Bio information
  {
    Name: 'bioSection', Type: 'fieldset', Label: 'Bio information', Style: 'account-section',
  },
  {
    Name: 'fullName',
    Type: 'text',
    Label: 'Name',
    Value: 'Sample Coach',
    ReadOnly: 'true',
    Fieldset: 'bioSection',
    'Column Span': '8',
    Autocomplete: 'name',
    Description: 'As per USTA policy, Name, Date of Birth, Gender, and Nationality cannot be changed online. Click the green Help button in the bottom left corner of the page to chat with our Customer Care team for assistance.',
  },
  sub('photoHeading', 'Coach Profile Photo', 'bioSection'),
  {
    // source v-form-photo-upload: saved on its own (PUT / DELETE /profile/me/picture), not with Save
    Name: 'picture',
    Type: 'file',
    Label: 'Upload Photo',
    Accept: '.png,.jpg,.jpeg',
    maxFileSize: '500KB',
    Fieldset: 'bioSection',
    Style: 'account-photo-upload account-row-start',
    'Column Span': '8',
    Labels: [
      'upload = Upload Photo', 'change = Update Photo', 'remove = Remove Photo', 'title = Crop your photo',
      'save = Save', 'cancel = Cancel', 'errorDefault = Sorry, something went wrong. Please refresh the page and try again.',
      'errorFileSize = Sorry, please upload an image of maximum 500 kb in size.', 'errorFileType = Sorry, please upload .png, .jpeg, or ,jpg file.',
      'photoAlt = Your coach profile photo',
    ].join('\n'),
  },
  sub('describeHeading', 'Describe Yourself', 'bioSection'),
  {
    Name: 'biography', Type: 'textarea', Label: 'Public bio', Placeholder: 'Public bio', Max: '2000', Fieldset: 'bioSection', 'Column Span': '12', Style: 'account-row-start',
  },
  // Tennis career information
  {
    Name: 'careerSection', Type: 'fieldset', Label: 'Tennis career information', Style: 'account-section',
  },
  {
    Name: 'jobTitle', Type: 'text', Label: 'Job Title', Max: '100', 'Max Error Message': 'Maximum 100 characters allowed', Fieldset: 'careerSection', 'Column Span': '6', Autocomplete: 'organization-title',
  },
  {
    Name: 'yearStartedPlaying', Type: 'select', Label: 'Year Started Playing Tennis', Placeholder: 'Select', Fieldset: 'careerSection', 'Column Span': '3', Style: 'account-row-start', ...opts(YEARS),
  },
  {
    Name: 'yearStartedCoaching', Type: 'select', Label: 'Year Started Coaching Tennis', Placeholder: 'Select', Fieldset: 'careerSection', 'Column Span': '3', ...opts(YEARS),
  },
  checks('tennisExperiences', 'Tennis Experience', 'Which of the following apply to you?', EXPERIENCES, 'careerSection', { Style: 'account-choices account-grid' }),
  // Linked Facilities — on the source a search against /coach/facilities + the linked list
  {
    Name: 'linkedFacilities', Type: 'fieldset', Label: 'Linked Facilities', Style: 'account-section',
  },
  {
    Name: 'facilitySearch', Type: 'text', Label: 'Search by zip code or facility name', Fieldset: 'linkedFacilities', 'Column Span': '8', Search: 'facility', 'No Results Message': 'No results found. Try searching by zip code or add a new facility by clicking the link below.', 'Change Label': 'Remove',
  },
  // the linked facilities (search.js) → ProfileUpdateDto.facilities [{ id }]
  {
    Name: 'facilities', Type: 'hidden', Fieldset: 'linkedFacilities', 'API Type': 'json',
  },
  {
    Name: 'noFacilities', Type: 'plain-text', Value: 'No linked facilities', Fieldset: 'linkedFacilities', Style: 'account-empty account-row-start', 'Column Span': '8',
  },
  // Affiliations and professional organizations (the source validates the numbers with the API)
  {
    Name: 'affiliationsSection', Type: 'fieldset', Label: 'Affiliations and professional organizations', Style: 'account-section',
  },
  {
    Name: 'rspa.number', Type: 'text', Label: 'Enter RSPA member number', Fieldset: 'affiliationsSection', 'Column Span': '12', Style: 'pro-number', Labels: PRO_NUMBER_LABELS,
    // source v-form-pro-number: sent as { number, certificationType, status }; cleared → null
    'API Type': 'object-or-null',
  },
  {
    Name: 'ptr.number', Type: 'text', Label: 'Enter PTR member number', Fieldset: 'affiliationsSection', 'Column Span': '12', Style: 'pro-number', Labels: PRO_NUMBER_LABELS,
    // source v-form-pro-number: sent as { number, certificationType, status }; cleared → null
    'API Type': 'object-or-null',
  },
  // the number's check result from USTA (prefill, Phase 2): VALID / INVALID / PENDING + the type
  ...['rspa', 'ptr'].flatMap((n) => [
    { Name: `${n}.status`, Type: 'hidden', Fieldset: 'affiliationsSection' },
    { Name: `${n}.certificationType`, Type: 'hidden', Fieldset: 'affiliationsSection' },
  ]),
  {
    // source baseline-industry-credit-error: a Baseline member with a number entered (not blocking)
    Name: 'proNumberBaselineNote',
    Type: 'plain-text',
    Value: 'Baseline members are not eligible for equivalency. Upgrade to a Rally or above package in order to receive industry credit.',
    Fieldset: 'affiliationsSection',
    Style: 'wizard-error pro-number-baseline-note account-row-start',
    'Column Span': '12',
    'Visible Expression': 'userPackage = "BASELINE"',
  },
  // Coaching experience
  {
    Name: 'coachingSection', Type: 'fieldset', Label: 'Coaching experience', Style: 'account-section',
  },
  checks('playerTypes', 'Player Types', 'Who are the players you currently work with?', PLAYER_TYPES, 'coachingSection', { Style: 'account-choices account-grid' }),
  {
    Name: 'coachType',
    Type: 'radio-group',
    Label: 'Coach Type',
    Description: 'Which role best matches what you do? This helps us personalize your experience and recommend the most relevant content and learning pathway.',
    Fieldset: 'coachingSection',
    Style: 'account-choices account-grid',
    'Column Span': '12',
    ...opts(COACH_TYPES),
  },
  // source conditional blocks: School Coach → three sub-types (required); others → School Partner
  checks('coachProviderTypes', 'School Coach Sub-Types', SUBTYPES_DESC, SCHOOL_TYPES, 'coachingSection', {
    Mandatory: 'true', 'Required Error Message': 'Please select at least one option', Visible: 'false', 'Visible Expression': 'coachType = "SCHOOL_COACH"',
  }),
  // same API field as above — only one of the two groups is enabled at a time
  checks('coachProviderTypes', 'School Coach Sub-Types', SUBTYPES_DESC, SCHOOL_TYPES.slice(2), 'coachingSection', {
    Visible: 'false', 'Visible Expression': `or(${NOT_SCHOOL.map((c) => `coachType = "${c}"`).join(', ')})`,
  }),
  checks('adaptiveTennisSpecialities', 'Adaptive Tennis Specialties', 'Which of the following have you coached?', ADAPTIVE, 'coachingSection', { Style: 'account-choices account-grid' }),
  checks('spokenLanguages', 'Languages', 'Which of the following languages are you fluent in?', LANGUAGES, 'coachingSection', { Style: 'account-choices account-grid' }),
  {
    Name: 'save',
    Type: 'submit',
    Label: 'Save',
    Value: 'Updates saved',
    Style: 'sticky-save',
    // source :error-map (Edit Profile): the RSPA / PTR number belongs to another account
    'Error Map': '50010 = This member number is already registered to another account. Please verify your number or contact coachcare@usta.com if you believe this is an error.',
  },
];

// the source's Safe Play Approved pop-up is on the account pages (v-safe-play-approved-modal)
await writeSheet('account-sample', apiMap([...safePlayApprovedRows(), ...account], {
  requests: [{ value: 'PUT /v1/profile/me/account' }],
  // prefill (source: ① lightweight, read-only member information · ② the account, saved back)
  loads: ['GET /v1/profile/lightweight | display', 'GET /v1/profile/me/account'],
  noSend: ['uaid', 'firstName', 'lastName', 'dateOfBirth', 'email'],
}));
// Edit Profile is gated by membership state, as on the source (conditional containers on
// account/edit-profile, read 2026-12-01): ACTIVE / CANCELED-PENDING_EXPIRATION → the form; no
// membership → Package Required + Join; LAPSED → + Renew; SUSPENDED → Safe Play approval needed.
// The hidden user rows are filled by form.js from scripts/user-context.js (real profile in Phase 2,
// "preview as" persona for demo / QA) and never submitted. Panels start hidden (safe default).
// Sign-in is PARKED until USTA sign-in works on our site (Phase 2): the hidden row `signInParked`
// (Value `yes`) shows the form to signed-out visitors instead of the Sign in card. Authors set it
// to `no` in the sheet to turn the sign-in gate back on — no code change. The package / lapsed /
// Safe Play messages are not affected.
const PARKED = 'signInParked = "yes"';
const gateNote = (Name, state, title, text, link) => ({
  Name,
  Type: 'plain-text',
  richText: 'true',
  Style: 'account-gate',
  Visible: 'false',
  'Visible Expression': state === 'signedout' ? `and(userState = "signedout", not(${PARKED}))` : `userState = "${state}"`,
  Value: `<h2>${title}</h2><p>${text}</p><p><a href="${link.href}"${link.aria ? ` aria-label="${link.aria}"` : ''}${link.newTab ? ' target="_blank" rel="noopener"' : ''}>${link.label}</a></p>`,
});
const PACKAGE_REQUIRED = 'USTA Coaching Package Required';
const profileGated = [
  { Name: 'userState', Type: 'hidden' },
  // eligibility lines + Baseline note (scripts/user-context.js)
  { Name: 'userIsUnder18', Type: 'hidden' },
  { Name: 'userSafePlay', Type: 'hidden' },
  { Name: 'userPackage', Type: 'hidden' },
  ...safePlayApprovedRows(),
  { Name: 'signInParked', Type: 'hidden', Value: 'yes' },
  gateNote('gateSignedOut', 'signedout', 'Sign in', 'Sign in to edit your coach profile.', { href: `${SOURCE}/en/home/account/dashboard.html`, label: 'Sign In' }),
  gateNote('gateNoPackage', 'none', PACKAGE_REQUIRED, 'You must have an active USTA Coaching package to access the Edit Profile page.', { href: '/drafts/meet/wizard/join', label: 'Join' }),
  gateNote('gateLapsed', 'lapsed', PACKAGE_REQUIRED, 'You must have an active USTA Coaching package to access the Edit Profile page.', { href: '/drafts/meet/wizard/join', label: 'Renew' }), // the Join wizard, as every gate (source FG-4)
  gateNote('gateSuspended', 'suspended', PACKAGE_REQUIRED, 'You must be Safe Play approved to access the Edit Profile page.', {
    // source: "Start" (aria-label "Start Safe Play"), in a new tab (FG-3)
    href: `${USTA}/en/home/safe-play/check-your-status.html`, label: 'Start', aria: 'Start Safe Play', newTab: true,
  }),
  // every top-level panel + Save: only for an active member (or signed out while sign-in is parked)
  ...profile.map((r) => (r.Fieldset || !(r.Style === 'account-section' || r.Type === 'submit') ? r : {
    ...r, Visible: 'false', 'Visible Expression': `or(userState = "active", and(userState = "signedout", ${PARKED}))`,
  })),
];

await writeSheet('profile-sample', apiMap(profileGated, {
  requests: [{ value: 'PUT /v1/profile/me' }],
  loads: ['GET /v1/profile/me'], // prefill (source container GET / PUT /profile/me)
  // rspa / ptr `.status` + `.certificationType` go with the number (one object, source FG-36)
  noSend: ['fullName', 'facilitySearch', 'picture', 'signInParked'],
  // docs show Java `Year` as { value, leap }; the JSON is most likely the number — confirm (USTA)
  types: { yearStartedPlaying: 'integer', yearStartedCoaching: 'integer' },
}));
// eslint-disable-next-line no-console
console.log(`wrote ${account.length} + ${profileGated.length} rows`);
