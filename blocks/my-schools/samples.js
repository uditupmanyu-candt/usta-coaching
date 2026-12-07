/**
 * PREVIEW-ONLY sample answers for the My Schools lists (usta-api.js answers from here on local
 * and *.aem.page hosts until USTA sign-in works on our site), one set per test user (`?as=…`,
 * scripts/user-context.js). Never used on *.aem.live or production.
 *
 * Shapes = what the source's v-my-schools reads (clientlib-vue, read 2026-12-04) — the stage
 * OpenAPI lists fewer fields for some of them (USTA question): PE classes / School Teams
 * (`data[]`: id, startDate, endDate, schoolRegistry { name, section }, role, seasons /
 * gender, level, season, participantCount, isNoCut), invitations received (school, teacher,
 * programStartDate / programEndDate, status) and sent (schoolName, schoolPartner, status), the
 * reference lists (code → name, saved from the public USTA reference APIs) and
 * CoachProviderTypeResponse.
 *
 * Who has what:
 * - school-coach: two PE classes and two School Teams (one active, one expired each) — ids 5201
 *   and 3101 are the edit pages' sample records — and three sent invitations;
 * - school-partner: three received invitations (pending, accepted, cancelled);
 * - every other member: empty lists ("We couldn't find any …");
 * - signed out: refused, as on aem.live (the list shows the "please sign in" text).
 * Removing a class / team or answering an invitation changes this page's copy only.
 */
import { getUserContext } from '../../scripts/user-context.js';
import { signedOutError } from '../form/usta-api.js';

const REFERENCES = {
  '/v1/school/pe/role': [['ELEMENTARY_SCHOOL_TEACHER', 'Elementary School Teacher'], ['MIDDLE_SCHOOL_TEACHER', 'Middle School Teacher'], ['HIGH_SCHOOL_TEACHER', 'High School Teacher']],
  '/v1/school/pe/season': [['FALL', 'Fall'], ['WINTER', 'Winter'], ['SPRING', 'Spring'], ['SUMMER', 'Summer']],
  '/v1/school/team/gender': [['MALE', 'Male'], ['FEMALE', 'Female']],
  '/v1/school/team/level': [['MIDDLE', 'Middle'], ['FRESHMAN', 'Freshman'], ['JUNIOR_VARSITY', 'Junior Varsity'], ['VARSITY', 'Varsity'], ['COLLEGE', 'College']],
  '/v1/school/team/role': [['MIDDLE_SCHOOL_COACH', 'Middle School Coach'], ['HIGH_SCHOOL_COACH', 'High School Coach'], ['COLLEGE_COACH', 'College Coach'], ['VOLUNTEER_COACH', 'Volunteer Coach']],
  '/v1/school/team/season': [['FALL', 'Fall'], ['WINTER', 'Winter'], ['SPRING', 'Spring'], ['SUMMER', 'Summer']],
};

const PE_CLASSES = [
  {
    id: 5201,
    startDate: '2026-08-01',
    endDate: '2029-07-31',
    schoolRegistry: { id: 9102, name: 'Lincoln Elementary School', section: 'USTA Florida' },
    role: 'ELEMENTARY_SCHOOL_TEACHER',
    seasons: [{ code: 'FALL', isSelected: true }, { code: 'SPRING', isSelected: true }],
    participantCount: 60,
  },
  {
    id: 5202,
    startDate: '2022-08-01',
    endDate: '2025-07-31',
    schoolRegistry: { id: 9101, name: 'Lincoln Middle School', section: 'USTA Florida' },
    role: 'MIDDLE_SCHOOL_TEACHER',
    seasons: [{ code: 'WINTER', isSelected: true }],
    participantCount: 45,
  },
];

const TEAMS = [
  {
    id: 3101,
    startDate: '2026-08-01',
    endDate: '2027-07-31',
    schoolRegistry: { name: 'Lincoln High School', section: 'USTA Florida' },
    role: 'HIGH_SCHOOL_COACH',
    gender: 'FEMALE',
    level: 'VARSITY',
    season: 'SPRING',
    participantCount: 12,
    isNoCut: true,
  },
  {
    id: 3102,
    startDate: '2024-08-01',
    endDate: '2025-07-31',
    schoolRegistry: { name: 'Lake Nona High School', section: 'USTA Florida' },
    role: 'HIGH_SCHOOL_COACH',
    gender: 'MALE',
    level: 'JUNIOR_VARSITY',
    season: 'FALL',
    participantCount: 10,
    isNoCut: false,
  },
];

