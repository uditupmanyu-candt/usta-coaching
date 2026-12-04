/**
 * Terms acceptance (sheet `Custom Type: terms` on a fieldset row) — the source's
 * v-form-terms-checkbox (USTA Schools Program Terms, PE Class / School Partner;
 * migration-work/source-logic/forms-and-gates.md §3.9):
 * - the section shows its heading and the "I hereby acknowledge…" tile only; the terms text is
 *   read in a pop-up;
 * - clicking the tile, or Enter / Space on its box, opens the pop-up instead of ticking it;
 * - the pop-up's ACCEPT stays disabled until the text is scrolled to the end (within 5px), or
 *   at once when it fits; ACCEPT ticks the box. There is no way to untick it (source);
 * - the box stays REQUIRED (its own message shows when Save is clicked without accepting).
 *
 * Contract: the fieldset holds a plain-text row (the terms, `richText: true`) and a checkbox row
 * (the acceptance, `Mandatory: true`). Fieldset Description = the screen-reader line on the box
 * (source "You must read and accept the T&C in the modal…"). Fieldset `Labels` column:
 * `title = <pop-up title>`, `accept = <button>` (source modal-title / modal-primary-button-label).
 */
import openFormModal from '../../form-modal.js';

const labelsOf = (fd) => Object.fromEntries(String(fd?.Labels || fd?.labels || '').split(/\n|\\n/)
  .map((line) => line.split('=').map((part) => part.trim()))
  .filter(([key, text]) => key && text)
  .map(([key, ...rest]) => [key, rest.join('=')]));

export default function decorate(panel, fd) {
  const termsBox = panel.querySelector(':scope > .plain-text-wrapper');
  const checkbox = panel.querySelector(':scope > .checkbox-wrapper input[type="checkbox"]');
  if (!termsBox || !checkbox) return panel;
  panel.classList.add('terms');
  const labels = labelsOf(fd);
  const heading = panel.querySelector(':scope > legend')?.textContent?.trim() || '';

  // the terms text lives in the pop-up only
  const text = document.createElement('div');
  text.append(...[...termsBox.childNodes].map((node) => node.cloneNode(true)));
  termsBox.hidden = true;
  termsBox.classList.add('terms-source');

  // the screen-reader line on the box (source sr-only span)
  const hint = panel.querySelector(':scope > .field-description');
  if (hint) {
    hint.id = hint.id || `${panel.id || 'terms'}-hint`;
    hint.classList.add('terms-hint');
    checkbox.setAttribute('aria-describedby', [checkbox.getAttribute('aria-describedby'), hint.id].filter(Boolean).join(' '));
  }
  checkbox.closest('.checkbox-wrapper')?.classList.add('terms-tile');

  let opening = false;
  const open = async () => {
    if (opening) return;
    opening = true;
    const content = document.createElement('div');
    content.className = 'terms-modal-text';
    content.tabIndex = 0;
    content.dataset.autofocus = 'true';
    content.setAttribute('role', 'region');
    content.setAttribute('aria-label', labels.title || heading);
    content.append(...[...text.childNodes].map((node) => node.cloneNode(true)));
    const accepted = await openFormModal({
      title: labels.title || heading,
      body: [content],
      variant: 'form-modal-dark form-modal-terms',
      closeButton: true,
      cancelValue: false,
      actions: [{
        label: labels.accept || 'ACCEPT', value: true, primary: true, disabled: true,
      }],
      onOpen: (dialog) => {
        const accept = dialog.querySelector('.form-modal-primary');
        const check = () => {
          const atEnd = content.scrollTop + content.clientHeight >= content.scrollHeight - 5;
          if (atEnd) accept.disabled = false;
        };
        content.addEventListener('scroll', check, { passive: true });
        requestAnimationFrame(check); // short terms: nothing to scroll
      },
    });
    opening = false;
    if (accepted && !checkbox.checked) {
      checkbox.checked = true;
      checkbox.dispatchEvent(new Event('input', { bubbles: true }));
      checkbox.dispatchEvent(new Event('change', { bubbles: true }));
    }
    checkbox.focus({ preventScroll: true });
  };

  // the box never changes by itself: a click / Enter / Space opens the terms (source)
  checkbox.addEventListener('click', (e) => { e.preventDefault(); open(); });
  checkbox.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter' && e.key !== ' ') return;
    e.preventDefault();
    open();
  });
  return panel;
}
