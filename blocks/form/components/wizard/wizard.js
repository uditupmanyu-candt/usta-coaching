/**
 * Form wizard (sheet `Custom Type: wizard` on a fieldset row) — the source's multi-step
 * modals (Join wizard, quiz, onboarding): "QUESTION 1 / 3", one step at a time, Back / Next,
 * step dots, per-step validation and the source caption on every step with required fields.
 *
 * Contract (same shape as upstream aem-boilerplate-forms `wizard` and our `accordion`):
 * - each CHILD fieldset of the wizard (rows whose Fieldset = the wizard's Name) is one step;
 *   its Label is the step title, its Description the line under the title;
 * - a submit row inside the wizard (after the steps) replaces Next on the last step;
 * - wizard-row columns: `Step Label` (counter word), `Back Label`, `Next Label`,
 *   `Step Error Message` (caption under the answers on every step that has required fields,
 *   as on the source);
 * - steps hidden by a Visible / Visible Expression rule are skipped and disabled (their
 *   fields are neither validated nor submitted); the counter and dots count visible steps;
 * - a step with Style `wizard-result` (e.g. "Thanks for sharing") is a closing screen: not
 *   counted, no counter / dots / Back / Next; a `#wizard-start` link on it goes back to the
 *   first question (Start Over); with a hidden `quizResult` row the result is fetched first
 *   (quiz-result.js) so rules on it pick the screen;
 * - wizard Style `wizard-hide-next`: Next stays hidden until the step is answered (quiz,
 *   onboarding); twin questions (same API Name / Name in two steps) share their answers;
 * - a step with a plain-text row Style `wizard-address-check` (or `address-check`) verifies its
 *   address on Next (the source's address verification pop-up — see address-check.js);
 * - step Style `wizard-skip-complete`: passed over going forward when it is already complete on
 *   opening (its fields prefilled from the profile — source WP-7 personal information, WP-17 a
 *   saved referral); it still counts in "Question n / N" and Back can return to it (source);
 * - a step with its own `api.request` rows saves them on Next (source per-step saves, through
 *   usta-api.js: samples on preview hosts). A failed save shows the sheet's Error Map text, else
 *   USTA's message, else the source's "not saved" line, in the step and stays on it (source
 *   WP-18); a quiz question (`body=question`) moves on anyway (source QO-9), and so does a
 *   failed request marked `| optional` (source: shipping address, referral, onboarding answers).
 *   The wizard row's `Error Map` column (`50002 = Account already exists. Please sign in.`)
 *   maps USTA's errorCode to the step error text.
 */
import { checkValidation, updateOrCreateInvalidMsg } from '../../util.js';
import { checkAddresses } from './address-check.js';
import resolveQuizResult from './quiz-result.js';

// source wording, used only when the sheet leaves a label column empty
const DEFAULT_LABELS = { step: 'Question', back: 'Back', next: 'Next' };

const CONTROLS = 'input, select, textarea';

const isVisible = (step) => step.dataset.visible !== 'false';

const isResult = (step) => step?.classList.contains('wizard-result');

function getSteps(panel) {
  return [...panel.querySelectorAll(':scope > fieldset')];
}

// the steps shown to this visitor (a step hidden by its rule is left out)
function visibleSteps(panel) {
  return getSteps(panel).filter(isVisible);
}

// Style `wizard-skip-complete` on a step (source WP-7 personal step, WP-17 referral): a step that
// is already complete when the wizard opens (prefilled from the profile) is passed over going
// forward, but it still counts ("Question 2 / 3") and Back can return to it (source skipStep /
// shouldSkipRefferalStep keep it in the step list)
const isSkipped = (step) => step?.dataset.skipped === 'true';

/** the step after `from` going forward (skipped steps passed over); `from` null = the start.
 * Style `wizard-skip-start` (onboarding questions answered on an earlier visit): only passed over
 * when opening — later the visitor goes through them in order (source start index) */
function nextStep(panel, from) {
  const visible = visibleSteps(panel);
  return visible.slice(from ? visible.indexOf(from) + 1 : 0).find((step) => !isSkipped(step)
    || (from && step.classList.contains('wizard-skip-start')));
}

/**
 * Required checkbox groups have no native "required" (the engine flags them only after a
 * change), so the step is checked group by group.
 * @param {HTMLFieldSetElement} step
 * @returns {boolean}
 */
