/**
 * PREVIEW-ONLY sample answers for the profile GETs behind the account forms' prefill (api-load.js
 * through usta-api.js) — one coach per test user (`?as=…`, scripts/user-context.js). Shapes =
 * the USTA stage OpenAPI (LightweightProfileResponse, AccountResponse, ProfileDto,
 * CoachInfoResponse, SchoolCoachDetailsResponse, ProfilePiiDto, ProfileAddressDto,
 * CoachProviderTypeResponse,
 * ProfileBusinessInfoDto, ReferralSourceDto). Never used on aem.live or production.
 *
 * Who has what (as on the source):
 * - signed out: nothing (no record);
 * - signed in without a membership record (no-membership, approved-no-membership, under-18):
 *   the account basics only — name, email, date of birth — so the Join wizard asks for the rest;
 * - anyone who has had a membership (members, pending expiration, lapsed, suspended, inactive,
 *   canceled, school partner): a complete profile — addresses, phone, business, demographics,
 *   a saved referral source, an Edit Profile bio — so the Join wizard skips the personal and
 *   referral questions (source WP-7 / WP-17) and the account forms open filled in.
 */
import { getUserContext } from '../../scripts/user-context.js';

const ADDRESS = {
  addressLine1: '649 W Livingston St', addressLine2: '', city: 'Orlando', state: 'FL', zip: '32801', country: 'US',
};

const BUSINESS = {
  businessName: 'Sample Coaching LLC',
  addressLine1: '10000 USTA Blvd',
  addressLine2: '',
  city: 'Orlando',
  state: 'FL',
  zip: '32827',
  country: 'US',
  businessPhone: '3258883284',
};

const pick = (codes) => codes.map((code) => ({ code, isSelected: true }));

async function coach() {
  const { values, persona } = await getUserContext();
  if (!values.userIsSignedIn) return null;
  const profile = persona?.profile || {};
  return {
    basics: {
      uaid: 2001234567,
      firstName: 'Sample',
      lastName: 'Coach',
      email: 'sample.coach@example.com',
      dateOfBirth: profile.dateOfBirth || '1990-11-27',
    },
    complete: values.userHasMembership,
    values,
    profile,
  };
}

/**
 * @returns {Promise<any>} the sample answer, or undefined when this module doesn't answer the path
 */
export default async function profileSample(method, path) {
  if (method !== 'GET' || !/^\/v1\/profile\//.test(path)) return undefined;
  const c = await coach();
  if (!c) return null;
  const {
    basics, complete, values, profile,
  } = c;
  const coachType = profile.coachType || (complete ? 'PT_PROF_COACH' : '');
  const route = path.replace(/\?.*$/, '');
  switch (route) {
    case '/v1/profile/lightweight':
      return {
        ...basics,
        safePlayStatus: profile.safePlayStatus || '',
        membership: profile.membership || {},
        coachType,
        mobileNumber: complete ? '3258883284' : '',
      };
    case '/v1/profile/me/pii':
      return {
        firstName: basics.firstName,
        lastName: basics.lastName,
        dateOfBirth: basics.dateOfBirth,
        // source WP-8: the contact email, else the account email
        coachContactEmail: basics.email,
        mobilePhone: complete ? '3258883284' : '',
      };
    case '/v1/profile/me/shipping-address':
      return complete ? { ...ADDRESS } : {};
    case '/v1/profile/me/business-info':
      return complete ? { ...BUSINESS } : {};
    case '/v1/profile/me/referral':
      return complete ? { code: 'USTA_WEBSITE', name: 'USTA Website' } : {};
    case '/v1/profile/me/account':
      return complete ? {
        mobilePhone: '3258883284',
        coachContactEmail: basics.email,
        raceEthnicity: 'ETHNWHIT',
        genderIdentity: 'FEMALE',
        sexualOrientation: 'PREFER_NOT_TO_ANSWER',
        personWithDisabilities: 'NO',
        veteranStatus: 'NO',
        shippingAddress: { ...ADDRESS },
        businessInfo: { ...BUSINESS },
      } : { coachContactEmail: basics.email };
    case '/v1/profile/me/coaching':
      return {
        firstName: basics.firstName,
        lastName: basics.lastName,
        dateOfBirth: basics.dateOfBirth,
        email: basics.email,
        mobilePhone: complete ? '3258883284' : '',
        shippingAddress: complete ? { ...ADDRESS } : {},
        membershipStatus: profile.membership?.status || '',
      };
    case '/v1/profile/me/coach-provider-types':
      // the saved school provider types (source WP-15 / WP-32 preselect)
      return {
        coachType,
        coachProviderTypes: ['PE_TEACHER', 'TEAM_COACH', 'SCHOOL_PARTNER']
          .map((code) => ({ code, isSelected: (profile.providerTypes || []).includes(code) })),
      };
    case '/v1/profile/me/onboarding':
      // OnboardingResponse: no quiz answers saved yet; the demographics of a complete profile
      return {
        quizAnswers: [],
        certifications: {},
        demographics: complete ? { genderIdentity: 'FEMALE', ethnicity: 'ETHNWHIT' } : {},
      };
    case '/v1/profile/coach/quiz/me':
      return []; // no saved quiz answers (the quiz opens with nothing ticked)
    case '/v1/profile/schoolPartner':
      return {
        firstName: basics.firstName, lastName: basics.lastName, email: basics.email, facilities: [],
      };
    case '/v1/profile/me':
      return {
        firstName: basics.firstName,
        lastName: basics.lastName,
        fullName: `${basics.firstName} ${basics.lastName}`,
        coachType,
        safePlayStatus: profile.safePlayStatus || '',
        isSafePlayApproved: values.userIsSafePlayApproved,
        isAgeEligible: !values.userIsUnder18,
        isPublic: false,
        facilities: [],
        rspa: null,
        ptr: null,
        ...(complete ? {
          biography: 'USTA certified coach working with juniors and adults in Central Florida.',
          jobTitle: 'Head Tennis Professional',
          yearStartedPlaying: 2005,
          yearStartedCoaching: 2012,
          tennisExperiences: pick(['HS_TENNIS', 'ADULT_LEAGUES_TOURNAMENTS']),
          playerTypes: pick(['ADULTS', 'YOUTH']),
          spokenLanguages: pick(['SPANISH']),
          adaptiveTennisSpecialities: [],
          coachProviderTypes: [],
        } : {}),
      };
    default:
      return undefined;
  }
}
