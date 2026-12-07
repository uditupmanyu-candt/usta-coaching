/**
 * Social block — "Share This Article": a lime label above Facebook / X /
 * LinkedIn share icons (source: the news-article footer,
 * /en/home/news/usta-coaching-butch-staples-award-2026-coaches-open.html).
 *
 * Authoring model (one cell per row):
 *
 *   | social                  |   ← optional variant: `left` or `center`
 *   | Share This Article      |   ← label (any row that isn't a network name)
 *   | facebook                |   ← optional network rows, in display order;
 *   | x                       |     none authored = all three
 *   | linkedin                |
 *
 * Alignment: right by default (left-aligned on phones, like the source);
 * `left` / `center` pin it at every viewport. Share URLs are built at runtime
 * from the page's canonical URL and title, the same targets the source opens.
 * On the EDS preview / live / local hosts the shared URL is the PUBLIC page
 * (PRODUCTION_ORIGIN + path + `.html`, the address the source shares and that
 * resolves today) — never the dev host.
 *
 * Icon alt + title = "Share via <Network>", exactly as on the source (which
 * uses the same English wording on every locale). The locale's placeholder
 * `Share Via` overrides the prefix (e.g. for /es/).
 *
 * @param {Element} block The block element
 */
import { fetchPlaceholders } from '../../scripts/scripts.js';

// the site's public origin — what share links must point at from non-production hosts
const PRODUCTION_ORIGIN = 'https://www.ustacoaching.com';
// the source's icon alt/title prefix ("Share via Facebook"); placeholder `Share Via` overrides
const DEFAULT_SHARE_VIA = 'Share via';
// hosts that are never the public site: EDS preview / live and local dev
const NON_PRODUCTION_HOST = /(\.(aem|hlx)\.(page|live)|^localhost|^127\.0\.0\.1)$/i;

const NETWORKS = {
  facebook: {
    name: 'Facebook',
    href: (url) => `https://www.facebook.com/sharer/sharer.php?u=${url}`,
  },
  x: {
    name: 'X',
    href: (url, title) => `https://x.com/intent/post?text=${title}&url=${url}`,
  },
  linkedin: {
    name: 'LinkedIn',
    href: (url) => `https://www.linkedin.com/shareArticle/?url=${url}`,
  },
};
const ALIASES = { twitter: 'x' };

/**
 * @param {string} text authored cell text
 * @returns {string|null} the network key, or null when the text isn't one
 */
function networkKey(text) {
  const key = text.trim().toLowerCase();
  const resolved = ALIASES[key] || key;
  return NETWORKS[resolved] ? resolved : null;
}

/**
 * The URL to share: the canonical URL on the public site; from a preview / live /
 * local host, the same path on PRODUCTION_ORIGIN (with the source's `.html`).
 * @returns {string}
 */
function pageUrl() {
  const canonical = document.querySelector('link[rel="canonical"]')?.href;
  const url = new URL(canonical || `${window.location.origin}${window.location.pathname}`);
  const onPublicSite = !NON_PRODUCTION_HOST.test(url.hostname)
    && !NON_PRODUCTION_HOST.test(window.location.hostname);
  if (onPublicSite) return url.href;
  // the local dev server serves workspace pages under /content/
  let path = url.pathname.replace(/^\/content(?=\/)/, '');
  if (path !== '/' && !path.endsWith('/') && !/\.[a-z0-9]+$/i.test(path)) path += '.html';
  return `${PRODUCTION_ORIGIN}${path}`;
}

function pageTitle() {
  return document.querySelector('meta[property="og:title"]')?.content || document.title;
}

export default async function decorate(block) {
  const placeholders = await fetchPlaceholders();
  const shareVia = (placeholders.shareVia || '').trim() || DEFAULT_SHARE_VIA;
  const cells = [...block.children].map((row) => row.firstElementChild || row);
  const keys = [];
  let labelCell = null;
  cells.forEach((cell) => {
    const key = networkKey(cell.textContent);
    if (key) {
      if (!keys.includes(key)) keys.push(key);
    } else if (!labelCell && cell.textContent.trim()) {
      labelCell = cell;
    }
  });
  if (!keys.length) keys.push(...Object.keys(NETWORKS));

  const url = encodeURIComponent(pageUrl());
  const title = encodeURIComponent(pageTitle());

  const share = document.createElement('div');
  share.className = 'social-share';
  share.setAttribute('role', 'group');

  if (labelCell) {
    const label = document.createElement('p');
    label.className = 'social-title';
    label.textContent = labelCell.textContent.trim();
    share.setAttribute('aria-label', label.textContent);
    share.append(label);
  }

  const list = document.createElement('ul');
  list.className = 'social-icons';
  keys.forEach((key) => {
    const network = NETWORKS[key];
    const li = document.createElement('li');
    const a = document.createElement('a');
    a.className = `social-link social-${key}`;
    a.href = network.href(url, title);
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
    const label = `${shareVia} ${network.name}`;
    const img = document.createElement('img');
    img.src = `${window.hlx.codeBasePath}/icons/share-${key}.svg`;
    // the image is the link's only content, so its alt is the link's accessible name;
    // alt + title on the image, as on the source (EDS-349)
    img.alt = label;
    img.title = label;
    img.loading = 'lazy';
    a.append(img);
    li.append(a);
    list.append(li);
  });
  share.append(list);

  block.replaceChildren(share);
}
