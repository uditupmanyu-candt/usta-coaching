/**
 * Zendesk Web Widget (support chat). Martech module for these rows of the `delayed` tab:
 *
 *   script.zendesk     https://static.zdassets.com/ekr/snippet.js?key=<widget key>
 *   zendesk.snippetId  id of the snippet's script tag (optional, default ze-snippet)
 *
 * Zendesk requires its snippet's <script> tag to have that id, which the
 * generic `script.*` loader does not set — so this injects the tag with that id.
 * The widget's look, placement and chat flows are configured in the Zendesk
 * account and delivered by the snippet. The loader has already waited for consent
 * when it is required.
 */
const ZENDESK_URL = /^https:\/\/static\.zdassets\.com\/ekr\/snippet\.js\?key=[\w-]+$/;
const DEFAULT_SNIPPET_ID = 'ze-snippet';

/**
 * @param {{ url: string, snippetId?: string }} settings `url` = the `script.zendesk` value,
 *   `snippetId` = the `zendesk.snippetId` value
 * @param {object} ctx loader context
 */
export default function init({ url, snippetId }, ctx) {
  if (!ZENDESK_URL.test(String(url))) {
    ctx.warn('invalid URL (expected https://static.zdassets.com/ekr/snippet.js?key=<key>) — not loaded');
    return;
  }
  const id = snippetId || DEFAULT_SNIPPET_ID;
  if (document.getElementById(id) || window.zE) return; // already on the page
  const script = document.createElement('script');
  script.id = id;
  script.src = url;
  script.async = true;
  document.head.append(script);
}
