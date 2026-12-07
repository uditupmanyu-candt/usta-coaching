/**
 * Section Metadata `Show When`: keep a section only for the visitors it is meant for — the
 * source's conditional containers with `data-remove-from-dom` (e.g. the My Schools "USTA COACHING
 * PACKAGE REQUIRED" gates and the School Partner states). A section whose condition is false is
 * removed before its blocks load, so nothing inside it renders or calls an API (source
 * `data-prevent-vue-if-hidden`).
 *
 * The condition reads the visitor's segment values (scripts/user-context.js: `userState`,
 * `userHasAccess`, `userIsSchoolPartner`…):
 *   condition   = alternative { " or " alternative }
 *   alternative = test { ( " and " | "," ) test }
 *   test        = [ "not " ] name [ ( "=" | "<>" | "!=" ) value ]
 * A bare name is true when the value is true or a non-empty string. Values compare as text
 * (quotes optional). An unknown name is false. Examples:
 *   userState = lapsed
 *   userHasAccess or not userIsSignedIn
 *   userIsSchoolPartner and not userHasReceivedInvitations
 */

const unquote = (s) => s.trim().replace(/^(["'])(.*)\1$/, '$2');

function test(expression, values) {
  let text = expression.trim();
  let negate = false;
  if (/^not\s+/i.test(text)) {
    negate = true;
    text = text.replace(/^not\s+/i, '');
  }
  const match = text.match(/^([\w-]+)\s*(=|<>|!=)\s*(.+)$/);
  let result;
  if (match) {
    const [, name, op, raw] = match;
    const value = name in values ? String(values[name]) : undefined;
    const equal = value !== undefined && value.toLowerCase() === unquote(raw).toLowerCase();
    result = op === '=' ? equal : value !== undefined && !equal;
  } else {
    const value = values[text];
    result = value === true || (typeof value === 'string' && value !== '' && value !== 'false');
  }
  return negate ? !result : result;
}

/**
 * @param {string} condition the Show When text
 * @param {Record<string, any>} values the user context values
 * @returns {boolean}
 */
export function showWhen(condition, values) {
  return condition.split(/\s+or\s+/i).some((alternative) => alternative
    .split(/\s+and\s+|,/i)
    .filter((part) => part.trim())
    .every((part) => test(part, values)));
}

/**
 * Remove the sections of `main` whose Show When is false. No-op (no user lookup) when no
 * section has one.
 * @param {Element} main
 */
export default async function applyShowWhen(main) {
  const sections = [...main.querySelectorAll(':scope > [data-show-when]')];
  if (!sections.length) return;
  const { getUserContext } = await import('./user-context.js');
  const { values } = await getUserContext();
  sections.forEach((section) => {
    if (!showWhen(section.dataset.showWhen, values)) section.remove();
  });
}
