/**
 * The source's Safe Play pop-ups (`v-safe-play-required-modal`, `v-safe-play-approved-modal`;
 * migration-work/source-logic/quiz-onboarding-safeplay.md §4–5), authored as plain-text rows:
 * - Style `safe-play-required`: opens instead of the package's Select when a visitor picks a
 *   paid package card (Style `wizard-tier-paid`: Rally, Pro, Pro Plus). Its last link opens in a
 *   new tab.
 *   Give the row the rule `not(userIsSafePlayApproved = true())`: approved visitors don't get it.
 * - Style `safe-play-approved`: opens once the page has loaded. Any close snoozes it for 7 days
 *   (source `localStorage.safePlayModalDismissedUntil`, per browser). Rule:
 *   `and(userIsSafePlayApproved = true(), not(userIsMember = true()))`.
 * Row Value: `<h2>headline</h2>`, a bold line (sub-headline), copy, an optional `<ol>` of steps,
 * then `<p><a>button</a></p>`. "Leave out by user" (user-rules.js) decides who has the row; the
 * rows are read once and taken out of the form.
 */
import openFormModal from './form-modal.js';
import { sanitizeHTML } from './util.js';

const SNOOZE_KEY = 'safePlayModalDismissedUntil';
const SNOOZE_DAYS = 7;

/** the row's wording: title, body nodes, the button link */
function readRow(row) {
  const heading = row.querySelector('h1, h2, h3, h4');
  const container = heading?.parentElement || row;
  const buttonLink = [...container.querySelectorAll(':scope > p > a:only-child')].pop();
  const parts = [...container.children]
    .filter((el) => el !== heading && el !== buttonLink?.parentElement);
  const body = document.createElement('div');
  body.className = 'form-modal-body';
  // authored wording (DA sheet), sanitised like every other sheet text
  body.append(sanitizeHTML(parts.map((el) => el.outerHTML).join('')));
  return {
    title: heading?.textContent.trim() || '',
    body,
    button: buttonLink
      ? { label: buttonLink.textContent.trim(), href: buttonLink.getAttribute('href') } : null,
  };
}

const snoozed = () => {
  try {
    return Number(localStorage.getItem(SNOOZE_KEY) || 0) > Date.now();
  } catch {
    return false;
  }
};

const snooze = () => {
  try {
    localStorage.setItem(SNOOZE_KEY, String(Date.now() + SNOOZE_DAYS * 24 * 60 * 60 * 1000));
  } catch { /* private mode */ }
};

// one Safe Play Approved pop-up per page (a form row and the site-wide one, scripts/delayed.js)
let approvedShown = false;

function openApproved(copy) {
  if (approvedShown || snoozed()) return;
  approvedShown = true;
  openFormModal({
    title: copy.title,
    body: [copy.body],
    variant: 'form-modal-safeplay form-modal-approved',
    // source v-safe-play-approved-modal: no ×; it closes with Join or a click on the veil (and
    // Escape here, for keyboard users)
    closeButton: false,
    actions: copy.button ? [{
      label: copy.button.label, href: copy.button.href, primary: true, value: true,
    }] : [],
  }).then(snooze);
}

/**
 * The site-wide Safe Play Approved pop-up (source v-safe-play-approved-modal on every page):
 * the row's wording as HTML (site-messages sheet). The caller checks who gets it.
 * @param {string} html `<h2>…</h2><p>…</p>…<p><a href="#join">Join</a></p>`
 */
export function openSafePlayApproved(html) {
  if (approvedShown || snoozed()) return;
  const row = document.createElement('div');
  row.append(sanitizeHTML(html));
  openApproved(readRow(row));
}

/**
 * @param {HTMLFormElement} form
 */
export default function prepareSafePlay(form) {
  const requiredRow = form.querySelector('.safe-play-required');
  if (requiredRow) {
    const copy = readRow(requiredRow);
    requiredRow.remove();
    form.addEventListener('click', (e) => {
      const link = e.target.closest('.wizard-tier-paid a[href]');
      if (!link) return;
      e.preventDefault();
      // source: the wizard closes, then Safe Play Required opens
      document.dispatchEvent(new CustomEvent('wizard:close'));
      openFormModal({
        title: copy.title,
        body: [copy.body.cloneNode(true)],
        variant: 'form-modal-safeplay',
        closeButton: true,
        actions: copy.button ? [{
          label: copy.button.label,
          href: copy.button.href,
          newTab: true,
          primary: true,
          value: true,
        }] : [],
      });
    });
  }

  const approvedRow = form.querySelector('.safe-play-approved');
  if (approvedRow) {
    const copy = readRow(approvedRow);
    approvedRow.remove();
    // after the form is on the page
    requestAnimationFrame(() => openApproved(copy));
  }
}
