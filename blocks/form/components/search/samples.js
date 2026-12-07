/**
 * PREVIEW-ONLY sample answers for the searches and the edit pages' records (usta-api.js answers
 * from here on local and *.aem.page hosts until USTA sign-in works on our site). Shapes = the
 * USTA stage OpenAPI: SchoolRegistrySearchPagedResponse, PartnerSearchResultResponse, the
 * facilities array, SchoolTeamProgramResponse, SchoolProgramResponse.
 * Never used on *.aem.live or production.
 */
const SCHOOLS = [
  ['Lincoln High School', '1000 Lincoln Ave', 'Tallahassee', 'FL', '32301'],
  ['Lincoln Middle School', '450 Park St', 'Gainesville', 'FL', '32601'],
  ['Lincoln Elementary School', '12 School Rd', 'Orlando', 'FL', '32801'],
  ['Lake Nona High School', '12500 Narcoossee Rd', 'Orlando', 'FL', '32832'],
  ['Lakewood Ranch High School', '5500 Lakewood Ranch Blvd', 'Bradenton', 'FL', '34211'],
  ['Lincoln Park Academy', '1806 Avenue I', 'Fort Pierce', 'FL', '34950'],
  ['Washington High School', '200 Main St', 'Austin', 'TX', '78701'],
  ['Lincoln High School', '2200 Lincoln Blvd', 'Dallas', 'TX', '75215'],
  ['Westlake High School', '4100 Westbank Dr', 'Austin', 'TX', '78746'],
  ['Lincoln High School', '1100 S Lincoln St', 'Denver', 'CO', '80210'],
  ['Lakeside High School', '3801 Briarcliff Rd', 'Atlanta', 'GA', '30345'],
  ['Lincoln County High School', '1 Panther Dr', 'Lincolnton', 'GA', '30817'],
].map(([name, address1, city, state, zipcode], i) => ({
  id: 9100 + i,
  name,
  address: {
    address1, city, state, zipcode, countryIso: 'US',
  },
  isValidated: true,
}));

const PARTNERS = [
  ['Alex Morgan', 'Orlando Tennis Center', '649 W Livingston St', 'Orlando', 'FL', '32801', 2.1],
  ['Jordan Lee', 'Lake Nona Tennis Club', '10000 Lake Nona Blvd', 'Orlando', 'FL', '32827', 11.4],
  ['Casey Rivera', 'Tallahassee Tennis Academy', '1200 Tennis Way', 'Tallahassee', 'FL', '32301', 38.9],
  ['Morgan Smith', 'Austin Racquet Club', '3000 Barton Springs Rd', 'Austin', 'TX', '78704', 4.7],
  ['Riley Johnson', 'Denver Tennis Park', '3300 E Bayaud Ave', 'Denver', 'CO', '80209', 6.2],
].map(([name, facilityName, address1, city, state, zipCode, distance], i) => ({
  schoolPartnerId: 7700 + i,
  name,
  distance,
  facility: {
    facilityName,
    address: {
      address1, city, state, zipCode,
    },
  },
}));

const FACILITIES = [
  ['USTA National Campus', '10000 USTA Blvd', 'Orlando', 'FL', '32827'],
  ['Orlando Tennis Center', '649 W Livingston St', 'Orlando', 'FL', '32801'],
  ['Tallahassee Tennis Academy', '1200 Tennis Way', 'Tallahassee', 'FL', '32301'],
  ['Austin Racquet Club', '3000 Barton Springs Rd', 'Austin', 'TX', '78704'],
  ['Denver Tennis Park', '3300 E Bayaud Ave', 'Denver', 'CO', '80209'],
  ['Atlanta Tennis Center', '5000 Peachtree Rd', 'Atlanta', 'GA', '30341'],
].map(([name, address1, city, state, zipCode], i) => ({
  id: 5500 + i,
  name,
  address: {
    address1, city, state, zipCode,
  },
}));

