/**
 * The source's sticky Save (`v-form-button :is-sticky`, account Settings / Edit Profile), for a
 * submit row with Style `sticky-save`:
 * - hidden until the form has changed and is valid (source `is-submit-pristine-form` false);
 * - after a successful save the row's Value ("Updates saved") shows instead of the button for
 *   3 s, then the bar hides; the values stay (the form is not emptied) and count as saved;
 * - after an error the button stays, and the error shows in the source's error modal.
 * submit.js calls `stickySaveDone(form)` on success. Also Style `save-when-changed` (below).
 */
const SHOW_SAVED_MS = 3000; // source Fu0 = 3e3

const CONTROLS = 'input:not([type="hidden"]), select, textarea';

function isValid(form) {
  return [...form.querySelectorAll(CONTROLS)]
    .filter((el) => !el.disabled && !el.closest('[data-visible="false"]'))
    .every((el) => el.validity.valid);
}

/**
 * Style `save-when-changed` on a submit row (source `is-submit-pristine-form` false on the school
 * forms): the button is disabled until the form has changed and is valid.
 * @param {HTMLFormElement} form
 */
function setupSaveWhenChanged(form) {
  const button = form.querySelector('.field-wrapper.save-when-changed button');
  if (!button) return;
  let dirty = false;
  const update = () => { button.disabled = !(dirty && isValid(form)); };
  const onEdit = () => { dirty = true; update(); };
  form.addEventListener('input', onEdit);
  form.addEventListener('change', () => setTimeout(onEdit)); // after rules show / hide fields
  update();
}

/**
 * @param {HTMLFormElement} form
 */
export default function setupStickySave(form) {
  setupSaveWhenChanged(form);
  const wrapper = form.querySelector('.field-wrapper.sticky-save');
  const button = wrapper?.querySelector('button');
  if (!button) return;
  const saved = document.createElement('p');
  saved.className = 'sticky-save-done';
  saved.setAttribute('role', 'status');
  saved.textContent = form.dataset.thankYouMsg || '';
  saved.hidden = true;
  wrapper.append(saved);

  let dirty = false;
  const update = () => { wrapper.hidden = !(dirty && isValid(form)); };
  const onEdit = (e) => {
    if (!e.isTrusted && !e.target.closest(CONTROLS)) return;
    dirty = true;
    saved.hidden = true;
    button.hidden = false;
    update();
  };
  form.addEventListener('input', onEdit);
  form.addEventListener('change', onEdit);
  form.stickySave = {
    // the form was reloaded (another form saved the same data): nothing of the visitor's to save
    clean() {
      dirty = false;
      update();
    },
    done() {
      dirty = false;
      button.hidden = true;
      saved.hidden = false;
      wrapper.hidden = false;
      clearTimeout(this.timer);
      this.timer = setTimeout(() => {
        saved.hidden = true;
        button.hidden = false;
        update();
      }, SHOW_SAVED_MS);
    },
  };
  update();
}

/**
 * @param {HTMLFormElement} form
 * @returns {boolean} true when the form has a sticky Save (it handled the success)
 */
export function stickySaveDone(form) {
  if (!form.stickySave) return false;
  form.stickySave.done();
  return true;
}
