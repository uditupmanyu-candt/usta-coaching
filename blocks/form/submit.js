import {
  DEFAULT_ERROR_MESSAGE, DEFAULT_ERROR_SUMMARY, DEFAULT_THANK_YOU_MESSAGE, getSubmitBaseUrl,
} from './constant.js';
import { sanitizeHTML } from './util.js';
import openErrorModal from './error-modal.js';
import { stickySaveDone } from './sticky-save.js';

/**
 * Builds a form-level banner ("form-message"). Success banners are a polite
 * status; errors and the validation summary are alerts. Banners are
 * focusable so keyboard and screen-reader users can be moved onto them.
 * @param {'success'|'error'|'summary'} type
 * @param {string|DocumentFragment} content
 */
function createFormMessage(type, content) {
  const message = document.createElement('div');
  message.className = `form-message ${type === 'summary' ? 'error-summary' : `${type}-message`}`;
  message.tabIndex = -1;
  message.setAttribute('role', type === 'success' ? 'status' : 'alert');
  message.replaceChildren(content);
  return message;
}

// Form-level errors go below the form's title (a leading heading / plain-text
// row), else at the very top of the form.
function insertAtTop(form, message) {
  const title = form.firstElementChild?.matches('.heading-wrapper, .plain-text-wrapper')
    ? form.firstElementChild : null;
  if (title) title.after(message);
  else form.prepend(message);
}

export function clearFormMessages(form) {
  form.querySelectorAll('.form-message').forEach((el) => el.remove());
  form.parentNode?.querySelectorAll(':scope > .form-message').forEach((el) => el.remove());
}

function endSubmitting(form) {
  form.setAttribute('data-submitting', 'false');
  form.removeAttribute('aria-busy');
  const button = form.querySelector('button[type="submit"]');
  if (button) button.disabled = false;
}

/**
 * The thank-you message as a pop-up that only its button closes (source `disable-close`): the
 * submit row's Value `<h2>title</h2><p>…</p><p><a href="next page">Continue</a></p>`.
 * @param {HTMLFormElement} form
 * @param {string} html
 */
async function openSuccessModal(form, html) {
  const holder = document.createElement('div');
  holder.append(sanitizeHTML(html));
  const heading = holder.querySelector('h1, h2, h3, h4');
  const link = [...holder.querySelectorAll('p > a:only-child')].pop();
  link?.parentElement.remove();
  heading?.remove();
  const body = document.createElement('div');
  body.className = 'form-modal-body';
  body.append(...holder.childNodes);
  const { default: openFormModal } = await import('./form-modal.js');
  openFormModal({
    title: heading?.textContent.trim() || '',
    body: [body],
    variant: 'form-modal-dark',
    dismissible: false,
    actions: [link
      ? { label: link.textContent.trim(), href: link.getAttribute('href'), primary: true }
      : { label: 'OK', value: true, primary: true }],
  });
}

export function submitSuccess(e, form) {
  const { payload } = e;
  const redirectUrl = form.dataset.redirectUrl || payload?.body?.redirectUrl;
  const thankYouMsg = form.dataset.thankYouMsg || payload?.body?.thankYouMessage;
  clearFormMessages(form);
  if (redirectUrl?.startsWith('#')) {
    // `#<wizard>`: the next pop-up (schools journey → provider type), source post-submit event
    import('../../scripts/wizard-links.js').then(({ openWizard }) => openWizard(redirectUrl.slice(1)));
  } else if (redirectUrl) {
    // local review: pages served from the dev server's /content/ folder go to their sibling there
    const local = redirectUrl.startsWith('/') && window.location.pathname.startsWith('/content/')
      && !redirectUrl.startsWith('/content/');
    window.location.assign(encodeURI(local ? `/content${redirectUrl}` : redirectUrl));
  } else if (form.querySelector('.submit-wrapper.success-modal')) {
    // submit row Style `success-modal` (source v-modal on success, e.g. PE "School Saved!")
    openSuccessModal(form, thankYouMsg || DEFAULT_THANK_YOU_MESSAGE);
  } else if (stickySaveDone(form)) {
    // account forms (sticky Save): "Updates saved" on the bar, the values stay (source)
  } else {
    const thankYouMessage = createFormMessage(
      'success',
      sanitizeHTML(thankYouMsg || DEFAULT_THANK_YOU_MESSAGE),
    );
    form.parentNode.insertBefore(thankYouMessage, form);
    thankYouMessage.focus({ preventScroll: true });
    thankYouMessage.scrollIntoView?.({ behavior: 'smooth', block: 'center' });
    form.reset();
  }
  endSubmitting(form);
}

