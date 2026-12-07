/**
 * The quiz result (source `VQuizResult`, migration-work/source-logic/quiz-onboarding-safeplay.md):
 * after Next on the last question the source asks USTA
 * `GET /v1/profile/coach/quiz/me/recommended-package` and shows the returned coach type (`name`),
 * with Discover My Pathway → the results page of its `code`.
 *
 * Authoring (quiz sheet): a hidden row `quizResult` and one `wizard-result` step per code with the
 * rule `quizResult = "<CODE>"` (+ one with `quizResult = ""` for when there is no answer). This
 * module fills `quizResult` before the wizard leaves the last question.
 *
 * The USTA call needs the signed-in user's token — Phase 2. Until then there is no result (the
 * `quizResult = ""` screen); on preview hosts `?quiz-result=PT_PROF_COACH` (any code) shows that
 * result for QA.
 */
import { previewAllowed } from '../../../../scripts/user-context.js';
import { broadcastCoachTypeUpdate } from '../../../../scripts/membership.js';

/**
 * The recommended coach-type code for the signed-in visitor ('' = none).
 * @returns {Promise<string>}
 */
export async function getQuizResult() {
  if (previewAllowed()) {
    const code = new URLSearchParams(window.location.search).get('quiz-result');
    if (code && /^[A-Z_]+$/.test(code)) return code;
  }
  return ''; // Phase 2: GET /v1/profile/coach/quiz/me/recommended-package → response.code
}

/**
 * Fill the form's `quizResult` row (rules on it show the matching result screen).
 * @param {HTMLFormElement} form
 */
export default async function resolveQuizResult(form) {
  const input = form?.querySelector('input[type="hidden"][name="quizResult"]');
  if (!input) return;
  const code = await getQuizResult();
  // the package cards follow the recommended coach type (source `updateCoachType`)
  broadcastCoachTypeUpdate(code);
  const set = (value) => {
    if (input.value === value) return;
    input.value = value;
    input.dispatchEvent(new Event('change', { bubbles: true }));
  };
  set(code);
  // a code with no result screen of its own gets the "no result" one: never a dead end (QO-10)
  const wizard = input.closest('.wizard') || form;
  if (code && !wizard.querySelector('.wizard-result:not([data-visible="false"])')) set('');
}
