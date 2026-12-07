#!/usr/bin/env node
/**
 * Writes the two SAMPLE wizard form sheets (DA-sheet JSON format) used by the
 * drafts/meet wizard pages:
 *   content/drafts/meet/forms/quiz-sample.json        — "What's your coach type" quiz (4 questions)
 *   content/drafts/meet/forms/join-wizard-sample.json — Join wizard, all steps + package choice
 *   content/drafts/meet/forms/onboarding-sample.json  — dashboard onboarding (questions,
 *     demographics, fast-track, school partner, thanks)
 *
 * Copy comes from the source (www.ustacoaching.com): the quiz from the `v-quiz` configuration
 * in the account pages' server HTML (migration-work/account-forms/source-html/), the Join steps
 * from the client walkthrough screenshots (2026-12-01). Field values in the Join sample are
 * PLACEHOLDER data — on the real site they are prefilled from the USTA profile API (Phase 2).
 *
 * Wizard contract (Custom Type `wizard`, blocks/form/components/wizard/):
 *   - the wizard row is a `fieldset`; its child fieldsets (Fieldset = the wizard's Name) are
 *     the steps
 *   - step Label = the step title, step Description = the line under it
 *   - the submit row sits in the wizard (after the steps) and replaces Next on the last step
 *   - wizard-row columns: Step Label ("Question" → "QUESTION 1 / 4"), Back Label, Next Label,
 *     Step Error Message (shown while the current step is incomplete)
 *   - a step with a Visible Expression is skipped while hidden (counter + dots follow)
 *
 * Usage: node tools/forms/wizard-samples.mjs
 */
import {
  OUT, SOURCE, opts, writeSheet, apiMap, STATES, ZIP, PHONE, COACH_TYPES, GENDERS, RACES,
  addressCheckRow, safePlayRequiredRow,
  // Node ESM needs the full file name of a local module
  // eslint-disable-next-line import/extensions
} from './sheet-lib.mjs';

const REQUIRED_INFO = (name, step) => ({
  Name: name, Type: 'plain-text', Value: '* Required Information', Fieldset: step, Style: 'wizard-required',
});

/* ---------------------------------------------------------------- quiz -- */
// option codes + labels = the source v-quiz :key-values-map (labels / alternativeLabel)
const STATUS = [
  ['CURRENT_COACH', 'Yes, I’m a coach right now.'],
  ['PAST_COACH', 'I’ve coached before but not currently.'],
  ['INTERESTED_COACH', 'Nope, not a coach, but I’m interested in leveling up my coaching game (parents, helpers, volunteers, we see you!).'],
];
// [code, label (coach), alternativeLabel (not a coach yet)]
const ROLES = [
  ['SCHOOL_COACH_PE', 'I’m a teacher rocking tennis during PE Class.', 'I am interested in running tennis during PE.'],
  ['SCHOOL_COACH_TEAM', 'I coach a school’s team tennis program.', 'I am interested in coaching a school’s team tennis program.'],
  ['SCHOOL_COACH_AFTERSCHOOL', 'After-school tennis leader here!', 'I am interested in running an after-school tennis program.'],
  ['COMMUNITY_COACH_VOLUNTEER', 'I currently volunteer on-court with a community tennis program.', 'I am interested in volunteering on-court with a community tennis program.'],
  ['PARENT_GUARDIAN_COACH', 'I am a parent/guardian helping my child with tennis on-court.', 'I’m a parent or guardian interested in helping my future tennis star.'],
  ['COMMUNITY_COACH_FRIENDS', 'I currently help teach tennis to my friends.', 'I am interested in helping teach a friend on-court.'],
  ['PROFESSIONAL_SELF_EMPLOYED', 'I am employed as a coach at a tennis club or facility.', 'I am interested in becoming a coach at a tennis club or facility.'],
  ['PROFESSIONAL_CLUB_EMPLOYED', 'I am a self-employed tennis coach (CEO of my court!)', 'I am interested in becoming a self-employed tennis coach.'],
  ['TENNIS_ENTHUSIAST_PART_TIME', 'I balance a full-time career while teaching tennis part-time.', 'I am interested in becoming a tennis enthusiast who balances a full-time career while teaching tennis part-time.'],
  ['COLLEGE_COACH', 'I’m College Coach guiding collegiate athletes to reach their potential on and off the court.', 'I’m interested in becoming a College Coach.'],
  ['JUNIOR_TEAM_TENNIS_CAPTAIN', 'I am a Junior Team Tennis captain helping junior players to develop skills and sportsmanship through team competition.', 'I am interested in being a Junior Team Tennis captain.'],
];
const COURT_TIME = [
  ['LESS_THAN_20_HOURS', 'Less than 20 hours'],
  ['20_29_HOURS', '20–29 hours'],
  ['30_PLUS_HOURS', '30+ hours'],
];
const PLAYERS = [
  ['ADULTS', 'Adults'], ['COLLEGE_TEAMS', 'College teams'], ['FRIENDS_OF_MINE', 'Friends of mine'],
  ['HIGH_SCHOOL_TEAMS', 'High school teams'], ['HIGH_PERFORMANCE_ADULTS', 'High-performance adults'],
  ['HIGH_PERFORMANCE_JUNIORS', 'High-performance juniors'], ['MIDDLE_SCHOOL_TEAMS', 'Middle school teams'],
  ['MY_OWN_KIDS', 'My own kids'], ['RED_ORANGE_GREEN_BALL', 'Red, Orange, and Green Ball Progression players'],
  ['SOCIAL_PLAY', 'Social players'], ['YOUTH', 'Youth'], ['WHEELCHAIR_ADAPTIVE_PLAYERS', 'Wheelchair / Adaptive players'],
];
// source (v-quiz showAlternativeLabel): the alternative wording is used for PAST_COACH and
// INTERESTED_COACH — the coach wording only for CURRENT_COACH
// Q2's answers come in three titled groups on the source (v-quiz__group / v-onboarding__group);
// one question for the API: every group sends as COACH_ROLE (API Name), at least one tick overall
// group Names = the source's group codes (key-values map; sent as `group_code`, QO-9)
const ROLE_GROUPS = [
  ['SCHOOL_COACH_STARS', 'School Coach Stars', ['SCHOOL_COACH_PE', 'SCHOOL_COACH_TEAM', 'SCHOOL_COACH_AFTERSCHOOL', 'COLLEGE_COACH']],
  ['PARENT_VOLUNTEER_HEROES', 'Parents and Volunteer Heroes', ['COMMUNITY_COACH_VOLUNTEER', 'PARENT_GUARDIAN_COACH', 'COMMUNITY_COACH_FRIENDS', 'JUNIOR_TEAM_TENNIS_CAPTAIN']],
  ['PROFESSIONAL_COACHES', 'Professional Coaches', ['PROFESSIONAL_SELF_EMPLOYED', 'PROFESSIONAL_CLUB_EMPLOYED', 'TENNIS_ENTHUSIAST_PART_TIME']],
];
const roleGroups = (step, alternative) => ROLE_GROUPS.map(([Name, Label, codes]) => ({
  Name,
  Type: 'checkbox-group',
  Label,
  Fieldset: step,
  Style: 'wizard-choices wizard-group',
  'API Name': 'COACH_ROLE',
  ...opts(codes.map((code) => {
    const [, label, alt] = ROLES.find(([c]) => c === code);
    return [code, alternative ? alt : label];
  })),
}));
const IS_NEW = 'or(COACH_STATUS = "PAST_COACH", COACH_STATUS = "INTERESTED_COACH")';
const IS_COACH = 'COACH_STATUS = "CURRENT_COACH"';

