/**
 * "Leave out by user": before a sheet form is drawn, every Visible Expression that depends ONLY
 * on the visitor's segment (hidden `user…` rows filled from scripts/user-context.js) and on fixed
 * hidden rows (e.g. `signInParked` = yes) is worked out once:
 * - false → the field / group / wizard step and everything inside it is left out of the page
 *   (never rendered, never prefilled, never submitted) — like the source, which removes what a
 *   user may not use (Vue v-if, conditional containers `data-remove-from-dom`);
 * - true → it is simply shown (the rule is dropped).
 * Rules that also read the visitor's own answers (e.g. `coachType = "SCHOOL_COACH"`) stay live and
 * show / hide while the visitor fills the form. Forms without `user…` rows are untouched.
 */
import Formula from './rules-doc/parser/Formula.js';

const isUserRow = (item) => item.fieldType === 'hidden' && /^user[A-Z]/.test(item.name || '');

function walk(items, visit, parent = null) {
  (items || []).forEach((item) => {
    visit(item, parent);
    walk(item.items, visit, item);
  });
}

/** names of the fields an expression reads (json-formula AST `Field` nodes) */
function fieldNames(node, names = new Set()) {
  if (!node || typeof node !== 'object') return names;
  if (node.type === 'Field' && node.name) names.add(node.name);
  (node.children || []).forEach((child) => fieldNames(child, names));
  return names;
}

/**
 * Prune a transformed sheet form definition for the current visitor.
 * @param {object} def the form definition from transform.js (items tree + properties.rules)
 * @returns {Promise<object>} the same definition, pruned
 */
export default async function pruneForUser(def) {
  const all = [];
  walk(def.items, (item) => all.push(item));
  if (!all.some(isUserRow)) return def;

  const { getUserContext } = await import('../../scripts/user-context.js');
  const { values } = await getUserContext();
  const ruleList = def.properties?.rules?.rules || [];
  const ruled = new Set(ruleList.map(([id]) => id));

  // the values known before rendering: the segment + hidden rows with a fixed value and no rule
  const known = {};
  all.forEach((item) => {
    if (item.fieldType !== 'hidden' || !item.name || item.name.includes('.')) return;
    if (isUserRow(item)) {
      if (item.name in values) known[item.name] = values[item.name];
    } else if (!ruled.has(item.id) && item.value !== '') {
      known[item.name] = item.value;
    }
  });

  const formula = new Formula({});
  const knownOnly = (node) => {
    const names = [...fieldNames(node)];
    return names.length > 0 && names.every((name) => name in known);
  };
  // true / false when the segment alone decides, undefined when the visitor's answers matter:
  // a whole rule on known values, an and(…) with a known part that is false, an or(…) with a
  // known part that is true (e.g. and(not(userIsMember = true()), coachType = "SCHOOL_COACH"))
  const decide = (ast) => {
    if (knownOnly(ast)) return !!formula.evaluate(ast, known);
    if (ast.type === 'Function' && ast.name === 'not' && ast.children?.length === 1) {
      const inner = decide(ast.children[0]);
      return inner === undefined ? undefined : !inner;
    }
    if (ast.type === 'Function' && ['and', 'or'].includes(ast.name)) {
      const parts = ast.children.filter(knownOnly).map((child) => !!formula.evaluate(child, known));
      if (ast.name === 'and' && parts.includes(false)) return false;
      if (ast.name === 'or' && parts.includes(true)) return true;
    }
    return undefined;
  };
  const byId = new Map(all.map((item) => [item.id, item]));
  const removed = new Set();
  const kept = [];
  ruleList.forEach(([id, rules]) => {
    const rest = rules.filter((rule) => {
      if (rule.prop !== 'visible' || rule.expression.startsWith('=')) return true;
      let ast;
      try {
        ast = formula.compile(rule.expression);
      } catch {
        return true; // the rule engine reports it
      }
      const decided = decide(ast);
      if (decided === undefined) return true; // depends on the visitor's answers: stays live
      if (decided) byId.get(id).visible = true;
      else removed.add(id);
      return false;
    });
    if (rest.length) kept.push([id, rest]);
  });
  if (!removed.size) {
    def.properties.rules.rules = kept;
    return def;
  }

  // drop the removed items with everything inside them, and their rules
  const gone = new Set();
  const prune = (items) => (items || []).filter((item) => {
    if (removed.has(item.id)) {
      walk([item], (child) => gone.add(child.id));
      return false;
    }
    if (item.items) item.items = prune(item.items);
    return true;
  });
  def.items = prune(def.items);
  def.properties.rules.rules = kept.filter(([id]) => !gone.has(id));
  return def;
}
