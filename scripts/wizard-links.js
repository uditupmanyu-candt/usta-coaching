/**
 * Site-wide wizard links — the source's `data-button-action="wizard" | "quiz" | "onboarding"`
 * triggers (wizard-and-packages.md §1.1, quiz-onboarding-safeplay.md T1–T3), authored as links:
 *
 *   #join            the Join / Upgrade / Renew wizard (package screen at the end)
 *   #join-<package>  the same, for one package (#join-baseline, #join-rally, #join-pro,
 *                    #join-pro-plus): no package screen, straight to that package
 *   #quiz            the coach-type quiz
 *   #onboarding      the onboarding questions
 *   #schoolProviderType  the school provider types (after the schools journey form)
 *
 * Any link on any page (header, package cards, pop-ups, authored buttons). The wizard's form is
 * loaded on first use when the page doesn't carry it (WIZARD_FORMS in membership.js).
 * - Signed out: the source sends the visitor to the USTA sign-in and opens the wizard when they
 *   are back (sessionStorage `wizard` / `quiz` / `onboarding`). A wizard already on the page
 *   (the sample pages) just opens.
 * - An active member picking their own or a lower package gets the downgrade notice instead.
 * - Opening one wizard closes another (Take Quiz on the package screen).
 */
import { decorateBlock, loadBlock } from './aem.js';
import { getUserContext } from './user-context.js';
import { signInUrl } from './usta-account.js';
import {
  WIZARD_FORMS, tierCode, isDowngrade, getSiteMessages,
} from './membership.js';

// the source's sessionStorage keys (X0.MODALS) for "open after sign-in"
const RESUME_KEYS = { join: 'wizard', quiz: 'quiz', onboarding: 'onboarding' };
// `#<wizard Name>` (WIZARD_FORMS) — `#join` also takes a package suffix
const LINK = new RegExp(`^#(${Object.keys(WIZARD_FORMS).join('|')})(?:-([a-z-]+))?$`);

const onPage = (name) => document.querySelector(`form .wizard-modal[name="${name}"]`);

/** load the wizard's form block at the end of <main> (hidden until opened) */
const loading = {};
function ensureWizard(name) {
  if (onPage(name)) return Promise.resolve(true);
  if (!loading[name]) {
    loading[name] = (async () => {
      const main = document.querySelector('main');
      if (!main || !WIZARD_FORMS[name]) return false;
      const section = document.createElement('div');
      section.className = 'section wizard-host';
      const wrapper = document.createElement('div');
      wrapper.className = 'form-wrapper';
      const block = document.createElement('div');
      block.className = 'form';
      const cell = document.createElement('div');
      const link = document.createElement('a');
      link.href = WIZARD_FORMS[name];
      link.textContent = WIZARD_FORMS[name];
      cell.append(link);
      block.append(document.createElement('div'));
      block.firstElementChild.append(cell);
      wrapper.append(block);
      section.append(wrapper);
      main.append(section);
      decorateBlock(block);
      await loadBlock(block);
      section.dataset.sectionStatus = 'loaded';
      return !!onPage(name);
    })();
  }
  return loading[name];
}

/** the source's downgrade notice (VWizardDowngradeNotice): the sheet wording, one Close button */
async function showDowngradeNotice() {
  const sheet = await getSiteMessages();
  const holder = document.createElement('div');
  // DA sheet wording; parsed only, sanitised by the form engine's helper before use
  const { sanitizeHTML } = await import('../blocks/form/util.js');
  holder.append(sanitizeHTML(sheet.downgradeNotice
    || '<p>Membership package renewals and downgrades are available when your current package has expired.</p><p><a href="#close">Close</a></p>'));
  const paragraphs = [...holder.querySelectorAll('p')];
  const buttonP = paragraphs.filter((p) => p.querySelector(':scope > a:only-child')).pop();
  const [first, ...rest] = paragraphs.filter((p) => p !== buttonP);
  const body = document.createElement('div');
  body.className = 'form-modal-body';
  body.append(...rest);
  const { default: openFormModal } = await import('../blocks/form/form-modal.js');
  openFormModal({
    title: first?.textContent.trim() || '',
    body: rest.length ? [body] : [],
    variant: 'form-modal-notice',
    actions: [{ label: buttonP?.textContent.trim() || 'Close', value: true, primary: true }],
  });
}

/**
 * Open a wizard (load it first if needed).
 * @param {string} name join | quiz | onboarding
 * @param {string} [tier] a package code for #join-<package>
 */
export async function openWizard(name, tier = '') {
  const { values } = await getUserContext();
  if (!values.userIsSignedIn && !onPage(name)) {
    try {
      if (RESUME_KEYS[name]) sessionStorage.setItem(RESUME_KEYS[name], 'true');
    } catch { /* private mode */ }
    window.location.assign(signInUrl());
    return;
  }
  if (tier && isDowngrade(values, tier)) {
    showDowngradeNotice();
    return;
  }
  if (!await ensureWizard(name)) return;
  document.dispatchEvent(new CustomEvent('wizard:open', { detail: { name, tier } }));
}

function onClick(e) {
  const link = e.target.closest('a[href^="#"]');
  const match = link?.getAttribute('href').match(LINK);
  if (!match) return;
  const [, name, suffix] = match;
  const tier = name === 'join' && suffix ? tierCode(suffix) : '';
  if (suffix && !tier) return;
  // a plain #<name> link to a wizard on this page: the wizard handles it (wizard.js)
  if (!tier && onPage(name)) return;
  e.preventDefault();
  openWizard(name, tier);
}

/** back from the sign-in: open what the visitor asked for (source auto-open after sign-in) */
async function resumeAfterSignIn() {
  const { values } = await getUserContext();
  if (!values.userIsSignedIn) return;
  Object.entries(RESUME_KEYS).forEach(([name, key]) => {
    let pending = false;
    try {
      pending = sessionStorage.getItem(key) === 'true';
      if (pending) sessionStorage.removeItem(key);
    } catch { /* private mode */ }
    if (pending) openWizard(name);
  });
}

export default function initWizardLinks() {
  document.addEventListener('click', onClick);
  resumeAfterSignIn();
}