// quiz results: code (recommended-package) · coach type (/profile/coach-types) · results page
// (source :results-urls)
const QUIZ_RESULTS = [
  ['FT_PROF_COACH', 'Full-time Professional Coach (30+ hours)', 'ft-pro-coach'],
  ['PT_PROF_COACH', 'Part-Time Professional Coach (< 30 hours)', 'pt-pro-coach'],
  ['COLLEGE_COACH', 'College Coach', 'college-coach'],
  ['SCHOOL_COACH', 'School Coach', 'school-coach'],
  ['VOLUNTEER_OR_EMERGING_COACH', 'Volunteer or Emerging Coach', 'volunteer-emerging-coach'],
  ['PARENT_GUARDIAN_COACH', 'Parent / Guardian Coach', 'guardian-coach'],
];
const QUIZ_RESULT_TEXT = 'Congrats! Based on your answers, we’ve matched you to your perfect membership package and learning pathway. Keep exploring, growing, and making a difference on the court. Ready to unlock even more resources and tools tailored just for you?';
const quiz = [
  {
    Name: 'quiz',
    Type: 'fieldset',
    'Custom Type': 'wizard',
    Style: 'wizard-quiz wizard-modal wizard-hide-next',
    'Step Label': 'Question',
    'Back Label': 'Back',
    'Next Label': 'Next',
    'Step Error Message': '* Please select an option to continue',
  },
  // Q1
  {
    Name: 'statusStep', Type: 'fieldset', Label: 'Coach or Not, What’s Your Current Tennis Vibe?', Fieldset: 'quiz',
  },
  REQUIRED_INFO('statusRequired', 'statusStep'),
  {
    Name: 'COACH_STATUS',
    Type: 'radio-group',
    Label: 'Coach or Not, What’s Your Current Tennis Vibe?',
    Mandatory: 'true',
    Fieldset: 'statusStep',
    Style: 'wizard-choices',
    ...opts(STATUS),
  },
  // Q2 — wording depends on Q1 (source: label vs alternativeLabel)
  {
    Name: 'roleStep',
    Type: 'fieldset',
    Label: 'What coaching role do you rock?',
    Fieldset: 'quiz',
    Description: 'In tennis, there is a role for everyone. Which role is the closest to what you do? (Pick all that apply!)',
    'Visible Expression': IS_COACH,
  },
  REQUIRED_INFO('roleRequired', 'roleStep'),
  ...roleGroups('roleStep', false),
  {
    Name: 'roleStepNew',
    Type: 'fieldset',
    Label: 'What coaching role are you interested in rocking?',
    Fieldset: 'quiz',
    Description: 'In tennis, there is a role for everyone. Which role is the closest to what you do? (Pick all that apply!)',
    Visible: 'false',
    'Visible Expression': IS_NEW,
  },
  REQUIRED_INFO('roleNewRequired', 'roleStepNew'),
  ...roleGroups('roleStepNew', true),
  // Q3 — same pattern
  {
    Name: 'courtStep',
    Type: 'fieldset',
    Label: 'How Much Court Time Are You Putting In?',
    Fieldset: 'quiz',
    Description: 'Whether you’re living on the court or helping out part-time, every hour counts.',
    'Visible Expression': IS_COACH,
  },
  REQUIRED_INFO('courtRequired', 'courtStep'),
  {
    Name: 'COURT_TIME',
    Type: 'radio-group',
    Label: 'How Much Court Time Are You Putting In?',
    Mandatory: 'true',
    Fieldset: 'courtStep',
    Style: 'wizard-choices',
    ...opts(COURT_TIME),
  },
  {
    Name: 'courtStepNew',
    Type: 'fieldset',
    Label: 'How Much Court Time do you want to put in?',
    Fieldset: 'quiz',
    Description: 'Whether you’re living on the court or helping out part-time, every hour counts.',
    Visible: 'false',
    'Visible Expression': IS_NEW,
  },
  REQUIRED_INFO('courtNewRequired', 'courtStepNew'),
  {
    Name: 'COURT_TIME', // same question, alternative wording (only one is enabled)
    Type: 'radio-group',
    Label: 'How Much Court Time do you want to put in?',
    Mandatory: 'true',
    Fieldset: 'courtStepNew',
    Style: 'wizard-choices',
    ...opts(COURT_TIME),
  },
  // Q4 — tile buttons on the source (`questionButton`)
  {
    Name: 'playerStep',
    Type: 'fieldset',
    Label: 'Who’s On Your Tennis Dream Team?',
    Fieldset: 'quiz',
    Description: 'Who are the players you currently work with - or want to coach someday? (Pick all that apply!)',
  },
  REQUIRED_INFO('playerRequired', 'playerStep'),
  {
    Name: 'PLAYER_TYPE',
    Type: 'checkbox-group',
    Label: 'Who’s On Your Tennis Dream Team?',
    Mandatory: 'true',
    Fieldset: 'playerStep',
    Style: 'wizard-choices wizard-tiles',
    ...opts(PLAYERS),
  },
  // Result (source VQuizResult): after Next on the last question, USTA's recommended-package
  // answer picks the screen — title = the coach type, Discover My Pathway → its results page,
  // Start Over → question 1 (answers kept). components/wizard/quiz-result.js fills `quizResult`
  // (Phase 2: the USTA call; preview: ?quiz-result=<CODE>). Without an answer the source shows
  // the screen with no title — the `quizResult = ""` step.
  {
    Name: 'quizResult', Type: 'hidden', Fieldset: 'quiz', 'API Name': '-',
  },
  ...[['', ''], ...QUIZ_RESULTS].flatMap(([code, title, page]) => [
    {
      Name: `result${code ? code.replace(/_/g, '') : 'None'}`,
      Type: 'fieldset',
      Label: title,
      Fieldset: 'quiz',
      Style: 'wizard-result',
      Description: QUIZ_RESULT_TEXT,
      // the no-result screen starts shown (quizResult starts empty), so the last question has Next
      ...(code ? { Visible: 'false' } : {}),
      'Visible Expression': `quizResult = "${code}"`,
    },
    {
      Name: `result${code ? code.replace(/_/g, '') : 'None'}Links`,
      Type: 'plain-text',
      richText: 'true',
      Fieldset: `result${code ? code.replace(/_/g, '') : 'None'}`,
      Style: 'wizard-links',
      Value: `${page ? `<a href="/en/home/results/${page}">Discover My Pathway</a>` : ''}<a href="#wizard-start">Start Over</a>`,
    },
  ]),
];

