/**
 * The forms' pop-up (address verification, Safe Play) — one accessible dialog:
 * role="dialog" + aria-modal, labelled by its title, Tab stays inside, Escape = the cancel answer,
 * focus goes back to where it was. Styles: form-modal.css (loaded on first use).
 *
 * - `host` given (a wizard card): the pop-up covers that card (white veil), like the source's
 *   wizard suggestion modal; otherwise it covers the page (dark veil), like the source's modals.
 */
import { loadCSS } from '../../scripts/aem.js';

let cssLoaded;

/**
 * @param {object} options
 * @param {string} options.title the heading
 * @param {Node[]} [options.body] content under the heading
 * @param {{ label: string, value: any, primary?: boolean, href?: string, newTab?: boolean }[]}
 *   options.actions buttons (or links when `href` is set), resolving the promise with `value`
 * @param {any} [options.cancelValue] the answer for Escape / the close button (default null)
 * @param {boolean} [options.closeButton] show an × button
 * @param {HTMLElement} [options.host] cover this element instead of the page
 * @param {string} [options.variant] extra class, e.g. `form-modal-safeplay`
 * @param {boolean} [options.dismissible] false: only its buttons close it (no Escape / veil click)
 * @param {(dialog: HTMLElement) => void} [options.onOpen] called once the pop-up is on the page
 *   (e.g. to enable a button after the text was scrolled); an action with `disabled: true`
 *   starts disabled
 * @returns {Promise<any>}
 */
export default async function openFormModal({
  title, body = [], actions = [], cancelValue = null, closeButton = false, host = null, variant = '',
  dismissible = true, onOpen = null,
}) {
  if (!cssLoaded) cssLoaded = loadCSS(`${window.hlx?.codeBasePath || ''}/blocks/form/form-modal.css`);
  await cssLoaded;
  return new Promise((resolve) => {
    const uid = `form-modal-${Math.random().toString(36).slice(2, 8)}`;
    const overlay = document.createElement('div');
    overlay.className = ['form-modal', host ? 'form-modal-inline' : 'form-modal-page', variant]
      .filter(Boolean).join(' ');
    const dialog = document.createElement('div');
    dialog.className = 'form-modal-content';
    dialog.setAttribute('role', 'dialog');
    dialog.setAttribute('aria-modal', 'true');
    dialog.setAttribute('aria-labelledby', `${uid}-title`);
    const heading = document.createElement('h2');
    heading.className = 'form-modal-title';
    heading.id = `${uid}-title`;
    heading.textContent = title;
    dialog.append(heading, ...body);

    const opener = document.activeElement;
    const close = (answer) => {
      overlay.remove();
      opener?.focus?.({ preventScroll: true });
      resolve(answer);
    };

    if (closeButton) {
      const x = document.createElement('button');
      x.type = 'button';
      x.className = 'form-modal-close';
      x.setAttribute('aria-label', 'Close');
      x.addEventListener('click', () => close(cancelValue));
      dialog.prepend(x);
    }

    const row = document.createElement('div');
    row.className = 'form-modal-actions';
    actions.forEach((action) => {
      const el = document.createElement(action.href ? 'a' : 'button');
      el.className = action.primary ? 'form-modal-button form-modal-primary' : 'form-modal-button';
      el.textContent = action.label;
      if (action.href) {
        el.href = action.href;
        if (action.newTab) { el.target = '_blank'; el.rel = 'noopener'; }
      } else {
        el.type = 'button';
        if (action.disabled) el.disabled = true;
      }
      el.addEventListener('click', () => close(typeof action.value === 'function' ? action.value(dialog) : action.value));
      row.append(el);
    });
    if (actions.length) dialog.append(row);
    overlay.append(dialog);

    overlay.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        if (dismissible) close(cancelValue);
        return;
      }
      if (e.key !== 'Tab') return;
      const focusable = [...dialog.querySelectorAll('a[href], button, input')];
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    });
    if (!host && dismissible) {
      overlay.addEventListener('click', (e) => { if (e.target === overlay) close(cancelValue); });
    }

    (host || document.body).append(overlay);
    onOpen?.(dialog);
    dialog.scrollIntoView?.({ block: 'center' });
    const target = dialog.querySelector('input:checked')
      || row.querySelector('.form-modal-primary:not(:disabled)')
      || dialog.querySelector('[data-autofocus]') || dialog.querySelector('a[href], button:not(:disabled)');
    target?.focus({ preventScroll: true });
  });
}
