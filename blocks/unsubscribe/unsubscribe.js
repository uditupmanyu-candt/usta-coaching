/*
 * unsubscribe — the email-lead unsubscribe page (source Vue `v-lead-unsubscribe`,
 * /en/home/settings/unsubscribe). Opened from a subscription email with
 * `?leadId=…&origin=…`: on load it unsubscribes the lead and shows the UNSUBSCRIBED state
 * (title, subtitle, a "resubscribe" button, message); the button resubscribes and shows the
 * SUBSCRIBED state (its button unsubscribes again, and so on). Any failure — or no leadId —
 * shows only the error message. Nothing shows while a request runs.
 *
 * Authoring (key | value rows, labels case-insensitive):
 *   Unsubscribed title | subtitle | button | message
 *   Subscribed title   | subtitle | button | message
 *   Error message
 *   Service            | the leads API (https), e.g. https://services.usta.com/v1/customers/subscriptions/leads
 * In the messages, "(leadId)" — in text or in a link — is replaced by the page's leadId.
 * Requests: POST {Service}/unsubscribe?leadId=&origin= · PUT {Service}/resubscribe?leadId=
 */

const LABELS = {
  'unsubscribed title': 'unsubscribedTitle',
  'unsubscribed subtitle': 'unsubscribedSubtitle',
  'unsubscribed button': 'unsubscribedButton',
  'unsubscribed message': 'unsubscribedMessage',
  'subscribed title': 'subscribedTitle',
  'subscribed subtitle': 'subscribedSubtitle',
  'subscribed button': 'subscribedButton',
  'subscribed message': 'subscribedMessage',
  'error message': 'errorMessage',
  service: 'service',
};

/** The authored rows → { key: value cell } */
function readConfig(block) {
  const config = {};
  [...block.children].forEach((row) => {
    const [label, value] = row.children;
    const key = LABELS[(label?.textContent || '').trim().toLowerCase().replace(/\s+/g, ' ')];
    if (key && value) config[key] = value;
  });
  return config;
}

/** The Service cell → a validated https base URL (no trailing slash), else null */
function serviceUrl(cell) {
  const raw = (cell?.querySelector('a')?.getAttribute('href') || cell?.textContent || '').trim();
  try {
    const url = new URL(raw);
    if (url.protocol !== 'https:') return null;
    return url.href.replace(/\/+$/, '');
  } catch (e) {
    return null;
  }
}

const LEAD_TOKEN = /\(leadId\)|%28leadId%29/gi;

/**
 * A copy of an authored rich-text cell with "(leadId)" filled in: as plain text in text
 * nodes, URL-encoded in link hrefs. Built from the authored DOM only (no HTML strings).
 */
function fillMessage(cell, leadId) {
  const frag = document.createDocumentFragment();
  if (!cell) return frag;
  const copy = cell.cloneNode(true);
  const walker = document.createTreeWalker(copy, NodeFilter.SHOW_TEXT);
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const filled = node.textContent.replace(LEAD_TOKEN, leadId);
    if (filled !== node.textContent) node.textContent = filled;
  }
  copy.querySelectorAll('a[href]').forEach((a) => {
    a.setAttribute('href', a.getAttribute('href').replace(LEAD_TOKEN, encodeURIComponent(leadId)));
  });
  // a bare text cell becomes one paragraph
  if (![...copy.children].some((c) => /^(P|UL|OL|DIV|H[1-6])$/.test(c.tagName))) {
    const p = document.createElement('p');
    p.append(...copy.childNodes);
    frag.append(p);
  } else frag.append(...copy.childNodes);
  return frag;
}

const text = (cell) => (cell?.textContent || '').trim();

export default function decorate(block) {
  const config = readConfig(block);
  const params = new URLSearchParams(window.location.search);
  const leadId = (params.get('leadId') || '').trim();
  const origin = (params.get('origin') || '').trim();
  const service = serviceUrl(config.service);

  // the state view (title, panel with subtitle + button, message) and the error message
  const view = document.createElement('div');
  view.className = 'unsubscribe-view';
  view.hidden = true;
  const titleWrap = document.createElement('div');
  titleWrap.className = 'unsubscribe-title-wrapper';
  const title = document.createElement('h1');
  title.className = 'unsubscribe-title';
  titleWrap.append(title);
  const content = document.createElement('div');
  content.className = 'unsubscribe-content';
  const subtitle = document.createElement('p');
  subtitle.className = 'unsubscribe-subtitle';
  const buttonWrap = document.createElement('div');
  buttonWrap.className = 'unsubscribe-button-wrapper';
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'unsubscribe-button';
  buttonWrap.append(button);
  content.append(subtitle, buttonWrap);
  const footer = document.createElement('div');
  footer.className = 'unsubscribe-footer';
  view.append(titleWrap, content, footer);

  const error = document.createElement('div');
  error.className = 'unsubscribe-error';
  error.hidden = true;
  error.append(fillMessage(config.errorMessage, leadId));

  // announces each new state to screen readers
  const status = document.createElement('p');
  status.className = 'unsubscribe-status';
  status.setAttribute('role', 'status');
  status.setAttribute('aria-live', 'polite');

  block.replaceChildren(view, error, status);

  // the announcement is cleared again after a moment, so reading mode doesn't meet the same
  // text twice (the visible state stays)
  let clearTimer;
  const announce = (message) => {
    status.textContent = message;
    clearTimeout(clearTimer);
    clearTimer = setTimeout(() => { status.textContent = ''; }, 3000);
  };

  let subscribed = true; // the lead's state before the next request (the page opens subscribed)

  const showState = () => {
    const prefix = subscribed ? 'subscribed' : 'unsubscribed';
    title.textContent = text(config[`${prefix}Title`]);
    subtitle.textContent = text(config[`${prefix}Subtitle`]);
    button.textContent = text(config[`${prefix}Button`]);
    footer.replaceChildren(fillMessage(config[`${prefix}Message`], leadId));
    error.hidden = true;
    view.hidden = false;
    announce(`${title.textContent}. ${subtitle.textContent}`);
  };

  const showError = () => {
    view.hidden = true;
    error.hidden = false;
    announce(error.textContent.trim());
  };

  // POST unsubscribe (with origin) while subscribed, PUT resubscribe otherwise. The button
  // stays enabled (a disabled button would drop keyboard focus); a busy flag ignores repeats.
  let busy = false;
  const request = async () => {
    if (busy) return;
    if (!leadId || !service) { showError(); return; }
    const query = new URLSearchParams({ leadId });
    if (subscribed && origin) query.set('origin', origin);
    const url = `${service}/${subscribed ? 'unsubscribe' : 'resubscribe'}?${query}`;
    busy = true;
    button.setAttribute('aria-busy', 'true');
    try {
      const res = await fetch(url, {
        method: subscribed ? 'POST' : 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: '{}',
      });
      if (res.status !== 200) throw new Error(`HTTP ${res.status}`);
      subscribed = !subscribed;
      showState();
    } catch (e) {
      showError();
    } finally {
      busy = false;
      button.removeAttribute('aria-busy');
    }
  };

  button.addEventListener('click', request);
  request();
}