/* -------------------------------------------------------- join wizard -- */

// source name rules (wizard personal information: letters, - ' and space; last name also .)
// source wizard names: trimmed + capitalised on blur, locked once prefilled (isReadonly)
// under 18: the profile's date of birth (persona / Phase 2) or the one typed in step 1
const UNDER_18 = 'or(userIsUnder18 = true(), and(age(dateOfBirth) >= 0, age(dateOfBirth) < 18))';
const NAME_STYLE = 'input-trim input-capitalize lock-if-filled';
const NAME_RULE = (Pattern) => ({
  Pattern, 'Pattern Error Message': 'Please enter a valid name', 'Required Error Message': 'Required field',
});

const addressCheck = (step, title) => addressCheckRow(`${step}AddressCheck`, step, title, { wizard: true });

const address = (prefix, step, required) => {
  const req = required ? { Mandatory: 'true', 'Required Error Message': 'Required field' } : {};
  // the business step lays city · state · zip · country · phone out as five equal fields (source)
  const span = (n) => (prefix === 'businessInfo' ? { Style: 'wizard-fifth' } : { 'Column Span': n });
  // `work` is only valid before tel / email tokens — the business address is its own section
  const ac = prefix === 'shippingAddress' ? 'shipping' : 'section-business';
  return [
    {
      Name: `${prefix}.addressLine1`, Type: 'text', Label: 'Address Line 1', Fieldset: step, 'Column Span': '6', Autocomplete: `${ac} address-line1`, ...req,
    },
    {
      // sent as "" when emptied (source: the whole address), so clearing it clears it at USTA
      Name: `${prefix}.addressLine2`, Type: 'text', Label: 'Address Line 2', Fieldset: step, 'Column Span': '6', Autocomplete: `${ac} address-line2`, 'API Type': 'string',
    },
    {
      Name: `${prefix}.city`, Type: 'text', Label: 'City', Fieldset: step, ...span('2'), Autocomplete: `${ac} address-level2`, ...req,
    },
    {
      Name: `${prefix}.state`, Type: 'select', Label: 'State', Placeholder: 'State', Fieldset: step, ...span('2'), ...opts(STATES), ...req,
    },
    {
      Name: `${prefix}.zip`, Type: 'text', Label: 'Zip Code', Fieldset: step, ...span('2'), Autocomplete: `${ac} postal-code`, ...ZIP, ...req,
    },
    {
      Name: `${prefix}.country`, Type: 'text', Label: 'Country', Value: 'United States', ReadOnly: 'true', Fieldset: step, ...span('6'),
    },
  ];
};