/**
 * The text for a server error: the sheet's Error Map (submit row column `Error Map`, lines
 * `<errorCode> = <message>`, source `error-map`) for the response's errorCode, else ''.
 * @param {Error|object} e the failure (its message may be the response body)
 * @param {HTMLFormElement} form
 * @returns {string}
 */
export function mappedError(e, form) {
  const map = Object.fromEntries((form.dataset.errorMap || '').split('\n')
    .map((line) => line.split('=').map((part) => part.trim()))
    .filter(([code, text]) => code && text));
  let code = '';
  try {
    const body = typeof e?.message === 'string' ? JSON.parse(e.message) : e;
    code = String(body?.errorCode ?? body?.errors?.[0]?.errorCode ?? '');
  } catch { /* not JSON */ }
  return map[code] || '';
}

export function submitFailure(e, form) {
  clearFormMessages(form);
  // Gallagher disclaimer forms, the account forms (sticky Save) and the school forms / schools
  // journey (Save when changed) report a failed save in the source's error modal: the mapped
  // error, else "Your changes were not saved. Please try again!" (source form-container)
  if (form.querySelector('.gallagher-submit, .sticky-save, .save-when-changed')) {
    endSubmitting(form);
    openErrorModal(form, mappedError(e, form));
    return;
  }
  const errorMessage = createFormMessage('error', mappedError(e, form) || form.dataset.errorMsg || DEFAULT_ERROR_MESSAGE);
  insertAtTop(form, errorMessage);
  errorMessage.focus({ preventScroll: true });
  errorMessage.scrollIntoView({ behavior: 'smooth', block: 'center' });
  endSubmitting(form);
}

function generateUnique() {
  return new Date().valueOf() + Math.random();
}

function getFieldValue(fe, payload) {
  if (fe.type === 'radio') {
    return fe.form.elements[fe.name].value;
  } if (fe.type === 'checkbox') {
    if (payload[fe.name]) {
      if (fe.checked) {
        return `${payload[fe.name]},${fe.value}`;
      }
      return payload[fe.name];
    } if (fe.checked) {
      return fe.value;
    }
  } else if (fe.type !== 'file') {
    return fe.value;
  }
  return null;
}

function constructPayload(form) {
  const payload = { __id__: generateUnique() };
  [...form.elements].forEach((fe) => {
    // user-context rows (userState…) only drive rules — never submitted (form.js applyUserContext)
    // … nor the USTA API rows (`api.request`, `api.load`: api-request.js, api-load.js)
    if (fe.name && !fe.matches('button') && !fe.disabled && fe.tagName !== 'FIELDSET'
      && !fe.dataset.userContext && !['api.request', 'api.load'].includes(fe.name)) {
      const value = getFieldValue(fe, payload);
      if (fe.closest('.repeat-wrapper')) {
        payload[fe.name] = payload[fe.name] ? `${payload[fe.name]},${fe.value}` : value;
      } else {
        payload[fe.name] = value;
      }
    }
  });
  return { payload };
}

function getFiles(form) {
  return [...form.querySelectorAll('input[type="file"][name]:not(:disabled)')]
    .flatMap((input) => [...(input.files || [])].map((file) => [input.name, file]));
}

/**
 * Request contract (see blocks/form/README.md → "Submission contract"):
 * - no files: JSON `{ data: { field: value, … } }`
 * - with files: multipart/form-data — part `data` holds the same JSON, and
 *   each file is a part named after its field (e.g. `intlProof`).
 */
async function prepareRequest(form) {
  const { payload } = constructPayload(form);
  const headers = {
    // eslint-disable-next-line comma-dangle
    'x-adobe-form-hostname': window?.location?.hostname
  };
  const files = getFiles(form);
  const body = { data: payload };
  let url;
  let baseUrl = getSubmitBaseUrl();
  if (!baseUrl) {
    // eslint-disable-next-line prefer-template
    baseUrl = 'https://forms.adobe.com/adobe/forms/af/submit/';
    url = baseUrl + btoa(`${form.dataset.action}.json`);
  } else {
    url = form.dataset.action;
  }
  return {
    headers, body, files, url,
  };
}

