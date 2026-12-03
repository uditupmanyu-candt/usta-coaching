/**
 * USTA coaching API calls made by form components (searches, look-ups) — the source's API client
 * (`coachingApiEndpoint` https://services.ustacoaching.com/v1, `Authorization: Bearer <token>`).
 *
 * Phase 1: USTA sign-in is not on our hosts yet, so there is no token and the USTA APIs answer 401
 * (stage answers 401 + blocks our origins). On preview hosts (local, *.aem.page) the calls are
 * answered from sample data instead (`samples`), so every component can be tried end to end;
 * `?usta-api=live` on a preview host skips the samples. Phase 2 adds the token here, once.
 */
import { previewAllowed } from '../../scripts/user-context.js';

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

export { useSamples };