// name (API) + description (the wizard's authored :school-provider-answers-map)
const SCHOOL_TYPES = [
  ['PE_TEACHER', 'PE Teacher: Access free standards-based curricula and equipment to help grow tennis in your PE classes.'],
  ['TEAM_COACH', 'Team Coach: Access free practice plans and additional resources to help your team succeed.'],
  ['SCHOOL_PARTNER', 'School Partner: Become a school partner and grow the game of tennis — and your business.'],
];
const REFERRALS = [
  ['TENNIS_COACH_INSTRUCTOR', 'Tennis coach/instructor'], ['TENNIS_FACILITY_CLUB', 'Tennis facility/club'],
  ['USTA_SECTION_DISTRICT_STAFF', 'USTA Section/District Staff'], ['FRIENDS_OR_FAMILY', 'Friend or family recommendation'],
  ['NJTL_NETWORK', 'NJTL network'], ['USTA_WEBSITE', 'USTA website'], ['USTA_NEWSLETTER', 'USTA newsletter'],
  ['INSTAGRAM', 'Instagram'], ['FACEBOOK', 'Facebook'], ['TWITTER_X', 'Twitter/X'], ['TIKTOK', 'TikTok'],
  ['YOUTUBE', 'YouTube'], ['LINKEDIN', 'LinkedIn'], ['TENNIS_SPECIFIC_SOCIAL_COMMUNITIES', 'Tennis-specific social communities'],
  ['USTA_EVENT_TOURNAMENT', 'At a USTA event/tournament'], ['PROF_TENNIS_TOURNAMENT_EVENT', 'At a professional tennis tournament/event'],
  ['MAGAZINE_PUBLICATION', 'Magazine/publication'], ['SEARCH_ENGINE', 'Search Engine (Google, Bing, etc.)'],
  ['ADVERTISEMENT', 'Advertisement'],
];
// "Choose your package" = the source tiers XF inside v-wizard (:cards); Select → the tier's
// Gallagher disclaimer page (source :gallagher-pages-map — migrated pages)
// promo banner (`v-tiers-card__banner`) is switched off on the live site (2026-12-02); to show it,
// add e.g. `promo: 'LAUNCH OFFER! Use Promo Code: USTACOACHING20 for 20% off!'` to a tier — it
// renders as the lime corner tag. Card markup: <p><i>promo</i></p> <h3>title</h3>
// <p><strong>price</strong></p> <p><b>Best for:</b> …</p> <ul>benefits</ul> <p><a>Select</a></p>;
// Style `wizard-tier-recommended` + <p><em>Recommended</em></p> = the lime recommended card
const TIER_BASE = ['20% gear discount (with prerequisites)', 'Serve Tennis Software'];
const TIER_SHARED = ['IHG Exclusive Travel Discounts', 'Exclusive Hyperice Discounts (Up to 25% Off)'];
const TIER_EXTRA = ['McDavid Discounts (40% Off)', 'Dermasport Discounts (30% Off)'];
const PAID_START = ['Wilson 20% Tennis Ball discount', '20% gear discount (with prerequisites)', '30% gear discount (with prerequisites)'];
const TIERS = [
  {
    code: 'baseline',
    title: 'Baseline',
    price: 'Free',
    bestFor: 'Parents or guardian coaches and school coaches',
    items: [...TIER_BASE, 'Limited access to the USTA Coaching Online Learning Hub', 'Member exclusive benefits', ...TIER_SHARED, ...TIER_EXTRA, '10% Discount to the USTA Coaching Shop'],
  },
  {
    code: 'rally',
    title: 'Rally',
    price: '$49/year',
    bestFor: 'School coaches, emerging coaches, and part-time professionals (Safe Play approval required)',
    items: [...PAID_START, 'Serve Tennis Software', 'TennisDrills.TV', 'Full access to the USTA Coaching Online Learning Hub', 'Alternative medicine discounts', 'Exclusive Events', ...TIER_SHARED, 'Access to Marketing Generator', ...TIER_EXTRA, '15% Discount to the USTA Coaching Shop'],
  },
  {
    code: 'pro',
    title: 'Pro',
    price: '$149/year',
    bestFor: 'College coaches, part-time and full-time professionals (Safe Play approval required)',
    items: [...PAID_START, '50% gear discount (with prerequisites)', 'Serve Tennis Software', 'TennisDrills.TV', 'Full access to the USTA Coaching Online Learning Hub', 'Accident & disability insurance', 'Alternative medicine discounts', 'Exclusive Events', ...TIER_SHARED, 'Access to Marketing Generator', ...TIER_EXTRA, '20% Discount to the USTA Coaching Shop'],
  },
  {
    code: 'pro-plus',
    title: 'Pro Plus',
    price: '$249/year',
    bestFor: 'Professional coaches who want liability insurance (Safe Play approval required)',
    items: [...PAID_START, '50% gear discount (with prerequisites)', 'Serve Tennis Software', 'TennisDrills.TV', 'Full access to the USTA Coaching Online Learning Hub', 'General liability insurance plus unlimited additionally insured facilities', 'Accident & disability insurance', 'Alternative medicine discounts', 'Exclusive Events', ...TIER_SHARED, 'Access to Marketing Generator', ...TIER_EXTRA, '20% Discount to the USTA Coaching Shop'],
  },
];
const tierRow = (t, step = 'packageStep') => ({
  Name: `${step}-tier-${t.code}`,
  Type: 'plain-text',
  richText: 'true',
  Fieldset: step,
  // paid packages need Safe Play approval first (source checkSafePlay → Safe Play Required pop-up)
  Style: t.code === 'baseline' ? 'wizard-tier' : 'wizard-tier wizard-tier-paid',
  'Column Span': '3',
  Value: [
    t.promo ? `<p><i>${t.promo}</i></p>` : '',
    `<h3>${t.title}</h3>`,
    `<p><strong>${t.price}</strong></p>`,
    `<p><b>Best for:</b> ${t.bestFor}</p>`,
    `<ul>${t.items.map((i) => `<li>${i.replaceAll('&', '&amp;')}</li>`).join('')}</ul>`,
    `<p><a href="/en/home/membership-benefits/gallagher-disclaimer-${t.code}">Select</a></p>`,
  ].join(''),
});

// User context (blocks/form/form.js applyUserContext ← scripts/user-context.js): hidden rows the
// rules below use; filled from the signed-in profile (Phase 2) or a "preview as" persona; never
// submitted. Source rules: members skip the provider steps; under 18 → Baseline only.
const userRows = (...names) => names.map((Name) => ({ Name, Type: 'hidden' }));

