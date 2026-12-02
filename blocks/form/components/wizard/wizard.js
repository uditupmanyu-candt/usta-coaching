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
 * - a step with a plain-text row Style `wizard-address-check` (or `address-check`) verifies its
 *   address on Next (the source's address verification pop-up — see address-check.js).
 */
import { checkValidation } from '../../util.js';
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

function visibleSteps(panel) {
  return getSteps(panel).filter(isVisible);
}

/**
 * Required checkbox groups have no native "required" (the engine flags them only after a
 * change), so the step is checked group by group.
 * @param {HTMLFieldSetElement} step
 * @returns {boolean}
 */
function isStepComplete(step) {
  const groupsComplete = [...step.querySelectorAll('.checkbox-group-wrapper[data-required="true"]')]
    .filter((group) => isVisible(group))
    .every((group) => group.querySelector('input[type="checkbox"]:checked'));
  const controlsValid = [...step.querySelectorAll(CONTROLS)]
    .filter((control) => !control.closest('[data-visible="false"]'))
    // validity.valid, not checkValidity(): the latter fires `invalid` events, and the form engine
    // shows an error for each — on every keystroke and on arrival at a step
    .every((control) => control.disabled || control.validity.valid);
  return groupsComplete && controlsValid;
}

/** Does the step ask for anything (a required control or required group that is not hidden)? */
function hasRequired(step) {
  return [...step.querySelectorAll('[required], .field-wrapper[data-required="true"]')]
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
  firstInvalid?.focus();
}

function createNavButton(className, text) {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = `wizard-button ${className}`;
  button.textContent = text;
  return button;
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
    const legend = step.querySelector(':scope > legend');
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

  let current = visibleSteps(panel)[0];

  function render() {
    const visible = visibleSteps(panel);
    if (!visible.includes(current)) [current] = visible;
    const position = visible.indexOf(current);
    const last = position === visible.length - 1;
    // result screens (Style `wizard-result`) are not counted and carry no navigation
    const counted = visible.filter((step) => !isResult(step));
    const onResult = isResult(current);

    steps.forEach((step) => {
      const active = step === current;
      step.hidden = !active;
      step.classList.toggle('current-wizard-step', active);
      // hidden-by-rule steps: not validated, not submitted
      step.disabled = !isVisible(step);
    });
    counter.textContent = `${labels.step} ${counted.indexOf(current) + 1} / ${counted.length}`;
    counter.hidden = onResult;
    dots.hidden = onResult;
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
    current.querySelector(':scope > legend')?.focus({ preventScroll: true });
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
    } finally {
      moving = false;
    }
    let visible = visibleSteps(panel);
    // leaving the last question for the result screen: the quiz result picks which one (source)
    if (isResult(visible[visible.indexOf(current) + 1]) && panel.querySelector('input[name="quizResult"]')) {
      await resolveQuizResult(panel.closest('form'));
      visible = visibleSteps(panel);
    }
    goTo(visible[visible.indexOf(current) + 1]);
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
    const visible = visibleSteps(panel);
    if (visible.indexOf(current) < visible.length - 1) {
      e.preventDefault();
      forward();
    }
  });

  // answers / typing update the caption + button state; rule-driven visibility updates the steps
  panel.addEventListener('input', render);
  panel.addEventListener('change', () => setTimeout(render));
  const observer = new MutationObserver(render);
  steps.forEach((step) => observer.observe(step, { attributes: true, attributeFilter: ['data-visible'] }));

  render();
  return panel;
}