const RECEIVED = [
  {
    id: 8801,
    status: 'PENDING',
    programStartDate: '2026-08-01',
    programEndDate: '2028-07-31',
    school: {
      name: 'Lincoln Elementary School',
      address: {
        address1: '12 School Rd', city: 'Orlando', state: 'FL', zipcode: '32801',
      },
    },
    teacher: {
      firstName: 'Pat', lastName: 'Taylor', email: 'pat.taylor@example.org', phoneNumber: '4075550134',
    },
  },
  {
    id: 8802,
    status: 'ACCEPTED',
    programStartDate: '2025-08-01',
    programEndDate: '2027-07-31',
    school: {
      name: 'Lincoln Middle School',
      address: {
        address1: '450 Park St', city: 'Gainesville', state: 'FL', zipcode: '32601',
      },
    },
    teacher: {
      firstName: 'Sam', lastName: 'Rivera', email: 'sam.rivera@example.org', phoneNumber: '3525550178',
    },
  },
  {
    id: 8803,
    status: 'CANCELED',
    programStartDate: '2024-08-01',
    programEndDate: '2026-07-31',
    school: {
      name: 'Lake Nona High School',
      address: {
        address1: '12500 Narcoossee Rd', city: 'Orlando', state: 'FL', zipcode: '32832',
      },
    },
    teacher: {
      firstName: 'Jamie', lastName: 'Chen', email: 'jamie.chen@example.org', phoneNumber: '4075550199',
    },
  },
];

const SENT = [
  {
    id: 8901,
    status: 'PENDING',
    programStartDate: '2026-08-01',
    programEndDate: '2029-07-31',
    schoolName: 'Lincoln Elementary School',
    schoolPartner: {
      firstName: 'Jordan', lastName: 'Lee', email: 'jordan.lee@example.org', phoneNumber: '4075550111', safePlayStatus: 'APPROVED', safePlayExpirationDate: '2027-03-15',
    },
  },
  {
    id: 8902,
    status: 'ACCEPTED',
    programStartDate: '2026-08-01',
    programEndDate: '2029-07-31',
    schoolName: 'Lincoln Elementary School',
    schoolPartner: {
      firstName: 'Alex', lastName: 'Morgan', email: 'alex.morgan@example.org', phoneNumber: '4075550122', safePlayStatus: 'APPROVED', safePlayExpirationDate: '2027-06-30',
    },
  },
  {
    id: 8903,
    status: 'DECLINED',
    programStartDate: '2022-08-01',
    programEndDate: '2025-07-31',
    schoolName: 'Lincoln Middle School',
    schoolPartner: {
      firstName: 'Casey', lastName: 'Rivera', email: 'casey.rivera@example.org', phoneNumber: '8505550133', safePlayStatus: 'EXPIRED', safePlayExpirationDate: '2025-01-31',
    },
  },
];

// this page's copy of the lists (a removal / an answer stays until the page reloads)
let store;

async function lists() {
  if (!store) {
    const { values, persona } = await getUserContext();
    if (!values.userIsSignedIn) throw signedOutError();
    const info = persona?.profile?.schoolInfo || {};
    const types = persona?.profile?.providerTypes || [];
    store = {
      pe: types.includes('PE_TEACHER') ? structuredClone(PE_CLASSES) : [],
      teams: types.includes('TEAM_COACH') ? structuredClone(TEAMS) : [],
      received: info.hasReceivedInvitations ? structuredClone(RECEIVED) : [],
      sent: info.hasSentInvitations ? structuredClone(SENT) : [],
      types,
      coachType: persona?.profile?.coachType || '',
    };
  }
  return store;
}

const LIST_KEYS = {
  '/v1/school/me/programs/schools/pe': 'pe',
  '/v1/school/me/team/program': 'teams',
  '/v1/profile/me/school-partner/invitation': 'received',
  '/v1/profile/me/pe-teacher/invitation': 'sent',
};

const ACTIONS = {
  ACCEPT: 'ACCEPTED', DECLINE: 'DECLINED', REMOVE: 'CANCELED', CANCEL: 'CANCELED',
};

/** sample answer for a My Schools request (usta-api.js `sample`) */
export default async function mySchoolsSample(method, path, body = {}) {
  const route = path.replace(/\?.*$/, '');
  if (REFERENCES[route]) return { data: REFERENCES[route].map(([code, name]) => ({ code, name })) };
  const data = await lists();
  if (route === '/v1/profile/me/coach-provider-types') {
    return {
      coachType: data.coachType,
      coachProviderTypes: ['PE_TEACHER', 'TEAM_COACH', 'SCHOOL_PARTNER']
        .map((code) => ({ code, isSelected: data.types.includes(code) })),
    };
  }
  if (method === 'GET' && LIST_KEYS[route]) {
    const items = structuredClone(data[LIST_KEYS[route]]);
    return {
      data: items,
      pagination: {
        currentPage: 1, pageSize: 100, totalPages: 1, totalResults: items.length,
      },
    };
  }
  const removed = route.match(/^\/v1\/school\/me\/(programs\/schools\/pe|team\/program)\/(\d+)$/);
  if (removed && method === 'DELETE') {
    const key = removed[1].startsWith('team') ? 'teams' : 'pe';
    data[key] = data[key].filter((item) => item.id !== Number(removed[2]));
    return null;
  }
  const action = route.match(/^\/v1\/profile\/me\/(school-partner|pe-teacher)\/invitation\/(\d+)\/action$/);
  if (action && method === 'POST' && ACTIONS[body.actionType]) {
    const key = action[1] === 'school-partner' ? 'received' : 'sent';
    const item = data[key].find((invite) => invite.id === Number(action[2]));
    if (item) item.status = ACTIONS[body.actionType];
    return null;
  }
  return null;
}
