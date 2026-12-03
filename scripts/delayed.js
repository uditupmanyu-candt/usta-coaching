// Delayed functionality — runs well after LCP, with no impact on page performance.
// Load things that can safely wait here (third-party martech, chat widgets, etc.).

import loadChat from '../widgets/usta-coach-care/chat.js';
import { getUserContext } from './user-context.js';

// Zendesk support chat (bottom-left launcher) — third-party martech, loaded late
// so it never blocks LCP. Mirrors the source site's widget.
loadChat();

/**
 * Safe Play Approved pop-up on every page (source v-safe-play-approved-modal): signed in, Safe
 * Play APPROVED, no active membership, not closed in the last 7 days. Its Join opens the Join
 * wizard (#join). Wording: the site-messages sheet. Nothing is loaded for anyone else.
 */
async function safePlayApproved() {
  const { values } = await getUserContext();
  if (!values.userIsSignedIn || !values.userIsSafePlayApproved || values.userIsMember) return;
  const [{ getSiteMessages }, { openSafePlayApproved }] = await Promise.all([
    import('./membership.js'),
    import('../blocks/form/safe-play.js'),
  ]);
  const html = (await getSiteMessages()).safePlayApproved;
  if (html) openSafePlayApproved(html);
}

safePlayApproved();