// the records behind the edit pages (`#?id=`): one School Team, one PE Class
const PROGRAMS = {
  team: {
    3101: {
      id: 3101,
      startDate: '2026-08-01',
      endDate: '2027-07-31',
      schoolRegistry: { id: 9100, name: 'Lincoln High School' },
      address: {
        id: 4401, address1: '1000 Lincoln Ave', city: 'Tallahassee', state: 'FL', zipcode: '32301', countryIso: 'US',
      },
      role: 'HIGH_SCHOOL_COACH',
      gender: 'FEMALE',
      level: 'VARSITY',
      season: 'SPRING',
      participantCount: 12,
      isNoCut: true,
      isRenewed: false,
    },
  },
  pe: {
    5201: {
      id: 5201,
      schoolRegistry: { id: 9102, name: 'Lincoln Elementary School' },
      address: {
        id: 4402, address1: '12 School Rd', city: 'Orlando', state: 'FL', zipcode: '32801', countryIso: 'US',
      },
      schoolAdminEmail: 'principal@example.org',
      schoolPeRole: 'ELEMENTARY_SCHOOL_TEACHER',
      participantCount: 60,
      seasons: [{ code: 'FALL', isSelected: true }, { code: 'SPRING', isSelected: true }],
      partner: { id: 7700 }, // source: the record's partner (prepopulation `{partner.id}`)
      tcAccepted: true,
      isRenewed: false,
    },
  },
};

const matches = (text, ...values) => {
  const t = String(text || '').trim().toLowerCase();
  return !t || values.some((v) => String(v || '').toLowerCase().includes(t));
};

function page(list, pagination = {}) {
  const size = pagination.pageSize || 10;
  const current = pagination.currentPage || 1;
  return {
    items: list.slice((current - 1) * size, current * size),
    pagination: {
      currentPage: current,
      pageSize: size,
      totalResults: list.length,
      totalPages: Math.max(1, Math.ceil(list.length / size)),
    },
  };
}

/** sample answer for a search request (usta-api.js `sample`) */
export default function sampleAnswer(method, path, body = {}) {
  if (path.includes('/schools/search/byText')) {
    const { items, pagination } = page(
      SCHOOLS.filter((s) => (!body.state || s.address.state === body.state)
        && matches(body.text, s.name, s.address.city)),
      body.pagination,
    );
    return { data: items, pagination };
  }
  if (path.includes('/school/partner/search/byName')) {
    const found = PARTNERS.filter((p) => matches(body.name, p.name, p.facility.facilityName));
    const { items, pagination } = page(found, body.pagination);
    return { results: items, pagination };
  }
  if (path.includes('/school/partner/search/byLocation')) {
    const nearest = [...PARTNERS].sort((a, b) => a.distance - b.distance);
    const { items, pagination } = page(nearest, body.pagination);
    return { results: items, pagination };
  }
  if (path.includes('/coach/facilities')) {
    const term = decodeURIComponent(path.split('search=')[1] || '');
    return FACILITIES.filter((f) => matches(term, f.name, f.address.city, f.address.zipCode));
  }
  const record = path.match(/\/school\/me\/(team\/program|programs\/schools\/pe)\/(\d+)$/);
  if (record && method === 'GET') {
    const found = PROGRAMS[record[1].startsWith('team') ? 'team' : 'pe'][record[2]];
    if (!found) throw Object.assign(new Error('{"errors":[{"errorCode":40400}]}'), { status: 404 });
    return structuredClone(found);
  }
  if (/\/profile\/me\/school-partner\/\d+$/.test(path)) {
    const id = Number(path.split('/').pop());
    return PARTNERS.find((p) => p.schoolPartnerId === id) || null;
  }
  if (/\/schools\/\d+$/.test(path)) {
    const id = Number(path.split('/').pop());
    return SCHOOLS.find((s) => s.id === id) || null;
  }
  if (path.includes('/schools/registry') && method === 'POST') {
    // a new school: kept for this page, so the auto-pick (GET /schools/{id}) finds it
    const school = { id: 9900 + SCHOOLS.length, name: body.name, address: { ...body.address, countryIso: 'US' } };
    SCHOOLS.push(school);
    return { id: school.id };
  }
  return null;
}

/** preview stand-in for the Google Places look-up of a typed place (Orlando, FL) */
export const SAMPLE_PLACE = { description: 'Orlando, FL, USA', latitude: 28.5384, longitude: -81.3789 };
