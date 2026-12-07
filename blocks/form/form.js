import { createOptimizedPicture, loadCSS } from '../../scripts/aem.js';
import transferRepeatableDOM, { insertAddButton, insertRemoveButton } from './components/repeat/repeat.js';
import {
  emailPattern, getSubmitBaseUrl, SUBMISSION_SERVICE, SUPPORTED_SUBMISSION_ACTION_TYPES,
} from './constant.js';
import GoogleReCaptcha from './integrations/recaptcha.js';
import componentDecorator from './mappings.js';
import { handleSubmit } from './submit.js';
import isSignedIn, { signInUrl } from '../../scripts/usta-account.js';
import openErrorModal from './error-modal.js';
import DocBasedFormToAF from './transform.js';
import {
  checkValidation,
  updateOrCreateInvalidMsg,
  createButton,
  createDropdownUsingEnum,
  createFieldWrapper,
  createHelpText,
  createLabel,
  createRadioOrCheckboxUsingEnum,
  extractIdFromUrl,
  getHTMLRenderType,
  getSitePageName,
  setConstraints,
  setPlaceholder,
  stripTags,
  createRadioOrCheckbox,
  createInput,
} from './util.js';

export const DELAY_MS = 0;
let afModule;

const withFieldWrapper = (element) => (fd) => {
  const wrapper = createFieldWrapper(fd);
  wrapper.append(element(fd));
  return wrapper;
};

const createTextArea = withFieldWrapper((fd) => {
  const input = document.createElement('textarea');
  setPlaceholder(input, fd);
  return input;
});

const createSelect = withFieldWrapper((fd) => {
  const select = document.createElement('select');
  createDropdownUsingEnum(fd, select);
  return select;
});

// Type "heading" rows: the Label is the heading text (no <label>), and the
// optional "Heading Level" column picks h2–h6 so the form nests under the page h1.
function createHeading(fd) {
  const wrapper = createFieldWrapper(fd, 'div', () => null);
  const level = Math.min(Math.max(parseInt(fd.headingLevel, 10) || 2, 2), 6);
  const heading = document.createElement(`h${level}`);
  heading.textContent = fd.value || fd.label?.value || '';
  heading.id = fd.id;
  wrapper.append(heading);

  return wrapper;
}

function createLegend(fd) {
  return createLabel(fd, 'legend');
}

function createRepeatablePanel(wrapper, fd) {
  setConstraints(wrapper, fd);
  wrapper.dataset.repeatable = true;
  wrapper.dataset.index = fd.index || 0;
  if (fd.properties) {
    Object.keys(fd.properties).forEach((key) => {
      if (!key.startsWith('fd:')) {
        wrapper.dataset[key] = fd.properties[key];
      }
    });
  }
  if ((!fd.index || fd?.index === 0) && fd.properties?.variant !== 'noButtons') {
    insertAddButton(wrapper, wrapper);
    insertRemoveButton(wrapper, wrapper);
  }
}

function createFieldSet(fd) {
  const wrapper = createFieldWrapper(fd, 'fieldset', createLegend);
  wrapper.id = fd.id;
  wrapper.name = fd.name;
  if (fd.fieldType === 'panel') {
    wrapper.classList.add('panel-wrapper');
  }
  if (fd.repeatable === true) {
    createRepeatablePanel(wrapper, fd);
  }
  return wrapper;
}

function setConstraintsMessage(field, messages = {}) {
  Object.keys(messages).forEach((key) => {
    field.dataset[`${key}ErrorMessage`] = messages[key];
  });
}

function createRadioOrCheckboxGroup(fd) {
  const wrapper = createFieldSet({ ...fd });
  createRadioOrCheckboxUsingEnum(fd, wrapper);
  wrapper.dataset.required = fd.required;
  if (fd.tooltip) {
    wrapper.title = stripTags(fd.tooltip, '');
  }
  setConstraintsMessage(wrapper, fd.constraintMessages);
  return wrapper;
}

// rich text with block-level markup (<p>, <ul>…) renders in a <div>: a <p> can't contain them
const BLOCK_LEVEL_TAGS = /<(p|ul|ol|h[1-6]|hr)\b/i;

function createPlainText(fd) {
  const hasBlockMarkup = fd.richText && BLOCK_LEVEL_TAGS.test(fd.value);
  const paragraph = document.createElement(hasBlockMarkup ? 'div' : 'p');
  if (fd.richText) {
    paragraph.innerHTML = stripTags(fd.value);
  } else {
    paragraph.textContent = fd.value;
  }
  const wrapper = createFieldWrapper(fd);
  wrapper.id = fd.id;
  wrapper.replaceChildren(paragraph);
  return wrapper;
}