/** Style `wizard-group`: one question split into titled groups — answered when any group is */
function groupedAnswered(step) {
  const groups = [...step.querySelectorAll('.wizard-group')].filter(isVisible);
  return !groups.length || groups.some((group) => group.querySelector('input:checked'));
}

function isStepComplete(step) {
  const groupsComplete = [...step.querySelectorAll('.checkbox-group-wrapper[data-required="true"]')]
    .filter((group) => isVisible(group))
    .every((group) => group.querySelector('input[type="checkbox"]:checked'))
    && groupedAnswered(step);
  const controlsValid = [...step.querySelectorAll(CONTROLS)]
    .filter((control) => !control.closest('[data-visible="false"]'))
    // validity.valid, not checkValidity(): the latter fires `invalid` events, and the form engine
    // shows an error for each — on every keystroke and on arrival at a step
    .every((control) => control.disabled || control.validity.valid);
  return groupsComplete && controlsValid;
}

/** Does the step ask for anything (a required control or required group that is not hidden)? */
function hasRequired(step) {
  return [...step.querySelectorAll('[required], .field-wrapper[data-required="true"], .wizard-group')]
    .some((el) => !el.closest('[data-visible="false"]'));
}

/** Show the inline messages for every invalid control of the step; focus the first one. */
function revealErrors(step) {
  const controls = [...step.querySelectorAll(CONTROLS)]
    .filter((control) => !control.disabled && !control.closest('[data-visible="false"]'));
  controls.forEach((control) => checkValidation(control));
  const firstInvalid = controls.find((control) => {
    const group = control.closest('.checkbox-group-wrapper[data-required="true"]');
    if (group) return !group.querySelector('input[type="checkbox"]:checked');
    return !control.validity.valid;
  });
  (firstInvalid || (!groupedAnswered(step) && step.querySelector('.wizard-group input')))?.focus();
}

function stepError(step) {
  let line = step.querySelector(':scope .wizard-step-error');
  if (!line) {
    line = document.createElement('p');
    line.className = 'wizard-step-error';
    line.setAttribute('role', 'alert');
    (step.querySelector('.wizard-step-body') || step).append(line);
  }
  return line;
}

/** the message of a failed USTA call: `errors[0].message` / `message` of its JSON body */
function messageOf(e) {
  try {
    const body = JSON.parse(e?.message || '');
    return body?.errors?.[0]?.message || body?.message || '';
  } catch { return ''; }
}

/**
 * Save the step's own USTA requests (in sheet order).
 * @returns {Promise<boolean>} false when the step must stay (the error is shown in it)
 */
async function saveStep(step, form) {
  const rows = [...step.querySelectorAll('input[type="hidden"][name="api.request"]')]
    .filter((row) => !row.closest('[data-visible="false"]'));
  const line = step.querySelector('.wizard-step-error');
  if (line) line.textContent = '';
  if (!rows.length) return true;
  const question = rows.some((row) => /\|\s*body=question/.test(row.value));
  const [{ buildApiRequests }, usta, { mappedError }, { saveErrorText }] = await Promise.all([
    import('../../api-request.js'), import('../../usta-api.js'), import('../../submit.js'),
    import('../../error-modal.js'),
  ]);
  try {
    // eslint-disable-next-line no-restricted-syntax
    for (const {
      method, path, body, optional,
    } of buildApiRequests(step, form)) {
      try {
        // eslint-disable-next-line no-await-in-loop
        await usta.default(method, path, body, () => ({}));
      } catch (e) {
        // `| optional` (source: the shipping-address / referral PUT failures are swallowed)
        if (!optional || e?.signedOut) throw e;
      }
    }
    // saved: these answers are now what the coach has (a later close / reopen keeps them, as the
    // source reloads them on opening), and the page's other forms reload theirs (source WP-13)
    step.querySelectorAll(CONTROLS).forEach((control) => {
      if (control.type === 'checkbox' || control.type === 'radio') control.defaultChecked = control.checked;
      else if (control.tagName === 'SELECT') {
        [...control.options].forEach((option) => { option.defaultSelected = option.selected; });
      } else if (control.type !== 'file') control.defaultValue = control.value;
    });
    form.dispatchEvent(new CustomEvent('wizard:saved', { bubbles: true, detail: { step: step.id } }));
    return true;
  } catch (e) {
    if (question) return true; // the source moves on even when a quiz answer isn't saved
    // the wizard row's `Error Map` (source v-wizard error-map, e.g. 50002), else the form's
    const panel = step.closest('.wizard');
    const map = { dataset: { errorMap: panel?.dataset.errorMap || form.dataset.errorMap || '' } };
    stepError(step).textContent = e?.signedOut ? await usta.signInMessage()
      : (mappedError(e, map) || messageOf(e) || await saveErrorText());
    return false;
  }
}

