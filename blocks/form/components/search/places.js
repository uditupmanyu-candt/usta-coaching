/**
 * Google Places look-up for "Find a School Partner → By location" — the source's own flow
 * (clientlib-vue `v-form-search` is-location-search): Places autocomplete on the typed text
 * (countries us + pr, regions), the first prediction geocoded to latitude / longitude, then the
 * USTA partner search within 50 miles.
 *
 * The Maps JavaScript API is loaded on first use only, with the browser key from the
 * site-messages sheet (row `googleMapsApiKey`, scripts/membership.js) — a browser key is public by
 * design and must be restricted to the site's domains in Google Cloud. The source's key is
 * restricted to USTA's domains, so on our hosts Google refuses it (RefererNotAllowedMapError)
 * until USTA adds them (or gives a key for them). On preview hosts the look-up answers with a
 * sample place instead (samples.js), like the searches.
 */
import { getSiteMessages } from '../../../../scripts/membership.js';
import { useSamples } from '../../usta-api.js';
import { SAMPLE_PLACE } from './samples.js';

let loading;
let refused = false;

function loadMaps(key) {
  if (refused) return Promise.reject(new Error('Google Maps key refused for this site'));
  if (window.google?.maps?.places) return Promise.resolve(window.google.maps);
  if (!loading) {
    loading = new Promise((resolve, reject) => {
      const callback = `uMaps${Date.now()}`;
      window[callback] = () => resolve(window.google.maps);
      // a refused key (wrong domain) calls gm_authFailure instead of failing the script
      const previous = window.gm_authFailure;
      window.gm_authFailure = () => {
        refused = true;
        previous?.();
        reject(new Error('Google Maps key refused for this site'));
      };
      const script = document.createElement('script');
      script.src = `https://maps.googleapis.com/maps/api/js?key=${encodeURIComponent(key)}&libraries=places&loading=async&callback=${callback}`;
      script.async = true;
      script.onerror = () => { script.remove(); reject(new Error('Google Maps did not load')); };
      document.head.append(script);
    });
    // a network failure may be retried on the next search; a refused key stays refused
    loading.catch(() => { if (!refused) loading = null; });
  }
  return loading;
}

/** the first Places prediction for the text (the source's AutocompleteService, else the new API) */
async function firstPrediction(maps, input) {
  const request = { input: input.toLowerCase(), componentRestrictions: { country: ['us', 'pr'] }, types: ['(regions)'] };
  if (maps.places.AutocompleteService) {
    try {
      const service = new maps.places.AutocompleteService();
      const { predictions } = await service.getPlacePredictions(request);
      if (predictions?.length) return predictions[0].description;
    } catch { /* not enabled for this key: the new API below */ }
  }
  if (maps.places.AutocompleteSuggestion) {
    const { suggestions } = await maps.places.AutocompleteSuggestion.fetchAutocompleteSuggestions({
      input: request.input, includedRegionCodes: ['us', 'pr'], includedPrimaryTypes: ['(regions)'],
    });
    return suggestions?.[0]?.placePrediction?.text?.text || '';
  }
  return '';
}

/**
 * Latitude / longitude of the place the visitor typed ('' → null).
 * @param {string} text
 * @returns {Promise<{ description: string, latitude: number, longitude: number }|null>}
 */
export default async function lookUpPlace(text) {
  if (!text.trim()) return null;
  if (useSamples()) return { ...SAMPLE_PLACE, description: text };
  const key = (await getSiteMessages()).googleMapsApiKey;
  if (!key) throw new Error('No Google Maps key configured');
  const maps = await loadMaps(key);
  const description = await firstPrediction(maps, text);
  if (!description) return null;
  const { results } = await new maps.Geocoder().geocode({ address: description });
  const location = results?.[0]?.geometry?.location;
  return location ? { description, latitude: location.lat(), longitude: location.lng() } : null;
}