function createImage(fd) {
  const field = createFieldWrapper(fd);
  field.id = fd?.id;
  const imagePath = fd.value || fd.properties['fd:repoPath'] || '';
  const altText = fd.altText || fd.name;
  // the site's breakpoints (aem.js defaults to 600px)
  field.append(createOptimizedPicture(imagePath, altText, false, [{ media: '(width >= 768px)', width: '2000' }, { width: '750' }]));
  return field;
}

const fieldRenderers = {
  'drop-down': createSelect,
  'plain-text': createPlainText,
  checkbox: createRadioOrCheckbox,
  button: createButton,
  multiline: createTextArea,
  panel: createFieldSet,
  radio: createRadioOrCheckbox,
  'radio-group': createRadioOrCheckboxGroup,
  'checkbox-group': createRadioOrCheckboxGroup,
  image: createImage,
  heading: createHeading,
};

function colSpanDecorator(field, element) {
  const colSpan = field['Column Span'] || field.properties?.colspan;
  if (colSpan && element) {
    element.classList.add(`col-${colSpan}`);
  }
}

const handleFocus = (input, field) => {
  const editValue = input.getAttribute('edit-value');
  input.type = field.type;
  input.value = editValue;
};

const handleFocusOut = (input) => {
  const displayValue = input.getAttribute('display-value');
  input.type = 'text';
  input.value = displayValue;
};

/**
 * Adds a live "used / max" character counter to a text input that declares a
 * maxLength (e.g. the subscribe form's 5-digit Zip Code → "0 / 5", matching the
 * source). Runs synchronously per field from inputDecorator (no MutationObserver
 * needed). Idempotent and aria-hidden — the input's own maxlength already conveys
 * the limit to assistive tech. Positioning is styled per form (see the
 * `.form-char-counter` rules in the form's scoped CSS).
 * @param {HTMLElement} input The rendered input element
 * @param {HTMLElement} element The field wrapper
 */
function decorateCharCounter(input, element) {
  const max = input.maxLength;
  if (!max || max < 0 || input.dataset.counterAttached) return;
  input.dataset.counterAttached = 'true';
  const counter = document.createElement('span');
  counter.className = 'form-char-counter';
  counter.setAttribute('aria-hidden', 'true');
  const update = () => { counter.textContent = `${input.value.length} / ${max}`; };
  update();
  // after the whole input event: the phone / ZIP masks rewrite the value in their own listener
  input.addEventListener('input', () => setTimeout(update));
  element.append(counter);
}

/**
 * US phone numbers read like the source while typing: digits only, grouped 325-888-3284
 * (source `getValidUsMobilePhone`: at most 10 digits, dashes added as the groups fill). The USTA
 * request still gets the digits only (api-request.js).
 * @param {HTMLInputElement} input
 */
function decoratePhone(input) {
  if (input.type !== 'tel' || input.dataset.phoneFormat) return;
  input.dataset.phoneFormat = 'us';
  const format = (value) => value.replace(/\D/g, '').slice(0, 10)
    .replace(/(\d{3})(\d{0,3})(\d{0,4})/, (all, a, b, c) => [a, b, c].filter(Boolean).join('-'));
  input.addEventListener('input', (e) => {
    // keep deleting a dash possible: only regroup when digits were typed or pasted
    if (e.inputType?.startsWith('delete')) return;
    const formatted = format(input.value);
    if (formatted !== input.value) input.value = formatted;
  });
  if (input.value) input.value = format(input.value);
}

/**
 * ZIP Codes read like the source while typing (`getValidZipCode`): digits only, a dash after the
 * 5th digit, at most 10 characters (12345-6789). Applies to text fields named …zip / …zipcode.
 * @param {HTMLInputElement} input
 */
function decorateZip(input) {
  if (input.type !== 'text' || !/(^|\.)zip(code)?$/i.test(input.name) || input.dataset.zipFormat) return;
  input.dataset.zipFormat = 'us';
  const format = (value) => {
    const digits = value.replace(/\D+/g, '');
    return (digits.length > 5 ? `${digits.slice(0, 5)}-${digits.slice(5, 9)}` : digits).slice(0, 10);
  };
  input.addEventListener('input', (e) => {
    if (e.inputType?.startsWith('delete')) return;
    const formatted = format(input.value);
    if (formatted !== input.value) input.value = formatted;
  });
}

/**
 * Source input clean-up on blur (v-form-text `is-trim-input` / `input-transform`), by row Style:
 * `input-trim` → single spaces, no leading / trailing space; `input-capitalize` → each name part
 * (split on space, - ' .) starts upper case ("mary-jo o'neil" → "Mary-Jo O'Neil").
 * @param {HTMLInputElement} input
 * @param {HTMLElement} element the field wrapper
 */
