/**
 * Package cards by visitor — the source `v-tiers` inside the Join wizard (wizard-and-packages.md
 * §1.10, §2.3). Rows: plain-text Style `wizard-tier` named `<step>-tier-<package>` (e.g.
 * `packageStep-tier-pro-plus`) on a `wizard-package` step; the under-18 screen has Style
 * `wizard-age-eligible`.
 *
 * Each time the package screen is shown (scripts/membership.js tierStates):
 * - current package: lime card, "Current package" instead of the button (LAPSED: "Expired" badge
 *   and the black Select to renew it)
 * - packages above the current one: "Upgrade"
 * - no membership: the packages recommended for the coach type answered in the wizard (else the
 *   profile's), lime with a "Recommended" badge; under 18: Baseline
 * - opened from a `#join-<package>` link (wizard.js `panel.dataset.tier`, 18 or older): the
 *   package screen is skipped — that package's Select runs right away (Safe Play pop-up for a
 *   paid package without approval, else its Gallagher page), like the source.
 * Labels: the site-messages sheet (membership.js).
 */
import { getUserContext } from '../../../../scripts/user-context.js';
import {
  tierCode, tierStates, getSiteMessages, siteLabel,
} from '../../../../scripts/membership.js';

const CARD_STATES = ['wizard-tier-selected', 'wizard-tier-recommended', 'wizard-tier-current'];
// the authored button paragraph and label of each card, to put back when the state changes
const original = new WeakMap();

const cardCode = (card) => {
  const name = [...card.classList].find((c) => c.startsWith('field-') && c.includes('-tier-'));
  return tierCode(name?.split('-tier-').pop());
};

function badge(text, className) {
  const p = document.createElement('p');
  p.className = className;
  const em = document.createElement('em');
  em.textContent = text;
  p.append(em);
  return p;
}

function decorateCard(card, state, labels) {
  const content = card.firstElementChild || card;
  if (!original.has(card)) {
    const link = content.querySelector(':scope > p > a');
    original.set(card, { button: link?.parentElement, label: link?.textContent || '' });
  }
  const { button, label } = original.get(card);
  content.querySelectorAll(':scope > .wizard-tier-badge, :scope > .wizard-tier-current-label')
    .forEach((el) => el.remove());
  card.classList.remove(...CARD_STATES);
  if (button && !button.isConnected) content.append(button);
  const link = button?.querySelector('a');
  if (link) link.textContent = state.upgrade ? labels.upgrade : label;

  if (state.current || state.recommended) card.classList.add('wizard-tier-selected');
  if (state.recommended) {
    card.classList.add('wizard-tier-recommended');
    content.append(badge(labels.recommended, 'wizard-tier-badge'));
  }
  if (state.current && state.expired) content.append(badge(labels.expired, 'wizard-tier-badge'));
  if (state.current && !state.expired) {
    card.classList.add('wizard-tier-current');
    button?.remove();
    const current = document.createElement('p');
    current.className = 'wizard-tier-current-label';
    current.textContent = labels.current;
    content.append(current);
  }
}

/**
 * @param {HTMLFormElement} form a form with `wizard-tier` rows
 */
export default async function setupTiers(form) {
  const [{ values }, sheet] = await Promise.all([getUserContext(), getSiteMessages()]);
  const labels = {
    current: siteLabel(sheet, 'currentPackageLabel'),
    upgrade: siteLabel(sheet, 'upgradeLabel'),
    expired: siteLabel(sheet, 'expiredLabel'),
    recommended: siteLabel(sheet, 'recommendedLabel'),
  };

  const decorateStep = (step) => {
    const under18 = step.classList.contains('wizard-age-eligible');
    // radio groups are named `<id>_<Name>` by the form engine
    const coachType = form.querySelector(':is([name="coachType"], [name$="_coachType"]):checked')?.value;
    const states = tierStates(values, { coachType, under18: under18 || undefined });
    step.querySelectorAll('.wizard-tier').forEach((card) => {
      const code = cardCode(card);
      if (!code) return;
      // under 18 (source single card): Baseline preselected unless it is the current package
      const state = under18 && code === 'BASELINE' && !states[code].current
        ? { ...states[code], recommended: true } : states[code];
      decorateCard(card, state, labels);
    });
  };

  form.querySelectorAll('.wizard-package').forEach(decorateStep);
  // the quiz's new coach type (source `updateCoachType`): re-rank the Recommended cards
  document.addEventListener('updateCoachType', () => form.querySelectorAll('.wizard-package').forEach(decorateStep));

  form.addEventListener('wizard:navigate', () => {
    const step = form.querySelector('.current-wizard-step.wizard-package');
    if (!step) return;
    decorateStep(step);
    const panel = step.closest('.wizard');
    const tier = panel?.dataset.tier;
    if (!tier) return;
    panel.dataset.tier = '';
    // under 18: the preselected package is dropped, the age-eligible screen shows (source)
    if (step.classList.contains('wizard-age-eligible')) return;
    const card = [...step.querySelectorAll('.wizard-tier')].find((c) => cardCode(c) === tier);
    const select = card?.querySelector('a[href]');
    if (!select) return;
    // source: a preselected package skips this screen — keep it invisible while its Select runs
    // (the disclaimer page loads, or Safe Play Required closes the wizard)
    step.classList.add('wizard-package-skipped');
    setTimeout(() => step.classList.remove('wizard-package-skipped'), 3000);
    select.click();
  });
}
