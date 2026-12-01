/**
 * Terms acceptance (sheet `Custom Type: terms` on a fieldset row) — the source's USTA Schools
 * Program Terms: the "I agree" checkbox can't be ticked until the terms are scrolled to the end.
 *
 * Contract: the fieldset holds a plain-text row (the terms, usually `richText: true`) and a
 * checkbox row (the acceptance, usually `Mandatory: true`). The fieldset's Description is the
 * hint shown while the checkbox is locked (e.g. "Scroll to the end of the terms to accept them.").
 * The checkbox stays REQUIRED and focusable while locked (aria-disabled + a blocked click), so the
 * form can't be submitted without accepting.
 */
export default function decorate(panel, fd) {
  const termsBox = panel.querySelector(':scope > .plain-text-wrapper');
  const checkbox = panel.querySelector(':scope > .checkbox-wrapper input[type="checkbox"]');
  if (!termsBox || !checkbox) return panel;
  panel.classList.add('terms');

  // the terms text: a keyboard-scrollable region named after the group
  termsBox.classList.add('terms-text');
  termsBox.tabIndex = 0;
  termsBox.setAttribute('role', 'region');
  const title = panel.querySelector(':scope > legend')?.textContent?.trim();
  if (title) termsBox.setAttribute('aria-label', title);

  const hint = panel.querySelector(':scope > .field-description');
  if (hint) {
    hint.id = hint.id || `${panel.id || 'terms'}-hint`;
    hint.classList.add('terms-hint');
    termsBox.after(hint);
  }
  const hintText = fd?.description || '';

  let locked = true;
  const lock = (value) => {
    locked = value;
    checkbox.setAttribute('aria-disabled', String(value));
    checkbox.closest('.checkbox-wrapper')?.classList.toggle('terms-locked', value);
    if (hint) {
      hint.hidden = !value || !hintText;
      if (value) checkbox.setAttribute('aria-describedby', hint.id);
    }
  };

  const reachedEnd = () => termsBox.scrollTop + termsBox.clientHeight >= termsBox.scrollHeight - 4;
  const check = () => { if (locked && reachedEnd()) lock(false); };

  checkbox.addEventListener('click', (e) => {
    if (!locked) return;
    e.preventDefault();
    termsBox.focus();
  });
  termsBox.addEventListener('scroll', check, { passive: true });
  lock(true);
  // short terms (nothing to scroll) unlock as soon as they are laid out
  requestAnimationFrame(() => requestAnimationFrame(check));
  return panel;
}