function decorateTransforms(input, element) {
  if (!['text', 'textarea'].includes(input.type)) return;
  input.addEventListener('blur', () => {
    // read the Style on blur: the row's classes are added after the input is decorated
    const trim = element.classList.contains('input-trim');
    const capitalize = element.classList.contains('input-capitalize');
    if (!(trim || capitalize)) return;
    let { value } = input;
    if (capitalize) value = value.split(/([-' .])/).map((part) => part.charAt(0).toUpperCase() + part.slice(1)).join('');
    if (trim) value = value.replace(/\s+/g, ' ').trim();
    if (value !== input.value) {
      input.value = value;
      input.dispatchEvent(new Event('input', { bubbles: true }));
      input.dispatchEvent(new Event('change', { bubbles: true }));
    }
  });
}

/**
 * A required answer of spaces only is empty (source `required`): flag it with the field's own
 * Required Error Message.
 * @param {HTMLInputElement} input
 * @param {HTMLElement} element the field wrapper
 */
function decorateRequiredTrim(input, element) {
  if (!input.required || !['text', 'email', 'tel', 'textarea'].includes(input.type)) return;
  const update = () => {
    const blank = input.value !== '' && input.value.trim() === '';
    input.setCustomValidity(blank ? (element.dataset.requiredErrorMessage || 'Please fill in this field.') : '');
  };
  input.addEventListener('input', update);
  update();
}

/**
 * Sheet column `Min Age` on a date field (source v-form-date `min-age`, e.g. 13 on the schools
 * journey): the latest allowed birth date follows today; the row's `Max Error Message` is shown.
 * @param {HTMLInputElement} input
 * @param {object} field
 */
function decorateMinAge(input, field) {
  const years = Number.parseInt(field['Min Age'], 10);
  if (input.type !== 'date' || !years) return;
  const now = new Date();
  const latest = new Date(now.getFullYear() - years, now.getMonth(), now.getDate());
  const pad = (n) => String(n).padStart(2, '0');
  input.max = `${latest.getFullYear()}-${pad(latest.getMonth() + 1)}-${pad(latest.getDate())}`;
}

/**
 * Style `lock-if-filled` (source `lock-input-if-not-empty`): a field that has a value when the
 * form is ready becomes read-only. Run again after a prefill (Phase 2).
 * @param {HTMLFormElement} form
 */
export function lockFilledFields(form) {
  form.querySelectorAll('.lock-if-filled :is(input:not([type="hidden"]), textarea)').forEach((input) => {
    if (input.value) input.readOnly = true;
  });
}

function inputDecorator(field, element) {
  const input = element?.querySelector('input,textarea,select');
  if (input) {
    input.id = field.id;
    input.name = field.name;
    if (field.tooltip) {
      input.title = stripTags(field.tooltip, '');
    }
    input.readOnly = field.readOnly;
    input.autocomplete = field.autoComplete ?? 'off';
    if (field.inputMode) {
      input.inputMode = field.inputMode;
    }
    input.disabled = field.enabled === false;
    if (field.fieldType === 'drop-down' && field.readOnly) {
      input.disabled = true;
    }
    const fieldType = getHTMLRenderType(field);
    if (['number', 'date', 'text', 'email'].includes(fieldType) && (field.displayFormat || field.displayValueExpression)) {
      field.type = fieldType;
      input.setAttribute('edit-value', field.value ?? '');
      input.setAttribute('display-value', field.displayValue ?? '');
      input.type = 'text';
      input.value = field.displayValue ?? '';
      // Handle mobile touch events to enable native date picker
      let isMobileTouch = false;
      input.addEventListener('touchstart', () => {
        isMobileTouch = true;
        input.type = field.type;
        // Set the edit value immediately to prevent empty field
        const editValue = input.getAttribute('edit-value');
        if (editValue) {
          input.value = editValue;
        }
      });

      input.addEventListener('focus', () => {
        // Only change type on desktop or if not already changed by touchstart
        if (!isMobileTouch && input.type !== field.type) {
          input.type = field.type;
        }
        handleFocus(input, field);
        // Reset mobile touch flag
        isMobileTouch = false;
      });
      input.addEventListener('blur', () => handleFocusOut(input));
    } else if (input.type !== 'file') {
      input.value = field.value ?? '';
      if (input.type === 'radio' || input.type === 'checkbox') {
        input.value = field?.enum?.[0] ?? 'on';
        input.checked = field.value === input.value;
      }
    } else {
      input.multiple = field.type === 'file[]';
    }
    if (field.required) {
      input.setAttribute('required', 'required');
    }
    if (field.description) {
      input.setAttribute('aria-describedby', `${field.id}-description`);
    }
    if (field.minItems) {
      input.dataset.minItems = field.minItems;
    }
    if (field.maxItems) {
      input.dataset.maxItems = field.maxItems;
    }
    if (field.maxFileSize) {
      input.dataset.maxFileSize = field.maxFileSize;
    }
    if (field.default !== undefined) {
      input.setAttribute('value', field.default);
    }
    // the sheet's own Pattern wins (e.g. the source's stricter wizard email regex, WP-9)
    if (input.type === 'email' && !field.pattern) {
      input.pattern = emailPattern;
    }
    setConstraintsMessage(element, field.constraintMessages);
    element.dataset.required = field.required;
    decorateCharCounter(input, element);
    decoratePhone(input);
    decorateZip(input);
    decorateTransforms(input, element);
    decorateRequiredTrim(input, element);
    decorateMinAge(input, field);
    // sheet column `Search` (+ `No Results Message`, `Change Label`, `Item Lines`): a search
    // field (components/search/search.js, wired in setupForm)
    // sheet column `Labels` (`key = text` per line): a component's wording (photo, pro numbers)
    if (field.Labels) element.dataset.labels = field.Labels;
    if (field.Search) {
      element.dataset.search = String(field.Search).trim();
      ['No Results Message:noResults', 'Change Label:changeLabel', 'Item Lines:itemLines'].forEach((pair) => {
        const [column, key] = pair.split(':');
        if (field[column]) element.dataset[key] = field[column];
      });
    }
  }
}

function decoratePanelContainer(panelDefinition, panelContainer) {
  if (!panelContainer) return;

  const isPanelWrapper = (container) => container.classList?.contains('panel-wrapper');

  const shouldAddLabel = (container, panel) => panel.label && !container.querySelector(`legend[for=${container.dataset.id}]`);

  if (isPanelWrapper(panelContainer)) {
    if (shouldAddLabel(panelContainer, panelDefinition)) {
      const legend = createLegend(panelDefinition);
      if (legend) {
        panelContainer.insertAdjacentElement('afterbegin', legend);
      }
    }
  }
}

function renderField(fd) {
  const fieldType = fd?.fieldType?.replace('-input', '') ?? 'text';
  const renderer = fieldRenderers[fieldType];
  let field;
  if (typeof renderer === 'function') {
    field = renderer(fd);
  } else {
    field = createFieldWrapper(fd);
    field.append(createInput(fd));
  }
  if (fd.description) {
    field.append(createHelpText(fd));
    field.dataset.description = fd.description; // In case overriden by error message
  }
  if (fd.fieldType !== 'radio-group' && fd.fieldType !== 'checkbox-group' && fd.fieldType !== 'captcha') {
    inputDecorator(fd, field);
  }
  return field;
}

export async function generateFormRendition(panel, container, formId, getItems = (p) => p?.items) {
  const items = getItems(panel) || [];
  const promises = items.map(async (field) => {
    field.value = field.value ?? '';
    const { fieldType } = field;
    if (fieldType === 'captcha') {
      const element = createFieldWrapper(field);
      element.textContent = 'CAPTCHA';
      return element;
    }
    const element = renderField(field);
    if (field.appliedCssClassNames) {
      element.className += ` ${field.appliedCssClassNames}`;
    }
    // USTA API mapping columns (api-request.js): `API Name` (path or "-"), `API Type`
    if (field['API Name']) element.dataset.apiName = field['API Name'];
    if (field['API Type']) element.dataset.apiType = field['API Type'];
    colSpanDecorator(field, element);
    if (field?.fieldType === 'panel') {
      await generateFormRendition(field, element, formId, getItems);
      return element;
    }
    await componentDecorator(element, field, container, formId);
    return element;
  });

  const children = await Promise.all(promises);
  container.append(...children.filter((_) => _ != null));
  decoratePanelContainer(panel, container);
  await componentDecorator(container, panel, null, formId);
}

function enableValidation(form) {
  form.querySelectorAll('input,textarea,select').forEach((input) => {
    input.addEventListener('invalid', (event) => {
      checkValidation(event.target);
    });
  });

  const revalidate = (field) => {
    checkValidation(field);
    // all fields fixed → the "please correct the highlighted fields" summary is stale
    if (!form.querySelector('.field-invalid')) {
      form.querySelector(':scope > .error-summary')?.remove();
    }
  };

  // Opt-in (form.dataset.validateOn = "blur", set for the application variant):
  // validate as soon as a field is left, even untouched — the source's
  // behaviour ("Required field" appears when you tab past an empty field).
  form.addEventListener('focusout', (event) => {
    const { target } = event;
    if (form.dataset.validateOn === 'blur' && target.matches?.('input:not([type="file"]), select, textarea')) {
      revalidate(target);
    }
  });

  form.addEventListener('change', (event) => revalidate(event.target));
  // Formstack-style forms (those with an authored error-summary row) also check a
  // field as soon as the user leaves it — `change` never fires when an empty
  // field is left empty, so "Required field" would otherwise wait for submit.
  if (form.querySelector('.form-error-summary')) {
    form.addEventListener('focusout', (event) => {
      if (event.target.matches('input, textarea, select')) checkValidation(event.target);
    });
  }
}

function isDocumentBasedForm(formDef) {
  return formDef?.[':type'] === 'sheet' && formDef?.data;
}

async function createFormForAuthoring(formDef) {
  const form = document.createElement('form');
  await generateFormRendition(formDef, form, formDef.id, (container) => {
    if (container[':itemsOrder'] && container[':items']) {
      return container[':itemsOrder'].map((itemKey) => container[':items'][itemKey]);
    }
    return [];
  });
  return form;
}

function findCaptchaField(panel) {
  const items = panel?.items
    || panel?.[':itemsOrder']?.map((key) => panel[':items'][key])
    || [];
  return items.reduce((found, item) => found
    || (item?.fieldType === 'captcha' ? item : findCaptchaField(item)), undefined);
}

export async function createForm(formDef, data, source = 'aem') {
  const { action: formPath } = formDef;
  const form = document.createElement('form');
  form.dataset.action = formPath;
  form.dataset.source = source;
  form.noValidate = true;
  if (formDef.appliedCssClassNames) {
    form.className = formDef.appliedCssClassNames;
  }
  const formId = extractIdFromUrl(formPath); // formDef.id returns $form after getState()
  await generateFormRendition(formDef, form, formId);

  // Name the form after its first heading (e.g. the application title).
  // (not a wizard's step heading: that names its own screen, e.g. a quiz result)
  const title = [...form.querySelectorAll('h2, h3, h4, h5, h6')]
    .find((heading) => !heading.closest('.wizard'));
  if (title?.id) {
    form.setAttribute('aria-labelledby', title.id);
  }

  // The captcha row of THIS form — the module-level captchaField is shared by
  // every form on the page (two application forms + the footer subscribe form
  // load concurrently), so it must not leak from one form into another.
  const captchaField = findCaptchaField(formDef);
  let captcha;
  if (captchaField) {
    let config = captchaField?.properties?.['fd:captcha']?.config;
    if (!config) {
      config = {
        siteKey: captchaField?.value,
        uri: captchaField?.uri,
        version: captchaField?.version,
      };
    }
    const pageName = getSitePageName(captchaField?.properties?.['fd:path']);
    captcha = new GoogleReCaptcha(config, captchaField.id, captchaField.name, pageName);
    captcha.loadCaptcha(form);
  }

  // Only enable DOM validation for doc-based forms; edge forms use the model.
  if (source === 'sheet') {
    enableValidation(form);
  }
  transferRepeatableDOM(form, formDef, form, formId);

  if (afModule && typeof Worker === 'undefined') {
    window.setTimeout(async () => {
      afModule.loadRuleEngine(formDef, form, captcha, generateFormRendition, data);
    }, DELAY_MS);
  }

  form.addEventListener('reset', async () => {
    const currentSource = form.dataset.source || 'aem';
    const response = await createForm(formDef, undefined, currentSource);
    if (response?.form) {
      // keep setupForm()'s settings (thank-you / error / redirect / id) on the new form
      ['redirectUrl', 'thankYouMsg', 'errorMsg', 'id', 'rules', 'validateOn']
        .filter((key) => key in form.dataset)
        .forEach((key) => { response.form.dataset[key] = form.dataset[key]; });
      document.querySelector(`[data-action="${form?.dataset?.action}"]`)?.replaceWith(response?.form);
    }
  });

  form.addEventListener('submit', (e) => {
    handleSubmit(e, form, captcha);
  });

  return {
    form,
    captcha,
    generateFormRendition,
    data,
  };
}

function cleanUp(content) {
  const formDef = content.replaceAll('^(([^<>()\\\\[\\\\]\\\\\\\\.,;:\\\\s@\\"]+(\\\\.[^<>()\\\\[\\\\]\\\\\\\\.,;:\\\\s@\\"]+)*)|(\\".+\\"))@((\\\\[[0-9]{1,3}\\\\.[0-9]{1,3}\\\\.[0-9]{1,3}\\\\.[0-9]{1,3}])|(([a-zA-Z\\\\-0-9]+\\\\.)\\+[a-zA-Z]{2,}))$', '');
  return formDef?.replace(/\x83\n|\n|\s\s+/g, '');
}
/*
  Newer Clean up - Replace backslashes that are not followed by valid json escape characters
  function cleanUp(content) {
    return content.replace(/\\/g, (match, offset, string) => {
      const prevChar = string[offset - 1];
      const nextChar = string[offset + 1];
      const validEscapeChars = ['b', 'f', 'n', 'r', 't', '"', '\\'];
      if (validEscapeChars.includes(nextChar) || prevChar === '\\') {
        return match;
      }
      return '';
    });
  }
*/

function decode(rawContent) {
  const content = rawContent.trim();
  if (content.startsWith('"') && content.endsWith('"')) {
    // In the new 'jsonString' context, Server side code comes as a string with escaped characters,
    // hence the double parse
    return JSON.parse(JSON.parse(content));
  }
  return JSON.parse(cleanUp(content));
}

function extractFormDefinition(block) {
  let formDef;
  const container = block.querySelector('pre');
  const codeEl = container?.querySelector('code');
  const content = codeEl?.textContent;
  if (content) {
    formDef = decode(content);
  }
  return { container, formDef };
}

export async function fetchForm(pathname) {
  // get the main form
  let data;
  let path = pathname;
  if (path.startsWith(window.location.origin) && !path.includes('.json')) {
    if (path.endsWith('.html')) {
      path = path.substring(0, path.lastIndexOf('.html'));
    }
    path += '/jcr:content/root/section/form.html';
  }
  let resp = await fetch(path);

  if (resp?.headers?.get('Content-Type')?.includes('application/json')) {
    data = await resp.json();
  } else if (resp?.headers?.get('Content-Type')?.includes('text/html')) {
    resp = await fetch(path);
    data = await resp.text().then((html) => {
      try {
        const doc = new DOMParser().parseFromString(html, 'text/html');
        if (doc) {
          return extractFormDefinition(doc.body).formDef;
        }
        return doc;
      } catch (e) {
        // eslint-disable-next-line no-console
        console.error('Unable to fetch form definition for path', pathname, path);
        return null;
      }
    });
  }
  return data;
}

function addRequestContextToForm(formDef) {
  if (formDef && typeof formDef === 'object') {
    formDef.properties = formDef.properties || {};

    // Add URL parameters
    try {
      const urlParams = new URLSearchParams(window?.location?.search || '');
      if (!formDef.properties.queryParams) {
        formDef.properties.queryParams = {};
      }
      urlParams?.forEach((value, key) => {
        formDef.properties.queryParams[key?.toLowerCase()] = value;
      });
    } catch (e) {
      // eslint-disable-next-line no-console
      console.warn('Error reading URL parameters:', e);
    }

    // Add cookies
    try {
      const cookies = document?.cookie.split(';');
      formDef.properties.cookies = {};
      cookies?.forEach((cookie) => {
        if (cookie.trim()) {
          const [key, value] = cookie.trim().split('=');
          formDef.properties.cookies[key.trim()] = value || '';
        }
      });
    } catch (e) {
      // eslint-disable-next-line no-console
      console.warn('Error reading cookies:', e);
    }
  }
}

function loadFormCustomStyles(formDef) {
  const { style } = formDef?.properties || {};
  if (style) {
    try {
      const base = (window.hlx?.codeBasePath || '').replace(/\/$/, '');
      const stylePath = style.startsWith('/') ? style : `/${style}`;
      loadCSS(`${base}${stylePath}`);
    } catch (error) {
      // eslint-disable-next-line no-console
      console.error('Failed to load form CSS:', error);
    }
  }
}

/**
 * Forms that differ by user SEGMENT (membership status, package, Safe Play, age, school partner):
 * the sheet has hidden rows named after the user-context values (`userState`, `userPackage`,
 * `userIsMember`, `userIsPaid`, `userSafePlay`, `userIsUnder18`, `userIsSchoolPartner`,
 * `userIsSignedIn`); this fills them from scripts/user-context.js and runs the rules that use them
 * (Visible Expressions such as `not(userIsMember = true())`). The rows are never submitted.
 * Forms without such rows are untouched (the context module isn't even loaded).
 * @param {HTMLFormElement} form
 * @param {object|null} ruleEngine the doc rule engine (null when the sheet has no rules)
 */
async function applyUserContext(form, ruleEngine) {
  const rows = [...form.querySelectorAll('input[type="hidden"][name^="user"]')];
  if (!rows.length) return;
  const { getUserContext } = await import('../../scripts/user-context.js');
  const { values, persona } = await getUserContext();
  const used = {};
  rows.forEach((input) => {
    if (!(input.name in values)) return;
    input.value = String(values[input.name]);
    input.dataset.userContext = 'true';
    used[input.name] = values[input.name];
  });
  ruleEngine?.setValues(used);
  if (persona) {
    // preview / QA only (local + *.aem.page): say which segment this form is rendered for
    const note = document.createElement('p');
    note.className = 'form-preview-as';
    note.textContent = `Previewing as: ${persona.label}`;
    form.prepend(note);
  }
}

function shouldRouteToSubmissionService(actionType) {
  return SUPPORTED_SUBMISSION_ACTION_TYPES.includes(actionType);
}

async function setupForm(formDef, { pathname, block, editMode = false } = {}) {
  const submitProps = formDef?.properties?.['fd:submit'];
  const actionType = submitProps?.actionName || formDef?.properties?.actionType;
  if (shouldRouteToSubmissionService(actionType)) {
    // Check if we're in an iframe and use parent window path if available
    const iframePath = window.frameElement ? window.parent.location.pathname
      : window.location.pathname;
    formDef.action = SUBMISSION_SERVICE + btoa(pathname || iframePath);
  } else {
    formDef.action = getSubmitBaseUrl() + (formDef.action || '');
  }

  let def = formDef;
  let form;
  let afbForm;

  if (isDocumentBasedForm(formDef)) {
    def = new DocBasedFormToAF().transform(formDef, { block });
    // leave out what this visitor's segment may not use (never rendered) — user-rules.js
    def = await (await import('./user-rules.js')).default(def);
    loadFormCustomStyles(def);
    form = (await createForm(def, null, 'sheet'))?.form;
    const docRuleEngine = await import('./rules-doc/index.js');
    const ruleEngine = await docRuleEngine.default(def, form);
    await applyUserContext(form, ruleEngine);
    lockFilledFields(form);
    // Settings: Month / Day / Year boxes, (i) help bubbles, usta.com link rows (account-ui.js)
    // Edit Profile: directory switch locked until eligible, eligibility chips, RSPA / PTR status
    if (form.querySelector('.account-date-split, .field-tooltip, .account-link-row, .account-directory-toggle, .pro-number')) {
      (await import('./account-ui.js')).default(form);
    }
    // editable dates as Month / Day / Year dropdowns (Style `date-selects`, source v-form-date)
    if (form.querySelector('.field-wrapper.date-selects')) {
      loadCSS(`${window.hlx?.codeBasePath || ''}/blocks/form/components/date-selects/date-selects.css`);
      (await import('./components/date-selects/date-selects.js')).default(form);
    }
    // Edit Profile photo (Style `account-photo-upload`): saved on its own, apart from Save
    if (form.querySelector('.account-photo-upload')) {
      loadCSS(`${window.hlx?.codeBasePath || ''}/blocks/form/components/photo-upload/photo-upload.css`);
      (await import('./components/photo-upload/photo-upload.js')).default(form);
    }
    // school / School Partner / facility searches (sheet column `Search`)
    if (form.querySelector('.field-wrapper[data-search]')) {
      loadCSS(`${window.hlx?.codeBasePath || ''}/blocks/form/components/search/search.css`);
      (await import('./components/search/search.js')).default(form);
    }
    // edit pages: the record named by `#?id=` (sheet row `api.load`), before Save takes its
    // "unchanged" snapshot — api-load.js
    if (form.querySelector('input[name="api.load"]')) {
      if (await (await import('./api-load.js')).default(form)) lockFilledFields(form);
      // a wizard on the page saved profile data (e.g. the Join wizard's personal step): reload
      // this form's record so it shows the saved values (source: the wizard refreshes the account
      // forms after a save, WP-13)
      document.addEventListener('wizard:saved', async (e) => {
        // the account forms only (sticky Save: Settings, Edit Profile), as on the source
        if (!form.stickySave || e.target === form || form.contains(e.target)) return;
        if (await (await import('./api-load.js')).default(form)) form.stickySave?.clean();
      });
    }
    // package cards by visitor: Current / Upgrade / Expired / Recommended (Join wizard)
    if (form.querySelector('.wizard-tier')) {
      await (await import('./components/wizard/tiers.js')).default(form);
    }
    // address verification rows (Style `address-check`): checked on Submit / wizard Next
    if (form.querySelector('.address-check, .wizard-address-check')) {
      (await import('./components/wizard/address-check.js')).attachAddressChecks(form);
    }
    // the source's sticky Save on account forms (submit row Style `sticky-save`)
    if (form.querySelector('.sticky-save, .save-when-changed')) {
      form.dataset.thankYouMsg = def.thankYouMsg || '';
      (await import('./sticky-save.js')).default(form);
    }
    // Safe Play pop-ups (Styles `safe-play-required` / `safe-play-approved`)
    if (form.querySelector('.safe-play-required, .safe-play-approved')) {
      (await import('./safe-play.js')).default(form);
    }
    form.dataset.source = 'sheet';
    form.dataset.rules = false;
  } else {
    loadFormCustomStyles(formDef);
    afModule = await import('./rules/index.js');
    addRequestContextToForm(formDef);
    if (afModule && afModule.initAdaptiveForm && !editMode) {
      ({ form, afbForm } = await afModule.initAdaptiveForm(formDef, createForm));
    } else {
      form = await createFormForAuthoring(formDef);
    }
    form.dataset.source = 'aem';
    form.dataset.rules = true;
    if (def.properties && def.properties['fd:path']) {
      form.dataset.formpath = def.properties['fd:path'];
    }
  }

  form.dataset.redirectUrl = def.redirectUrl || '';
  form.dataset.thankYouMsg = def.thankYouMsg || '';
  form.dataset.errorMsg = def.errorMsg || '';
  form.dataset.errorMap = def.errorMap || '';
  form.dataset.action = def.action || pathname?.split('.json')[0];
  form.dataset.id = def.id;
  return { form, afbForm };
}

export async function renderForm(formDef, element) {
  const { form, afbForm } = await setupForm(formDef);
  element.appendChild(form);
  return { form, afbForm };
}

// Form variants with their own stylesheet (blocks/form/{variant}.css). Loaded
// only when a block uses the variant, so pages that just carry the footer
// subscribe form don't download them.
const VARIANT_STYLES = ['application', 'account'];

function loadVariantStyles(block) {
  const base = (window.hlx?.codeBasePath || '').replace(/\/$/, '');
  return Promise.all(VARIANT_STYLES
    .filter((variant) => block.classList.contains(variant))
    .map((variant) => loadCSS(`${base}/blocks/form/${variant}.css`)));
}

/**
 * Opt-in checkboxes (sheet Style `gallagher-optin`) gate the submit button, as on
 * the source: Submit is disabled while any of them is unchecked, and — also as on
 * the source — unticking shows no inline "required" error (the disabled Submit is
 * the only cue). Registered after enableValidation(), so it runs after revalidate.
 * @param {HTMLFormElement} form
 */
function gateSubmitOnOptIn(form) {
  const optIns = [...form.querySelectorAll('.gallagher-optin input[type="checkbox"]')];
  const button = form.querySelector('button[type="submit"]');
  if (!optIns.length || !button) return;
  const update = () => {
    if (form.dataset.submitting === 'true') return;
    button.disabled = optIns.some((input) => !input.checked);
  };
  form.addEventListener('change', ({ target }) => {
    if (!optIns.includes(target)) return;
    updateOrCreateInvalidMsg(target, '');
    update();
  });
  // reset fires before the fields return to their defaults
  form.addEventListener('reset', () => setTimeout(update));
  update();
}

const SIGN_IN_PENDING_KEY = 'form-sign-in-pending';

/**
 * Gallagher disclaimer forms (sheet Style `gallagher-submit` on the submit row), as on the
 * source: Submit needs a signed-in USTA visitor (the agreement is saved to their account, then
 * checkout). Signed out, Submit sends the visitor to the USTA sign-in; coming BACK to the page
 * without signing in opens the generic "Oops! Something went wrong" modal. The pending sign-in
 * is remembered per page in sessionStorage; the check runs on load and on a back-forward-cache
 * restore. Signed in, the regular submit runs (the agreement API + checkout come with Phase 2).
 * The submit listener runs in the capture phase, before the regular submit handler.
 * @param {HTMLFormElement} form
 * @returns {Function} the on-load check — call it once the form is on the page
 */
function signInFirstOnGallagherSubmit(form) {
  if (!form.querySelector('.gallagher-submit')) return () => {};
  const page = window.location.pathname;
  const pending = () => {
    try { return sessionStorage.getItem(SIGN_IN_PENDING_KEY) === page; } catch { return false; }
  };
  const showIfReturned = () => {
    if (!pending()) return;
    try { sessionStorage.removeItem(SIGN_IN_PENDING_KEY); } catch { /* ignore */ }
    if (!isSignedIn()) openErrorModal(form);
  };
  form.addEventListener('submit', (e) => {
    if (isSignedIn() || !form.checkValidity()) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    try { sessionStorage.setItem(SIGN_IN_PENDING_KEY, page); } catch { /* ignore */ }
    window.location.assign(signInUrl());
  }, true);
  window.addEventListener('pageshow', (e) => { if (e.persisted) showIfReturned(); });
  return showIfReturned;
}

export default async function decorate(block) {
  const variantStyles = loadVariantStyles(block);
  let container = block.querySelector('a[href]');
  let formDef;
  let pathname;
  if (container) {
    // Authoring can rewrite a `/forms/x.json` link href to `/forms/x-json` (404)
    // while the link text keeps the real path — prefer the text when it is a .json path.
    const text = container.textContent.trim();
    const href = text.startsWith('/') && text.endsWith('.json')
      ? new URL(text, window.location.origin).href
      : container.href;
    ({ pathname } = new URL(href));
    formDef = await fetchForm(href);
  } else {
    ({ container, formDef } = extractFormDefinition(block));
  }
  let form;
  let afbForm;
  if (formDef) {
    ({ form, afbForm } = await setupForm(formDef, {
      pathname,
      block,
      editMode: block.classList.contains('edit-mode'),
    }));
    // Formstack-style forms validate each field on blur (see enableValidation)
    if (block.classList.contains('application')) form.dataset.validateOn = 'blur';
    if (block.classList.contains('application') || form.querySelector('.form-error-summary')) {
      // Source look (agreed with the client): the Formstack embeds (applications,
      // flag profile) autofocus their first field, which then blurs, so the page
      // loads with that field already flagged ("Required field" on Name / Profile
      // URL). Reproduced by validating the first required field once — without
      // moving focus.
      const first = form.querySelector('[required]:not([type="file"], [type="checkbox"], [type="radio"])');
      if (first) checkValidation(first);
    }
    gateSubmitOnOptIn(form);
    const showIfReturnedFromSignIn = signInFirstOnGallagherSubmit(form);
    await variantStyles;
    container.replaceWith(form);
    showIfReturnedFromSignIn();
  }
  return { form, afbForm };
}
