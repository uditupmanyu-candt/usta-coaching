/* eslint-disable */
/* global WebImporter */
// Persisted content edits (excat-persist-content-edit). Page corrections run on the page body for
// their URL; fragment corrections run on a fragment the import splits out, whichever page writes it.
// Keep `export default` the only export: the transformer save hook loads this file as a classic script.

// Package / quiz buttons (2026-12-03, Forms Batch 3): on the source the v-tiers card buttons open
// the Join wizard for their package (data-button-action="wizard" + the tier code) and the quiz
// buttons open the quiz (data-button-action="quiz"); the import leaves them pointing at "#" / "/".
// EDS: `#join-<package>` / `#quiz` links (scripts/wizard-links.js). Each card is matched by its
// package name (its heading).
const PACKAGE_SLUGS = { baseline: 'baseline', rally: 'rally', pro: 'pro', 'pro plus': 'pro-plus' };
const wizardLinks = (main) => {
  main.querySelectorAll('table').forEach((table) => {
    const name = table.querySelector('tr')?.textContent.trim() || '';
    if (!/^cards\s*\(\s*pricing/i.test(name)) return;
    table.querySelectorAll('td').forEach((cell) => {
      const heading = cell.querySelector('h1, h2, h3, h4, h5, h6');
      const slug = PACKAGE_SLUGS[(heading?.textContent || '').trim().toLowerCase()];
      const links = [...cell.querySelectorAll('a')];
      if (slug && links.length) links[links.length - 1].setAttribute('href', `#join-${slug}`);
    });
  });
  main.querySelectorAll('a').forEach((a) => {
    if (/^(start the quiz|iniciar el cuestionario)$/i.test(a.textContent.trim())) a.setAttribute('href', '#quiz');
  });
};

const CORRECTIONS = {
  // '<page URL: origin and path, no trailing slash, query or hash>': [(main, document) => { ... }],
  'https://www.ustacoaching.com/en/home/learning-pathway.html': [
    // The "Delivering Competition" course badge: the source SVG is 91 KB (DA preview rejects
    // SVGs over 40 KB) → its 2x PNG raster (svg-assets converter, 300×300, 27 KB), already in
    // content/media-da/en/home/learning-pathway/ (2026-11-29).
    (main) => main.querySelectorAll('img[src$="/delivering-competition.svg"]').forEach((img) => {
      img.setAttribute('src', '/media-da/en/home/learning-pathway/delivering-competition-683260c0.png');
    }),
    wizardLinks,
  ],
  'https://www.ustacoaching.com/en/home.html': [wizardLinks],
  'https://www.ustacoaching.com': [wizardLinks],
  'https://www.ustacoaching.com/en/home/results/guardian-coach.html': [wizardLinks],
  'https://www.ustacoaching.com/en/home/results/ft-pro-coach.html': [wizardLinks],
  'https://www.ustacoaching.com/en/home/results/volunteer-emerging-coach.html': [wizardLinks],
  'https://www.ustacoaching.com/en/home/results/pt-pro-coach.html': [wizardLinks],
  'https://www.ustacoaching.com/en/home/results/school-coach.html': [wizardLinks],
  'https://www.ustacoaching.com/en/home/results/college-coach.html': [wizardLinks],
};

const FRAGMENT_CORRECTIONS = {
  // '<fragment document path, e.g. fragments/authors/jane-doe>': [(fragment, document) => { ... }],
};

const pageKey = (u) => {
  try { const { origin, pathname } = new URL(u); return `${origin}${pathname.replace(/\/$/, '')}`; }
  catch { return u; }
};

// The fragment's document path as the import saves it: no `.`, empty or trailing segments.
const fragmentKey = (p) => String(p).replace(/\\/g, '/').replace(/\.plain\.html$/, '').split('/')
  .reduce((parts, part) => {
    if (part === '..') parts.pop();
    else if (part && part !== '.') parts.push(part);
    return parts;
  }, [])
  .join('/');

function applyCorrections(element, payload, pageCorrections, fragmentCorrections) {
  const { document, params } = payload || {};
  if (!document || !params) return;
  if (element === document.body) {
    if (!params.originalURL) return;
    (pageCorrections[pageKey(params.originalURL)] || []).forEach((fix) => fix(element, document));
    return;
  }
  const fragment = (params.fragments || []).find((f) => f.element === element);
  if (!fragment || typeof fragment.path !== 'string') return;
  (fragmentCorrections[fragmentKey(fragment.path)] || []).forEach((fix) => fix(element, document));
}

export default function transform(hookName, element, payload) {
  if (hookName !== 'afterTransform') return;
  applyCorrections(element, payload, CORRECTIONS, FRAGMENT_CORRECTIONS);
}