const joinWizard = [
  ...userRows('userIsMember', 'userIsUnder18', 'userIsSafePlayApproved'),
  {
    Name: 'join',
    Type: 'fieldset',
    'Custom Type': 'wizard',
    Style: 'wizard-join wizard-modal',
    'Step Label': 'Question',
    'Back Label': 'Back',
    'Next Label': 'Next',
    'Step Error Message': '* Please complete required fields to continue',
    // source v-wizard error-map (WP-18)
    'Error Map': '50002 = Account already exists. Please sign in.',
  },
  // Step 1 — personal information (name / date of birth come read-only from the USTA account)
  {
    Name: 'personalStep', Type: 'fieldset', Label: 'Personal Information', Fieldset: 'join', Style: 'wizard-skip-complete',
  },
  REQUIRED_INFO('personalRequired', 'personalStep'),
  {
    // editable like the source; Phase 2 prefills them from USTA and locks them (source isReadonly)
    Name: 'firstName', Type: 'text', Label: 'First Name', Mandatory: 'true', Fieldset: 'personalStep', 'Column Span': '3', Style: NAME_STYLE, Autocomplete: 'given-name', ...NAME_RULE("^[a-zA-Z\\-' ]+$"),
  },
  {
    Name: 'lastName', Type: 'text', Label: 'Last Name', Mandatory: 'true', Fieldset: 'personalStep', 'Column Span': '3', Style: NAME_STYLE, Autocomplete: 'family-name', ...NAME_RULE("^[a-zA-Z\\-' .]+$"),
  },
  {
    Name: 'dateOfBirth', Type: 'date', Label: 'Date of Birth', Mandatory: 'true', Fieldset: 'personalStep', 'Column Span': '6', Style: 'lock-if-filled date-selects', Autocomplete: 'bday', 'Required Error Message': 'Required field',
  },
  {
    Name: 'shippingNote',
    Type: 'plain-text',
    Fieldset: 'personalStep',
    Style: 'wizard-note',
    Value: 'Please provide your preferred mailing address. Your USTA Coaching welcome gifts will be delivered to this address. (Note: We can only ship to U.S. addresses at this time)',
  },
  addressCheck('personalStep', 'Shipping Address Verification'),
  ...address('shippingAddress', 'personalStep', true),
  // filled by the address check (a matched address), sent with the shipping address (source)
  // sent even when empty, like line 2 (source: the whole address object)
  { Name: 'shippingAddress.latitude', Type: 'hidden', Fieldset: 'personalStep', 'API Type': 'string' },
  { Name: 'shippingAddress.longitude', Type: 'hidden', Fieldset: 'personalStep', 'API Type': 'string' },
  {
    Name: 'coachContactEmail',
    Type: 'email',
    Label: 'Email',
    Mandatory: 'true',
    Fieldset: 'personalStep',
    'Column Span': '3',
    Autocomplete: 'email',
    Style: 'field-tooltip', // the source's (i) next to the label (Join wizard :email-tooltip)
    'Required Error Message': 'Required field',
    // source wizard email regex /^[\w-.]+@[\dA-Za-z-]+\.[\d.A-Za-z]+$/ (WP-9)
    Pattern: '^[\\w.\\-]+@[\\dA-Za-z\\-]+\\.[\\d.A-Za-z]+$',
    'Pattern Error Message': 'Please enter a valid email address',
    Description: 'This email address will be used for communication for the public coach profile and can be updated in your settings any time.',
  },
  {
    Name: 'mobilePhone', Type: 'tel', Label: 'Phone', Mandatory: 'true', Fieldset: 'personalStep', 'Column Span': '3', Autocomplete: 'tel', 'Required Error Message': 'Required field', ...PHONE,
  },
  // Step 2 — provider type (source: only for visitors WITHOUT an active membership)
  {
    Name: 'providerStep', Type: 'fieldset', Label: 'Choose your provider type', Fieldset: 'join', 'Visible Expression': 'not(userIsMember = true())',
  },
  REQUIRED_INFO('providerRequired', 'providerStep'),
  {
    Name: 'coachType',
    Type: 'radio-group',
    Label: 'Choose your provider type',
    Mandatory: 'true',
    Fieldset: 'providerStep',
    // source v-wizard-provider-type: cards (title · SELECT · circle), 3 per row
    Style: 'wizard-choices wizard-provider-cards',
    Labels: 'select = Select',
    ...opts(COACH_TYPES),
  },
  // Step 3 — school provider type (only for provider type SCHOOL_COACH; several allowed)
  {
    Name: 'schoolProviderStep',
    Type: 'fieldset',
    Label: 'Choose your school provider type',
    Fieldset: 'join',
    Visible: 'false',
    'Visible Expression': 'and(not(userIsMember = true()), coachType = "SCHOOL_COACH")',
  },
  REQUIRED_INFO('schoolProviderRequired', 'schoolProviderStep'),
  {
    Name: 'coachProviderTypes',
    Type: 'checkbox-group',
    // source wizard provider-type payload: every option with isSelected (FG-25 exception)
    'API Type': 'all-options',
    Label: 'Choose your school provider type',
    Mandatory: 'true',
    Fieldset: 'schoolProviderStep',
    Style: 'wizard-choices wizard-provider-cards',
    Labels: 'select = Select',
    ...opts(SCHOOL_TYPES),
  },
  // Step 4 — business information (optional)
  {
    Name: 'businessStep',
    Type: 'fieldset',
    Label: 'Optional: Tell us about your tennis business',
    Fieldset: 'join',
    Description: 'Add your business details to help us serve you better and connect you with relevant opportunities.',
  },
  {
    Name: 'businessInfo.businessName', Type: 'text', Label: 'Business Name', Max: '50', 'Max Error Message': 'Business Names must be 50 characters or less.', Fieldset: 'businessStep', 'Column Span': '12', Autocomplete: 'organization',
  },
  addressCheck('businessStep', 'Business Address Verification'),
  ...address('businessInfo', 'businessStep', false),
  {
    Name: 'businessInfo.businessPhone', Type: 'tel', Label: 'Phone', Fieldset: 'businessStep', Style: 'wizard-fifth', Autocomplete: 'work tel', ...PHONE,
  },
  // Step 5 — referral (source: one choice required, options /profile/referral-sources)
  {
    Name: 'referralStep',
    Type: 'fieldset',
    Style: 'wizard-skip-complete', // source WP-17: skipped when a referral is already saved
    Label: 'How did you hear about us?',
    Description: 'Please select one',
    Fieldset: 'join',
  },
  REQUIRED_INFO('referralRequired', 'referralStep'),
  {
    Name: 'referral.code',
    Type: 'radio-group',
    Label: 'How did you hear about us?',
    Mandatory: 'true',
    Fieldset: 'referralStep',
    Style: 'wizard-choices wizard-tiles',
    ...opts(REFERRALS),
  },
  // Choose your package — the closing screen (not counted). Source: an under-18 visitor sees
  // "Age eligible packages" with Baseline only; a paid tier without Safe Play approval opens the
  // Safe Play Required pop-up instead of the Gallagher page.
  {
    Name: 'packageStep',
    Type: 'fieldset',
    Label: 'Choose your package',
    Fieldset: 'join',
    Style: 'wizard-result wizard-package',
    Description: 'Choose your USTA Coaching package to proceed. Can’t decide? Find your perfect fit.',
    'Visible Expression': `not(${UNDER_18})`,
  },
  {
    Name: 'packageQuiz',
    Type: 'plain-text',
    richText: 'true',
    Fieldset: 'packageStep',
    Style: 'wizard-links',
    // source: Take Quiz closes the wizard and opens the quiz (scripts/wizard-links.js)
    Value: '<a href="#quiz">Take Quiz</a>',
  },
  ...TIERS.map((t) => tierRow(t)),
  safePlayRequiredRow('packageStep'),

  // under 18 (source: age-eligible-title / -description): Baseline only
  {
    Name: 'packageStepUnder18',
    Type: 'fieldset',
    Label: 'Age eligible packages',
    Fieldset: 'join',
    Style: 'wizard-result wizard-package wizard-age-eligible',
    Description: 'Heads up! Based on your age, Baseline is the only package available for you.',
    Visible: 'false',
    'Visible Expression': UNDER_18,
  },
  tierRow(TIERS[0], 'packageStepUnder18'),
  {
    Name: 'packageBackUnder18',
    Type: 'plain-text',
    richText: 'true',
    Fieldset: 'packageStepUnder18',
    Style: 'wizard-links wizard-links-quiet',
    Value: `<a href="${SOURCE}/en/home/account/mybenefits.html">Back to benefits</a>`,
  },
];