function createNavButton(className, text) {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = `wizard-button ${className}`;
  button.textContent = text;
  return button;
}

/**
 * Style `wizard-modal`: the source opens its wizards as pop-ups (v-quiz / v-wizard / v-onboarding:
 * a fixed layer over the page, 50% black veil, card up to 1312px, × top right). Shown on load —
 * except when scripts/wizard-links.js loaded it on demand (section `.wizard-host`): then it opens
 * on the `wizard:open` event (detail { name, tier }), back at the first question like the source.
 * × or Escape closes it (focus returns, page scroll comes back); any link to `#<wizard Name>`
 * opens it again; another wizard opening closes it. Focus stays inside while it is open.
 * @param {HTMLElement} panel
 * @param {string} name
 * @param {() => void} restart back to the first question
 * @param {() => void} reset empties what was typed (source `resetData` on close)
 * @returns {{ labelWith: (id: string) => void }}
 */
function setupModal(panel, name, restart, reset) {
  const backdrop = document.createElement('div');
  backdrop.className = 'wizard-backdrop';
  // the wizard is decorated before the form is on the page: add the veil once it is
  const attach = () => {
    if (backdrop.isConnected) return;
    if (panel.parentElement) panel.before(backdrop);
    else requestAnimationFrame(attach);
  };
  attach();
  const close = document.createElement('button');
  close.type = 'button';
  close.className = 'wizard-close';
  close.setAttribute('aria-label', 'Close');
  panel.prepend(close);
  panel.setAttribute('role', 'dialog');
  panel.setAttribute('aria-modal', 'true');

  let opener = null;
  const setOpen = (open) => {
    panel.hidden = !open;
    backdrop.hidden = !open;
    document.documentElement.style.overflow = open ? 'hidden' : '';
  };
  // closing (×, Escape, another wizard, Safe Play Required) forgets what was typed: the next
  // open starts clean, as on the source
  const closeAndReset = () => {
    if (panel.hidden) return;
    setOpen(false);
    reset();
  };
  const hide = () => {
    closeAndReset();
    opener?.focus?.({ preventScroll: true });
  };
  // a plain-text row Style `wizard-exit` (source "BEFORE YOU GO"): closing asks first — its first
  // link returns to the questions, the second leaves (the source reloads the page)
  const exitRow = panel.querySelector('.wizard-exit');
  const exit = exitRow && {
    title: exitRow.querySelector('h1, h2, h3, h4')?.textContent.trim() || '',
    text: [...exitRow.querySelectorAll('p:not(:has(> a))')].map((p) => p.textContent.trim()),
    links: [...exitRow.querySelectorAll('a')].map((a) => a.textContent.trim()),
  };
  exitRow?.remove();
  const shut = async () => {
    if (!exit) { hide(); return; }
    const { default: openFormModal } = await import('../../form-modal.js');
    const body = exit.text.map((line) => {
      const p = document.createElement('p');
      p.className = 'form-modal-description';
      p.textContent = line;
      return p;
    });
    const leave = await openFormModal({
      title: exit.title,
      body,
      host: panel,
      cancelValue: false,
      actions: [
        { label: exit.links[0] || 'Back', value: false, primary: true },
        { label: exit.links[1] || 'Close', value: true },
      ],
    });
    if (leave) window.location.reload();
  };
  close.addEventListener('click', shut);
  panel.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !e.target.closest('.form-modal')) { e.preventDefault(); shut(); return; }
    if (e.key !== 'Tab' || e.target.closest('.form-modal')) return;
    const focusable = [...panel.querySelectorAll('a[href], button, input, select, textarea')]
      .filter((el) => !el.disabled && el.offsetParent);
    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
    if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
  });
  const show = (from) => {
    opener = from;
    setOpen(true);
    panel.querySelector('.current-wizard-step .wizard-step-title')?.focus({ preventScroll: true });
  };
  document.addEventListener('click', (e) => {
    const link = e.target.closest(`a[href="#${name}"]`);
    if (!link) return;
    e.preventDefault();
    // through `wizard:open`, so another open wizard closes (Take Quiz from the Join wizard)
    link.focus({ preventScroll: true });
    document.dispatchEvent(new CustomEvent('wizard:open', { detail: { name, tier: '' } }));
  });
  // Safe Play Required (safe-play.js): the wizard closes first, as on the source
  document.addEventListener('wizard:close', closeAndReset);
  document.addEventListener('wizard:open', (e) => {
    if (e.detail?.name !== name) {
      closeAndReset(); // another wizard takes over (Take Quiz)
      return;
    }
    // #join-<package>: the package to go to at the end (components/wizard/tiers.js)
    panel.dataset.tier = e.detail.tier || '';
    const from = document.activeElement;
    restart();
    show(from);
  });
  setOpen(false);
  const whenConnected = () => {
    if (!panel.isConnected) { requestAnimationFrame(whenConnected); return; }
    if (!panel.closest('.wizard-host')) setOpen(true);
  };
  whenConnected();
  return { labelWith: (id) => panel.setAttribute('aria-labelledby', id) };
}

