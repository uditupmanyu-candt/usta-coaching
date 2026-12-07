/**
 * USTA coaching API calls made by form components (searches, look-ups) — the source's API client
 * (`coachingApiEndpoint` https://services.ustacoaching.com/v1, `Authorization: Bearer <token>`).
 *
 * Phase 1: USTA sign-in is not on our hosts yet, so there is no token and the USTA APIs answer 401
 * (stage answers 401 + blocks our origins). So:
 * - preview hosts (local, *.aem.page): answered from sample data (`samples`), so every component
 *   can be tried end to end; `?usta-api=live` on a preview host sends the real call instead;
 * - everywhere else (aem.live, production) while signed out: **no call is made**; the promise
 *   rejects with `{ status: 401, signedOut: true }` and the component shows the site-messages
 *   `signInRequired` text (`signInMessage()`), instead of a 401 / CORS error pop-up.
 * Phase 2 adds the token here, once.
 */
import { previewAllowed } from '../../scripts/user-context.js';
import isSignedIn from '../../scripts/usta-account.js';
import { getSiteMessages, siteLabel } from '../../scripts/membership.js';

const BASE = 'https://services.ustacoaching.com';

const useSamples = () => previewAllowed()
  && new URLSearchParams(window.location.search).get('usta-api') !== 'live';

/**
 * @param {string} method GET | POST | PUT | DELETE
 * @param {string} path e.g. `/v1/schools/search/byText`
 * @param {object} [body]
 * @param {(method: string, path: string, body: object) => any} [sample] preview answer
 * @returns {Promise<any>} the response JSON
 */
export default async function ustaRequest(method, path, body, sample) {
  // eslint-disable-next-line no-use-before-define
  if (!canCallUsta()) throw signedOutError();
  if (sample && useSamples()) {
    await new Promise((resolve) => { setTimeout(resolve, 250); }); // feels like a network call
    return sample(method, path, body);
  }
  // Phase 2: add `Authorization: Bearer <access token>` (scripts/usta-account.js) here
  const resp = await fetch(`${BASE}${path}`, {
    method,
    headers: body ? { 'Content-Type': 'application/json' } : {},
    body: body ? JSON.stringify(body) : undefined,
  });
  // the body (e.g. `{ errors: [{ errorCode: 50002 }] }`) is the error message, for the Error Map
  if (!resp.ok) throw Object.assign(new Error(await resp.text()), { status: resp.status });
  // 204, or a 200 with an empty body (a PUT / DELETE may answer so): no JSON
  const text = await resp.text();
  return text ? JSON.parse(text) : null;
}

/** a USTA call can be made: preview samples, or a signed-in visitor (Phase 2: the token) */
function canCallUsta() {
  return useSamples() || isSignedIn();
}

function signedOutError() {
  return Object.assign(new Error('Sign-in required'), { status: 401, signedOut: true });
}

/** the "please sign in" text for a refused call (site-messages `signInRequired`) */
async function signInMessage() {
  return siteLabel(await getSiteMessages(), 'signInRequired');
}

export {
  useSamples, canCallUsta, signedOutError, signInMessage,
};