/* --------------------------------------------------------- onboarding -- */
// Source `v-onboarding` (account dashboard): its own question copy (same codes as the quiz), then
// Demographic information, Fast-Track, School Partner pitch and the "Thanks for sharing" screen.
// The source saves each step (PUT /profile/me/onboarding…) — this sample has no submit row.
const OB_STATUS = STATUS.map(([code, label]) => [code, code === 'CURRENT_COACH' ? 'Yes, I’m a coach right now. It’s my jam!' : label]);
const OB_ROLE_DESC = 'The tennis court has a role for everyone. Which sounds like you? (Pick all that apply!)';
const APPROVAL_NOTE = '* Note - your approval can take up to 48 hours to display in your USTA Coaching profile.';

const onboarding = [
  {
    Name: 'onboarding',
    Type: 'fieldset',
    'Custom Type': 'wizard',
    Style: 'wizard-onboarding wizard-modal wizard-hide-next',
    'Step Label': 'Question',
    'Back Label': 'Back',
    'Next Label': 'Next',
    'Step Error Message': '* Please select an option to continue',
  },
  // segment rows: school partner (Phase 2: GET /profile/me/school-partner/info), package
  ...userRows('userIsSchoolPartner', 'userPackageCode'),
  // questions (only the unanswered ones open on the source)
  {
    Name: 'obStatusStep', Type: 'fieldset', Label: 'Coach or Not, What’s Your Current Tennis Vibe?', Fieldset: 'onboarding',
    Style: 'wizard-skip-start', // answered on an earlier visit: opens at the first unanswered question (source)
  },
  REQUIRED_INFO('obStatusRequired', 'obStatusStep'),
  {
    Name: 'COACH_STATUS',
    Type: 'radio-group',
    Label: 'Coach or Not, What’s Your Current Tennis Vibe?',
    Mandatory: 'true',
    Fieldset: 'obStatusStep',
    Style: 'wizard-choices',
    ...opts(OB_STATUS),
  },
  {
    Name: 'obRoleStep',
    Type: 'fieldset',
    Label: 'Tennis hat time. What role do you rock?',
    Fieldset: 'onboarding',
    Style: 'wizard-skip-start', // answered on an earlier visit: opens at the first unanswered question (source)
    Description: OB_ROLE_DESC,
    'Visible Expression': IS_COACH,
  },
  REQUIRED_INFO('obRoleRequired', 'obRoleStep'),
  ...roleGroups('obRoleStep', false),
  {
    Name: 'obRoleStepNew',
    Type: 'fieldset',
    Label: 'Tennis hat time. What role you are interested in rocking?',
    Fieldset: 'onboarding',
    Style: 'wizard-skip-start', // answered on an earlier visit: opens at the first unanswered question (source)
    Description: OB_ROLE_DESC,
    Visible: 'false',
    'Visible Expression': IS_NEW,
  },
  REQUIRED_INFO('obRoleNewRequired', 'obRoleStepNew'),
  ...roleGroups('obRoleStepNew', true),
  {
    Name: 'obCourtStep',
    Type: 'fieldset',
    Label: 'How Much Court Time Are You Putting In?',
    Fieldset: 'onboarding',
    Style: 'wizard-skip-start', // answered on an earlier visit: opens at the first unanswered question (source)
    Description: 'Whether you’re living on the court or helping out part-time, every hour counts.',
    'Visible Expression': IS_COACH,
  },
  REQUIRED_INFO('obCourtRequired', 'obCourtStep'),
  {
    Name: 'COURT_TIME',
    Type: 'radio-group',
    Label: 'How Much Court Time Are You Putting In?',
    Mandatory: 'true',
    Fieldset: 'obCourtStep',
    Style: 'wizard-choices',
    ...opts(COURT_TIME),
  },
  {
    Name: 'obCourtStepNew',
    Type: 'fieldset',
    Label: 'How Much Court Time do you want to put in?',
    Fieldset: 'onboarding',
    Style: 'wizard-skip-start', // answered on an earlier visit: opens at the first unanswered question (source)
    Description: 'Whether you’re living on the court or helping out part-time, every hour counts.',
    Visible: 'false',
    'Visible Expression': IS_NEW,
  },
  REQUIRED_INFO('obCourtNewRequired', 'obCourtStepNew'),
  {
    Name: 'COURT_TIME', // same question, alternative wording (only one is enabled)
    Type: 'radio-group',
    Label: 'How Much Court Time do you want to put in?',
    Mandatory: 'true',
    Fieldset: 'obCourtStepNew',
    Style: 'wizard-choices',
    ...opts(COURT_TIME),
  },
  {
    Name: 'obPlayerStep',
    Type: 'fieldset',
    Label: 'Who’s On Your Tennis Dream Team?',
    Fieldset: 'onboarding',
    Style: 'wizard-skip-start', // answered on an earlier visit: opens at the first unanswered question (source)
    Description: 'Who are the players you currently work with - or want to coach someday? (Pick all that apply!)',
  },
  REQUIRED_INFO('obPlayerRequired', 'obPlayerStep'),
  {
    Name: 'PLAYER_TYPE',
    Type: 'checkbox-group',
    Label: 'Who’s On Your Tennis Dream Team?',
    Mandatory: 'true',
    Fieldset: 'obPlayerStep',
    Style: 'wizard-choices wizard-tiles',
    ...opts(PLAYERS),
  },
  // Demographic information — both required (source validateForm: every value set)
  {
    Name: 'demographicsStep',
    Type: 'fieldset',
    Label: 'Demographic information',
    Fieldset: 'onboarding',
    Description: 'As the National Governing Body of tennis, our mission is to promote an inclusive, welcoming, and fun environment for the growth of the sport and all its participants. These fields are for USTA use only to help us understand the makeup of our tennis community. Your responses are confidential and will never be shared or sold to third parties.',
  },
  REQUIRED_INFO('demographicsRequired', 'demographicsStep'),
  {
    Name: 'genderIdentity',
    Type: 'select',
    Label: 'Gender Identity',
    Placeholder: 'Select one', // source onboarding placeholder
    Description: 'Which of the following best describes your Gender Identity?',
    Mandatory: 'true',
    'Required Error Message': 'Please select an option',
    Fieldset: 'demographicsStep',
    'Column Span': '6',
    Style: 'wizard-described',
    ...opts(GENDERS),
  },
  {
    Name: 'ethnicity',
    Type: 'select',
    Label: 'Race & Ethnicity',
    Placeholder: 'Select one',
    Description: 'Which of the following best describes your racial or ethnic heritage?',
    Mandatory: 'true',
    'Required Error Message': 'Please select an option',
    Fieldset: 'demographicsStep',
    'Column Span': '6',
    Style: 'wizard-described',
    ...opts(RACES),
  },
  // Fast-Track — optional member numbers (source: Next = skip label; 206 = number taken)
  {
    Name: 'fastTrackStep',
    Type: 'fieldset',
    Label: 'Fast-Track Your USTA Coaching Education Journey',
    Fieldset: 'onboarding',
    Description: 'USTA Coaching is committed to recognizing the experience and qualifications of coaches who have developed their skills through professional certifications and hands-on coaching. If you hold current or previous certifications from other professional tennis organizations, you may qualify for equivalency recognition* that positions you at the appropriate level in our education pathway. *Note: Equivalency education credit will not be visible until the learning management system goes live in the fall',
  },
  {
    Name: 'fastTrackApply',
    Type: 'plain-text',
    richText: 'true',
    Fieldset: 'fastTrackStep',
    Style: 'wizard-links',
    Value: '<a href="/en/home/learning-pathway/usta-coaching-equivalency-application">Apply</a>',
  },
  {
    Name: 'rspa',
    Type: 'text',
    Label: 'RSPA',
    Description: 'Please enter your RSPA member number.',
    Fieldset: 'fastTrackStep',
    'Column Span': '6',
    Style: 'wizard-described live-rules', // the Baseline note follows the typing (QO-16)
  },
  {
    Name: 'ptr',
    Type: 'text',
    Label: 'PTR Coaches',
    Description: 'Please enter your PTR member number.',
    Fieldset: 'fastTrackStep',
    'Column Span': '6',
    Style: 'wizard-described live-rules', // the Baseline note follows the typing (QO-16)
  },
  {
    Name: 'fastTrackNote', Type: 'plain-text', Value: APPROVAL_NOTE, Fieldset: 'fastTrackStep', Style: 'wizard-note',
  },
  // source baseline-industry-credit-error: not blocking, while a Baseline member has a number
  {
    Name: 'fastTrackBaselineNote',
    Type: 'plain-text',
    Value: 'Baseline members are not eligible for Industry Credit. Upgrade to a Rally or above package in order to receive industry credit.',
    Fieldset: 'fastTrackStep',
    Style: 'wizard-error',
    Visible: 'false',
    // source hasBaselineMembershipOnly: the package code whatever the status; live while typing
    'Visible Expression': 'and(userPackageCode = "BASELINE", or(rspa <> "", ptr <> ""))',
  },
  // School Partner pitch — on the source only for coaches who are not school partners yet;
  // its two buttons leave the wizard (registration / dashboard; account pages not migrated yet)
  {
    Name: 'schoolPartnerStep',
    Type: 'fieldset',
    Label: 'Work with school-age kids? Here’s a way to grow your program',
    Fieldset: 'onboarding',
    // the source ends here for non-partners (no Back / Next) and drops it for partners; it counts
    // in "Question n / N" (source stepsNumber = questions + 3 for non-partners, QO-14)
    Style: 'wizard-result wizard-counted',
    'Visible Expression': 'not(userIsSchoolPartner = true())',
    Description: 'As a School Partner, you can bring tennis into local classrooms — then welcome those same students into your after-school programs, camps, or community events. It’s a simple way to keep kids in the game while growing your business.',
  },
  {
    Name: 'schoolPartnerLinks',
    Type: 'plain-text',
    richText: 'true',
    Fieldset: 'schoolPartnerStep',
    Style: 'wizard-links',
    // (the dashboard is not migrated yet)
    Value: `<a href="/en/home/account/myschools/add/partner-registration">Get Started</a> <a href="${SOURCE}/en/home/account/dashboard.html">Not for me right now</a>`,
  },
  // closing screen (not counted)
  {
    Name: 'resultStep',
    Type: 'fieldset',
    Label: 'Thanks for sharing – you’re off to a great start',
    Fieldset: 'onboarding',
    Style: 'wizard-result',
    // school partners end here; everyone else ends on the school-partner screen (source)
    Visible: 'false',
    'Visible Expression': 'userIsSchoolPartner = true()',
    Description: 'Now update your profile to showcase your expertise to players and parents on our public coach directory on USTA.com.',
  },
  {
    Name: 'resultLinks',
    Type: 'plain-text',
    richText: 'true',
    Fieldset: 'resultStep',
    Style: 'wizard-links',
    Value: '<a href="/en/home/account/edit-profile">Finish profile</a>',
  },
];

