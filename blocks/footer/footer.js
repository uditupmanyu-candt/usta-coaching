import { loadCSS, getMetadata } from '../../scripts/aem.js';

/**
 * The active locale, derived from the page URL (/en/ vs /es/). Any page whose
 * path contains an `/es/` segment uses the Spanish footer; everything else the
 * default. Mirrors the header's locale detection.
 * @returns {'en'|'es'} the locale code
 */
function currentFooterLocale() {
  return /(^|\/)es(\/|$)/i.test(window.location.pathname) ? 'es' : 'en';
}

/**
 * Fetches the footer fragment DOM. Locale-aware, metadata-independent dual-fetch:
 * per locale, try /content first (localhost / aem up), then root (DA/EDS
 * production). Spanish pages load the /es/ footer; the English footer is the
 * default and also the fallback if a locale-specific fragment is missing.
 * @returns {HTMLElement|null} a container wrapping the fragment sections, or null
 */
async function loadFooterFragment() {
  const locale = currentFooterLocale();
  // the /content/… paths exist only on the local preview (pages served under /content/)
  const local = window.location.pathname.startsWith('/content/');
  const candidates = (locale === 'es'
    ? ['/content/es/footer.plain.html', '/es/footer.plain.html', '/content/footer.plain.html', '/footer.plain.html']
    : ['/content/footer.plain.html', '/footer.plain.html']).filter((p) => local || !p.startsWith('/content/'));
  let resp = null;
  // eslint-disable-next-line no-restricted-syntax
  for (const path of candidates) {
    // eslint-disable-next-line no-await-in-loop
    const r = await fetch(path);
    if (r.ok) { resp = r; break; }
  }
  if (!resp) return null;
  const text = await resp.text();
  const doc = new DOMParser().parseFromString(text, 'text/html');
  const container = document.createElement('div');
  const main = doc.querySelector('main');
  const sections = main ? main.querySelectorAll(':scope > div') : doc.querySelectorAll('body > div');
  sections.forEach((s) => container.append(s));
  return container;
}

/**
 * Marks external links (absolute http/https URLs) so they open in a new tab.
 * @param {Element} scope the container to search within
 */
function decorateExternalLinks(scope) {
  scope.querySelectorAll('a[href^="http"]').forEach((a) => {
    a.setAttribute('target', '_blank');
    a.setAttribute('rel', 'noopener');
  });
}

/**
 * Whether the page shows the footer's form ("GET ON THE LIST."). On by default; a page turns
 * it off with page metadata `Subscribe Form` = false (also off / no / hide / none / 0, any case).
 * @returns {boolean} true when the footer form should render
 */
function footerFormEnabled() {
  const value = getMetadata('subscribe-form').trim().toLowerCase();
  return !['false', 'off', 'no', 'hide', 'hidden', 'none', '0'].includes(value);
}

/**
 * loads and decorates the footer.
 * @param {Element} block The footer block element
 */
export default async function decorate(block) {
  const fragment = await loadFooterFragment();
  block.textContent = '';
  if (!fragment) return;

  const footer = document.createElement('div');
  footer.className = 'footer-content';

  // A `form` block may be authored into the footer document. The footer builds its
  // own layout and never runs the EDS block pipeline, so decorate the form block
  // ourselves — otherwise it renders as a raw `/forms/*.json` link. Detach ONLY the
  // block (not its whole section: authors may put it in the same section as the
  // logo), then drop any section left empty so the positional brand/links/social
  // mapping below still lines up. It renders above the footer content.
  // A page can switch the form off (page metadata `Subscribe Form: false`): it is then dropped
  // before any form code / CSS loads.
  let formBlock = fragment.querySelector('.form');
  if (formBlock && !footerFormEnabled()) {
    formBlock.remove();
    formBlock = null;
  }
  if (formBlock) {
    formBlock.remove();
    try {
      // The form block's own CSS (form.css, which @imports subscribe.css) is only
      // loaded by the EDS block loader — which we bypass here — so load it
      // explicitly, otherwise the footer form renders unstyled.
      loadCSS(`${window.hlx.codeBasePath}/blocks/form/form.css`);
      // The EDS block loader normally adds the `block` class; we bypass it, so add
      // it ourselves — the form styling is scoped to `.form.block`.
      formBlock.classList.add('block');
      const { default: decorateForm } = await import('../form/form.js');
      await decorateForm(formBlock);
    } catch (error) {
      // eslint-disable-next-line no-console
      console.error('Footer form decoration failed', error);
    }
  }

  // Fragment sections in order: 0 brand(logo) | 1 footer links | 2 social icons
  // (ignoring any section that only held the form, detached above).
  const sections = [...fragment.querySelectorAll(':scope > div')]
    .filter((s) => s.children.length > 0);
  const [brandSrc, linksSrc, socialSrc] = sections;

  // --- Brand / logo ---
  const brand = document.createElement('div');
  brand.className = 'footer-brand';
  if (brandSrc) while (brandSrc.firstChild) brand.append(brandSrc.firstChild);

  // --- Bottom row: links (left) + social (right) ---
  const row = document.createElement('div');
  row.className = 'footer-row';

  const links = document.createElement('nav');
  links.className = 'footer-links';
  links.setAttribute('aria-label', 'Footer links');
  if (linksSrc) while (linksSrc.firstChild) links.append(linksSrc.firstChild);

  const social = document.createElement('nav');
  social.className = 'footer-social';
  social.setAttribute('aria-label', 'Social media links');
  if (socialSrc) while (socialSrc.firstChild) social.append(socialSrc.firstChild);
  // label social links from their icon alt text for accessibility
  social.querySelectorAll('a').forEach((a) => {
    const img = a.querySelector('img');
    if (img && img.alt && !a.getAttribute('aria-label')) a.setAttribute('aria-label', img.alt);
  });

  row.append(links, social);

  // If a form was authored into the footer, render it above the brand/links row.
  if (formBlock) {
    const formWrap = document.createElement('div');
    formWrap.className = 'footer-form';
    formWrap.append(formBlock);
    footer.append(formWrap);
  }

  footer.append(brand, row);

  // must run AFTER the links are in the tree — mirrors the source, where every
  // footer link opens in a new tab except the internal Program Terms link.
  decorateExternalLinks(footer);

  block.append(footer);
}