export default function decorate(panel, fd) {
  const steps = getSteps(panel);
  if (!steps.length) return panel;
  panel.classList.add('wizard');

  const labels = {
    step: fd?.['Step Label'] || DEFAULT_LABELS.step,
    back: fd?.['Back Label'] || DEFAULT_LABELS.back,
    next: fd?.['Next Label'] || DEFAULT_LABELS.next,
    error: fd?.['Step Error Message'] || '',
  };
  // `Error Map` on the wizard row: errorCode → the step error text (source v-wizard error-map)
  if (fd?.['Error Map']) panel.dataset.errorMap = fd['Error Map'];
  const uid = panel.id || panel.dataset.id || 'wizard';

  // counter above the steps ("QUESTION 1 / 4")
  const counter = document.createElement('p');
  counter.className = 'wizard-counter';
  panel.prepend(counter);

  // step chrome: the legend is the step title (focus target on step change), the step's own
  // description sits right under it
  steps.forEach((step, index) => {
    step.classList.add('wizard-step');
    step.dataset.index = index;
    let legend = step.querySelector(':scope > legend');
    if (legend && isResult(step)) {
      // closing screens have no fields: a heading, centred with the rest (source result screens)
      const heading = document.createElement('h2');
      heading.textContent = legend.textContent;
      legend.replaceWith(heading);
      legend = heading;
    }
    if (legend) {
      legend.classList.add('wizard-step-title');
      legend.id = legend.id || `${step.id || `${uid}-step-${index}`}-title`;
      legend.tabIndex = -1;
    }
    // a rendered legend can't be a grid item: the fields go in their own grid container
    const description = step.querySelector(':scope > .field-description');
    const body = document.createElement('div');
    body.className = 'wizard-step-body';
    body.append(...[...step.children].filter((child) => child !== legend && child !== description));
    step.append(...[description, body].filter(Boolean));
    if (isResult(step)) {
      // a fieldset's content box does not take its min-height: centre the screen in a wrapper
      const inner = document.createElement('div');
      inner.className = 'wizard-result-inner';
      inner.append(...step.children);
      step.append(inner);
    }
  });

  // Style `wizard-provider-cards` on an answer group (source v-wizard-provider-type): each answer
  // is a card — title, the "SELECT" line, then the circle. Wording: the group's `Labels` column
  // (`select = …`), default the source's "Select".
  panel.querySelectorAll('.wizard-provider-cards').forEach((group) => {
    const select = (group.dataset.labels || '').split(/\n|\\n/)
      .map((line) => line.split('=').map((part) => part.trim()))
      .find(([key]) => key === 'select')?.[1] || 'Select';
    group.querySelectorAll(':is(.radio-wrapper, .checkbox-wrapper)').forEach((card) => {
      if (card.querySelector('.wizard-card-select')) return;
      const line = document.createElement('span');
      line.className = 'wizard-card-select';
      line.setAttribute('aria-hidden', 'true'); // the card's label already names the choice
      line.textContent = select;
      card.append(line);
    });
  });

  // footer: Back · dots · Next / Submit, the incomplete-step caption above Next
  const footer = document.createElement('div');
  footer.className = 'wizard-footer';
  const back = createNavButton('wizard-back', labels.back);
  const next = createNavButton('wizard-next', labels.next);
  const dots = document.createElement('ol');
  dots.className = 'wizard-dots';
  dots.setAttribute('aria-hidden', 'true');
  const caption = document.createElement('p');
  caption.className = 'wizard-caption';
  caption.id = `${uid}-caption`;
  const submitWrappers = [...panel.querySelectorAll(':scope > .field-wrapper:not(fieldset)')]
    .filter((wrapper) => wrapper.querySelector('button[type="submit"]'));
  const actions = document.createElement('div');
  actions.className = 'wizard-actions';
  actions.append(next, ...submitWrappers);
  footer.append(back, dots, actions);
  panel.append(caption, footer);

  // which `wizard-skip-complete` steps are already done (on opening, and once the prefill is in)
  const markSkipped = () => {
    steps.forEach((step) => {
      if (!step.matches('.wizard-skip-complete, .wizard-skip-start')) return;
      step.dataset.skipped = String(isVisible(step) && hasRequired(step) && isStepComplete(step));
    });
  };
  markSkipped();
  let current = nextStep(panel, null);

  function render() {
    const visible = visibleSteps(panel);
    if (!visible.includes(current)) current = nextStep(panel, null);
    const position = visible.indexOf(current);
    // the last step: nothing left to go forward to (a skipped step after it doesn't count)
    const last = !nextStep(panel, current);
    // result screens (Style `wizard-result`) are not counted and carry no navigation, except one
    // with Style `wizard-counted` (the onboarding School Partner screen, source stepsNumber)
    const counted = visible.filter((step) => !isResult(step) || step.classList.contains('wizard-counted'));
    const onResult = isResult(current);

    steps.forEach((step) => {
      const active = step === current;
      step.hidden = !active;
      step.classList.toggle('current-wizard-step', active);
      // hidden-by-rule steps: not validated, not submitted
      step.disabled = !isVisible(step);
    });
    counter.textContent = `${labels.step} ${counted.indexOf(current) + 1} / ${counted.length}`;
    // a one-question pop-up (school provider types) has no counter / dots, like the source
    counter.hidden = onResult || counted.length < 2;
    dots.hidden = counter.hidden;
    dots.replaceChildren(...counted.map((step) => {
      const dot = document.createElement('li');
      dot.className = step === current ? 'wizard-dot wizard-dot-active' : 'wizard-dot';
      return dot;
    }));

    back.hidden = position === 0 || onResult;
    // no Next on the last step: the submit row (if any) replaces it
    next.hidden = last || onResult;
    submitWrappers.forEach((wrapper) => { wrapper.hidden = !last || onResult; });

    // the caption reads like the source: on every step with required fields, complete or not
    const complete = isStepComplete(current);
    // Style `wizard-hide-next` (quiz / onboarding): Next only once the question is answered
    if (panel.classList.contains('wizard-hide-next') && !complete) next.hidden = true;
    caption.textContent = labels.error;
    caption.hidden = !labels.error || !hasRequired(current) || onResult;
    [next, ...submitWrappers.map((w) => w.querySelector('button'))].forEach((button) => {
      if (!button) return;
      button.setAttribute('aria-disabled', String(!complete));
      if (labels.error && !complete) button.setAttribute('aria-describedby', caption.id);
      else button.removeAttribute('aria-describedby');
    });
  }

  function goTo(step) {
    if (!step || step === current) return;
    current = step;
    render();
    current.querySelector('.wizard-step-title')?.focus({ preventScroll: true });
    panel.scrollIntoView?.({ block: 'nearest' });
    panel.dispatchEvent(new CustomEvent('wizard:navigate', {
      bubbles: true,
      detail: { index: visibleSteps(panel).indexOf(current), id: current.id },
    }));
  }

  let moving = false;
  async function forward() {
    if (moving) return false;
    if (!isStepComplete(current)) {
      revealErrors(current);
      return false;
    }
    // a step with Style `wizard-address-check` row: USTA address verification first (pop-up)
    moving = true;
    try {
      if (!await checkAddresses(current, panel)) return false;
      // the step's own saves (source per-step PUTs); an error keeps the visitor on the step
      if (!await saveStep(current, panel.closest('form'))) return false;
    } finally {
      moving = false;
    }
    // leaving the last question for the result screen: the quiz result picks which one (source)
    if (isResult(nextStep(panel, current)) && panel.querySelector('input[name="quizResult"]')) {
      await resolveQuizResult(panel.closest('form'));
    }
    goTo(nextStep(panel, current));
    return true;
  }

  // a `#wizard-start` link (result screen "Start Over") goes back to the first question; the
  // answers stay (source startOver)
  panel.addEventListener('click', (e) => {
    if (!e.target.closest('a[href="#wizard-start"]')) return;
    e.preventDefault();
    goTo(visibleSteps(panel).find((step) => !isResult(step)));
  });

  back.addEventListener('click', () => {
    const visible = visibleSteps(panel);
    goTo(visible[visible.indexOf(current) - 1]);
  });
  next.addEventListener('click', forward);

  // Submit on the last step: block it (and show the errors) while the step is incomplete
  submitWrappers.forEach((wrapper) => {
    wrapper.querySelector('button')?.addEventListener('click', (e) => {
      if (isStepComplete(current)) return;
      e.preventDefault();
      revealErrors(current);
    });
  });

  // Enter in a text field moves to the next step instead of submitting the whole form
  panel.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter' || !e.target.matches('input:not([type="checkbox"], [type="radio"])')) return;
    if (e.target.closest('.form-modal')) return;
    if (nextStep(panel, current)) {
      e.preventDefault();
      forward();
    }
  });

  // answers / typing update the caption + button state; rule-driven visibility updates the steps
  // twin questions (the same question in another wording, e.g. roleStep / roleStepNew: groups with
  // the same API Name / Name) keep the same answers, like the source's single question
  const groupKey = (group) => group.dataset.apiName || group.name;
  panel.addEventListener('change', (e) => {
    const group = e.target.closest('.radio-group-wrapper, .checkbox-group-wrapper');
    if (!group || !e.target.matches('input[type="radio"], input[type="checkbox"]')) return;
    const key = groupKey(group);
    panel.querySelectorAll('.radio-group-wrapper, .checkbox-group-wrapper').forEach((twin) => {
      if (twin === group || groupKey(twin) !== key || twin.closest('.wizard-step') === group.closest('.wizard-step')) return;
      twin.querySelectorAll('input').forEach((input) => {
        if (input.value === e.target.value) input.checked = e.target.checked;
        else if (e.target.type === 'radio' && e.target.checked) input.checked = false;
      });
    });
  });

  panel.addEventListener('input', render);
  panel.addEventListener('change', () => setTimeout(render));
  const observer = new MutationObserver(render);
  steps.forEach((step) => observer.observe(step, { attributes: true, attributeFilter: ['data-visible'] }));

  // the source's pop-up presentation (Style `wizard-modal`)
  if (panel.classList.contains('wizard-modal')) {
    // back to what the page loaded with (Phase 2: the saved answers, once the prefill sets the
    // controls' defaults); hidden rows (API rows, user values, the quiz result) are kept
    const reset = () => {
      panel.querySelectorAll(CONTROLS).forEach((control) => {
        if (control.type === 'hidden' || control.dataset.userContext || control.type === 'file') return;
        // a date shown as three dropdowns (date-selects.js): the date itself is reset, the
        // dropdowns follow it
        if (control.dataset.dateSelect) return;
        let changed = false;
        if (control.type === 'checkbox' || control.type === 'radio') {
          changed = control.checked !== control.defaultChecked;
          control.checked = control.defaultChecked;
        } else if (control.tagName === 'SELECT') {
          const before = control.value;
          [...control.options].forEach((option) => { option.selected = option.defaultSelected; });
          changed = control.value !== before;
        } else if (control.value !== control.defaultValue) {
          changed = true;
          control.value = control.defaultValue;
        }
        if (changed) control.dispatchEvent(new Event('change', { bubbles: true }));
        // no leftover "Required field" messages on the next open
        if (control.closest('.field-invalid')) updateOrCreateInvalidMsg(control, '');
      });
    };
    const modal = setupModal(panel, panel.getAttribute('name') || uid, () => {
      markSkipped();
      current = nextStep(panel, null) || current;
      render();
    }, reset);
    const label = () => {
      const title = current?.querySelector('.wizard-step-title');
      if (title) modal.labelWith(title.id);
    };
    panel.addEventListener('wizard:navigate', label);
    label();
  }

  // the profile prefill (api-load.js) arrives after the wizard is built: skip what it completed
  const onLoaded = () => {
    const first = current === nextStep(panel, null);
    markSkipped();
    if (first || isSkipped(current)) current = nextStep(panel, null);
    render();
  };
  // the wizard may be built before it is inside its form
  const attachLoaded = () => {
    const form = panel.closest('form');
    if (form) form.addEventListener('api:loaded', onLoaded);
    else requestAnimationFrame(attachLoaded);
  };
  attachLoaded();
  render();
  return panel;
}