// USTA API (stage OpenAPI): each answered question is saved on Next
await writeSheet('quiz-sample', apiMap(quiz, {
  // source fetchQuestions: the saved answers are ticked on opening (QO-11)
  loads: ['GET /v1/profile/coach/quiz/me | display | questions=true'],
  requests: ['statusStep', 'roleStep', 'roleStepNew', 'courtStep', 'courtStepNew', 'playerStep'].map((step) => ({ value: 'PUT /v1/profile/coach/quiz/question/me | body=question', in: step })),
}));
await writeSheet('join-wizard-sample', apiMap(joinWizard, {
  // source WP-4: loaded on opening; a complete personal step and a saved referral are skipped
  // the lightweight profile wins; pii only fills what it left empty; the email field is the
  // contact email, else the account email (source WP-4, WP-8)
  loads: [
    'GET /v1/profile/lightweight | display | fallback=coachContactEmail:email',
    'GET /v1/profile/me/pii | fill-empty',
    'GET /v1/profile/me/shipping-address | into=shippingAddress',
    'GET /v1/profile/me/business-info | into=businessInfo',
    'GET /v1/profile/me/referral | into=referral',
    // the saved school provider types (source WP-15): only those, not the coach type
    'GET /v1/profile/me/coach-provider-types | pick=coachProviderTypes',
  ],
  requests: [
    // source: the shipping-address and referral PUT failures are ignored (WP-13, WP-18)
    { value: 'PUT /v1/profile/me/shipping-address | body=shippingAddress | optional', in: 'personalStep' },
    { value: 'PUT /v1/profile/me/pii | body=-shippingAddress', in: 'personalStep' },
    // source saveProviderType: not for School Coach (the school step saves it with its sub-types)
    { value: 'PUT /v1/profile/me/coach-provider-types', in: 'providerStep', when: 'coachType <> "SCHOOL_COACH"' },
    { value: 'PUT /v1/profile/me/coach-provider-types | with=coachType', in: 'schoolProviderStep' },
    { value: 'PUT /v1/profile/me/business-info | body=businessInfo', in: 'businessStep' },
    { value: 'PUT /v1/profile/me/referral | body=referral | optional', in: 'referralStep' },
  ],
  noSend: ['shippingAddress.country', 'businessInfo.country'],
  constants: [
    { Name: 'shippingAddress.country', Value: 'US', in: 'personalStep' },
    { Name: 'businessInfo.country', Value: 'US', in: 'businessStep' },
  ],
}));
await writeSheet('onboarding-sample', apiMap(onboarding, {
  requests: [
    ...['obStatusStep', 'obRoleStep', 'obRoleStepNew', 'obCourtStep', 'obCourtStepNew', 'obPlayerStep'].map((step) => ({ value: 'PUT /v1/profile/coach/quiz/question/me | body=question', in: step })),
    // source: a failed demographics / certification save is only logged; the step moves on (QO-15)
    { value: 'PUT /v1/profile/me/onboarding/demographics | optional', in: 'demographicsStep' },
    { value: 'PUT /v1/profile/coach/onboarding/me/certification | optional', in: 'fastTrackStep' },
  ],
  // source: the saved answers, demographics and RSPA / PTR numbers are shown on opening (QO-14)
  loads: [
    'GET /v1/profile/me/onboarding | display | questions=quizAnswers | fallback=genderIdentity:demographics.genderIdentity,ethnicity:demographics.ethnicity,rspa:certifications.rspa.number,ptr:certifications.ptr.number',
  ],
  // the source sends { rspa: "", ptr: "" } when left empty
  types: { rspa: 'string', ptr: 'string' },
}));
// eslint-disable-next-line no-console
console.log(`wrote ${quiz.length} + ${joinWizard.length} + ${onboarding.length} rows to ${OUT}`);