function encodeBody(body, files, headers) {
  if (!files.length) {
    headers['Content-Type'] = 'application/json';
    return JSON.stringify(body);
  }
  // the browser sets the multipart Content-Type (with its boundary)
  const formData = new FormData();
  formData.append('data', JSON.stringify(body));
  files.forEach(([name, file]) => formData.append(name, file, file.name));
  return formData;
}

/**
 * USTA-backed forms (sheet rows `api.request`: account, profile, school forms, provider types):
 * Save sends the form's USTA requests (api-request.js, in sheet order) through usta-api.js —
 * never the Adobe Forms submission service, so what a coach types is not posted anywhere else.
 * - preview hosts: answered by the preview sample (success), so every success path can be tried
 *   (Updates saved, School Saved!, the provider-type pop-up, redirects);
 * - live hosts while signed out: no call; the error pop-up says "Please sign in to continue.";
 * - an error answer: the sheet's Error Map text in the source's error pop-up / banner.
 * The registry POST of "Add a new school" is left out: its own button sends it (search.js).
 * Wizard steps' own requests (per-step saves) are not sent here.
 * @returns {Promise<boolean>} true when the form is USTA-backed (handled here)
 */
async function submitToUsta(form) {
  if (!form.querySelector('input[type="hidden"][name="api.request"]')) return false;
  const [{ buildApiRequests }, usta] = await Promise.all([
    import('./api-request.js'), import('./usta-api.js'),
  ]);
  const requests = buildApiRequests(form).filter((r) => !r.path.includes('/schools/registry'));
  // rows that should have made a request (shown, not a wizard step's, not the registry POST)
  const expected = [...form.querySelectorAll('input[type="hidden"][name="api.request"]')]
    .filter((row) => !row.closest('[data-visible="false"], .wizard-step')
      && !row.value.includes('/schools/registry'));
  try {
    if (!usta.canCallUsta()) throw usta.signedOutError();
    // an edit page opened without its `#?id=`: nothing can be saved, so it must not say "saved"
    // (FG-12)
    if (expected.length && !requests.length) throw new Error('{"message":"The record to save is missing"}');
    // eslint-disable-next-line no-restricted-syntax
    for (const { method, path, body } of requests) {
      // eslint-disable-next-line no-await-in-loop
      await usta.default(method, path, body, () => ({}));
    }
    submitSuccess({}, form);
  } catch (e) {
    if (e?.signedOut) {
      clearFormMessages(form);
      endSubmitting(form);
      openErrorModal(form, await usta.signInMessage());
    } else {
      submitFailure(e, form);
    }
  }
  return true;
}

async function submitDocBasedForm(form, captcha) {
  if (await submitToUsta(form)) return;
  try {
    const {
      headers, body, files, url,
    } = await prepareRequest(form, captcha);
    let token = null;
    if (captcha) {
      token = await captcha.getToken();
      body.data['g-recaptcha-response'] = token;
    }
    const response = await fetch(url, {
      method: 'POST',
      headers,
      body: encodeBody(body, files, headers),
    });
    if (response.ok) {
      submitSuccess(response, form);
    } else {
      const error = await response.text();
      throw new Error(error);
    }
  } catch (error) {
    submitFailure(error, form);
  }
}

export async function handleSubmit(e, form, captcha) {
  e.preventDefault();

  const valid = form.checkValidity();
  if (valid) {
    if (form.getAttribute('data-submitting') !== 'true') {
      e.submitter?.setAttribute('disabled', '');
      form.setAttribute('data-submitting', 'true');
      form.setAttribute('aria-busy', 'true');
      clearFormMessages(form);

      if (form.dataset.source === 'sheet') {
        await submitDocBasedForm(form, captcha);
      }
    }
  } else {
    // "invalid" events have already rendered each field's inline error;
    // announce one summary instead of every message, then move to the first.
    clearFormMessages(form);
    insertAtTop(form, createFormMessage('summary', form.dataset.errorSummary || DEFAULT_ERROR_SUMMARY));
    const firstInvalidEl = form.querySelector(':invalid:not(fieldset)');
    if (firstInvalidEl) {
      firstInvalidEl.focus({ preventScroll: true });
      firstInvalidEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  }
}
