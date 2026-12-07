/** ***********************************************************************
 * ADOBE CONFIDENTIAL
 * ___________________
 *
 * Copyright 2024 Adobe
 * All Rights Reserved.
 *
 * NOTICE: All information contained herein is, and remains
 * the property of Adobe and its suppliers, if any. The intellectual
 * and technical concepts contained herein are proprietary to Adobe
 * and its suppliers and are protected by all applicable intellectual
 * property laws, including trade secret and copyright laws.
 * Dissemination of this information or reproduction of this material
 * is strictly forbidden unless prior written permission is obtained
 * from Adobe.

 * Adobe permits you to use and modify this file solely in accordance with
 * the terms of the Adobe license agreement accompanying it.
 ************************************************************************ */
/* eslint-disable max-classes-per-file */
import Formula from './parser/Formula.js';
import transformRule from './RuleCompiler.js';
import * as customFunctions from '../functions.js';

function stripTags(input, allowd) {
  const allowed = ((`${allowd || ''}`)
    .toLowerCase()
    .match(/<[a-z][a-z0-9]*>/g) || [])
    .join(''); // making sure the allowed arg is a string containing only tags in lowercase (<a><b><c>)
  const tags = /<\/?([a-z][a-z0-9]*)\b[^>]*>/gi;
  const comments = /<!--[\s\S]*?-->/gi;
  return input.replace(comments, '')
    .replace(tags, ($0, $1) => (allowed.indexOf(`<${$1.toLowerCase()}>`) > -1 ? $0 : ''));
}

export function sanitizeHTML(input) {
  return stripTags(input, '<a>');
}

function coerceValue(val) {
  if (val === 'true') return true;
  if (val === 'false') return false;
  return val;
}

const isFieldset = (e) => e.tagName === 'FIELDSET';

const isRepeatableFieldset = (e) => isFieldset(e) && e.getAttribute('data-repeatable') === 'true';

const isDataElement = (element) => element.tagName !== 'BUTTON' && !isFieldset(element) && element.name;

function getValue(fe) {
  if (fe.type === 'checkbox' || fe.type === 'radio') {
    if (fe.checked) return coerceValue(fe.value);
  } else if (fe.tagName === 'OUTPUT') {
    return fe.dataset.value;
  } else if (fe.name) {
    return coerceValue(fe.value);
  }
  return undefined;
}

function constructData(elements) {
  const payload = {};
  elements.filter(isDataElement)
    .forEach((fe) => {
      payload[fe.name] = getValue(fe);
    });
  return payload;
}

function getFieldsetPayload(form, fieldsetName) {
  let fieldsets = form.elements[fieldsetName];
  if (!(fieldsets instanceof NodeList)) {
    fieldsets = [fieldsets];
  }
  const payload = {};
  fieldsets.forEach((fe, i) => {
    [...fe.elements].filter(isDataElement).forEach((e) => {
      payload[e.name] = payload[e.name] || [];
      payload[e.name][i] = getValue(e);
    });
  });
  return payload;
}

function constructPayload(form) {
  const elements = [...form.elements];
  const payload = constructData(elements);
  const fieldsetNames = [...elements.filter(isRepeatableFieldset)
    .reduce((names, x) => {
      names.add(x.name);
      return names;
    }, new Set())];
  return fieldsetNames.reduce((currPayload, x) => {
    const fieldsetPayload = getFieldsetPayload(form, x);
    return {
      ...currPayload,
      ...fieldsetPayload,
    };
  }, payload);
}

/**
 * Project fix (2026-12-01): a field hidden by a rule (or `Visible: false`) keeps its controls in
 * the form, so a hidden REQUIRED field blocked the submit and hidden values were submitted.
 * Hidden → its controls are disabled (no validation, not in the payload); shown again → only the
 * controls this function disabled are re-enabled (author-disabled fields stay disabled).
 * @param {HTMLElement} wrapper the field wrapper / fieldset
 * @param {boolean} hidden
 */
function setHiddenControlsDisabled(wrapper, hidden) {
  const controls = wrapper.matches('input, select, textarea')
    ? [wrapper] : [...wrapper.querySelectorAll('input, select, textarea')];
  controls.forEach((control) => {
    if (hidden && !control.disabled) {
      control.disabled = true;
      control.dataset.ruleDisabled = 'true';
    } else if (!hidden && control.dataset.ruleDisabled
      // a field inside the shown group that is still hidden by its own rule stays off
      && !control.closest('[data-visible="false"]')) {
      control.disabled = false;
      delete control.dataset.ruleDisabled;
    }
  });
}

/**
 * Project fix (2026-12-04, source FG-20 `v-form-conditional-block`): a block that a rule HIDES
 * after it was shown loses its values (text emptied, choices unticked), so they don't come back
 * when it is shown again and can't be sent. Only a shown → hidden change clears (the first
 * evaluation on load and blocks that start hidden keep their values / defaults); wizard steps
 * (twin questions share answers), hidden rows (API rows, search ids, user values) and
 * read-only fields are left alone.
 * @param {HTMLElement} wrapper
 */
function clearHiddenBlock(wrapper) {
  if (wrapper.matches('.wizard-step')) return;
  const controls = wrapper.matches('input, select, textarea')
    ? [wrapper] : [...wrapper.querySelectorAll('input, select, textarea')];
  controls.forEach((control) => {
    if (control.type === 'hidden' || control.readOnly || control.dataset.userContext
      || control.closest('.wizard-step') !== wrapper.closest('.wizard-step')) return;
    let changed = false;
    if (control.type === 'checkbox' || control.type === 'radio') {
      changed = control.checked;
      control.checked = false;
    } else if (control.type !== 'file' && control.value !== '') {
      changed = true;
      control.value = '';
    }
    if (changed) control.dispatchEvent(new Event('change', { bubbles: true }));
  });
}

function registerFunctions(functions) {
  const functionsMap = {};
  Object.entries(functions).forEach(([name, funcDef]) => {
    let finalFunction = funcDef;
    if (typeof funcDef === 'function') {
      finalFunction = {
        _func: (args, data) => funcDef(...args, data),
        _signature: [],
      };
    }

    if (!Object.prototype.hasOwnProperty.call(finalFunction, '_func')) {
      console.warn(`Unable to register function with name ${name}.`);
    } else {
      functionsMap[name?.toLowerCase()] = finalFunction;
    }
  });
  return functionsMap;
}

export default class RuleEngine {
  rulesOrder = {};

  constructor(formRules, fieldIdMap, formTag) {
    this.formTag = formTag;
    this.data = constructPayload(formTag);
    this.formula = new Formula(registerFunctions(customFunctions));
    const newRules = formRules.map(([fieldId, fieldRules]) => [
      fieldId,
      fieldRules.map((rule) => transformRule(rule, fieldIdMap, this.formula)),
    ]);

    this.formRules = Object.fromEntries(newRules);
    this.dependencyTree = newRules.reduce((fields, [fieldId, rules]) => {
      fields[fieldId] = fields[fieldId] || { deps: {} };
      rules.forEach(({ prop, deps }) => {
        deps.forEach((dep) => {
          fields[dep] = fields[dep] || { deps: {} };
          fields[dep].deps[prop] = fields[dep].deps[prop] || [];
          fields[dep].deps[prop].push(fieldId);
        });
      });
      return fields;
    }, {});
  }

  listRules(fieldId) {
    const arr = {};
    let index = 0;
    const stack = [fieldId];
    do {
      const el = stack.pop();
      arr[el] = index;
      index += 1;
      if (this.dependencyTree[el]?.deps.value) {
        stack.push(...this.dependencyTree[el].deps.value);
      }
      // eslint-disable-next-line no-loop-func
      ['visible'].forEach((prop) => {
        this.dependencyTree[el]?.deps[prop]?.forEach((field) => {
          arr[field] = index;
          index += 1;
        });
      });
      // @todo add label deps as well.
    } while (stack.length > 0);
    return Object.entries(arr).sort((a, b) => a[1] - b[1]).map((_) => _[0]).slice(1);
  }

  valueUpdate(fieldId, value) {
    const element = this.formTag.querySelector(`#${fieldId}`);
    if (!(element instanceof NodeList)) {
      this.data[element.name] = coerceValue(value);
      if (element.tagName === 'OUTPUT') {
        element.value = value;
        element.dataset.value = value;
      } else {
        element.value = value;
      }
      if (element.type === 'range') {
        element.dispatchEvent(new CustomEvent('input', { bubbles: false }));
      }
    }
  }

  // eslint-disable-next-line class-methods-use-this
  visibleUpdate(fieldId, value) {
    const element = this.formTag.querySelector(`#${fieldId}`);
    let wrapper = element;
    if (!isFieldset(element)) {
      wrapper = element.closest('.field-wrapper');
    }
    const wasShown = wrapper.dataset.visible === 'true';
    wrapper.dataset.visible = value;
    if (value === false && wasShown) clearHiddenBlock(wrapper);
    setHiddenControlsDisabled(wrapper, value === false);
  }

  setData(field) {
    const fieldName = field.name;
    if (field.type === 'checkbox') {
      this.data[fieldName] = field.checked ? coerceValue(field.value) : undefined;
    } else {
      // a typed value counts as the visitor sees it: spaces only = empty (source trims)
      const value = typeof field.value === 'string' && field.matches?.('input[type="text"], input:not([type]), textarea')
        ? field.value.trim() : field.value;
      this.data[fieldName] = coerceValue(value);
    }
  }

  applyRules(rules) {
    rules.forEach((fId) => {
      this.formRules[fId]?.forEach((rule) => {
        const newValue = this.formula.evaluate(rule.ast, this.data);
        const handler = this[`${rule.prop}Update`];
        if (handler instanceof Function) {
          handler.apply(this, [fId, newValue]);
        }
      });
    });
  }

  getRules(id) {
    if (!this.rulesOrder[id]) {
      this.rulesOrder[id] = this.listRules(id);
    }
    return this.rulesOrder[id];
  }

  /**
   * Project fix (2026-12-01): rules that depend on a radio / checkbox GROUP never ran — the
   * inputs carry per-option ids and `${groupId}_${name}` names, while a rule's dependency is
   * the group's id (`=D5` cell formulas) or its sheet Name (`coachStatus = "…"`). Rules that
   * name a plain field (`firstName`) missed too, as ids are lower-cased. Stores the group's
   * value under its sheet Name (checkbox groups: comma-separated, like the submit payload)
   * and returns the rules depending on the group / field by id or by name.
   * @param {HTMLInputElement} field
   * @returns {string[]}
   */
  groupAndNameRules(field) {
    const group = field.closest('.radio-group-wrapper, .checkbox-group-wrapper');
    if (group?.name) {
      const checked = [...group.querySelectorAll('input:checked')].map((input) => input.value);
      this.data[group.name] = field.type === 'radio' ? coerceValue(checked[0]) : checked.join(',');
      return [...this.getRules(group.dataset.id), ...this.getRules(group.name)];
    }
    return field.name && field.name !== field.id ? this.getRules(field.name) : [];
  }

  /**
   * Project (2026-12-01): set values that don't come from a visitor change — the user context
   * (`userState`, `userPackage`…, scripts/user-context.js) — and run the rules that depend on them.
   * Only those rules run, so rules about form answers keep their initial state until answered.
   * @param {Record<string, string|boolean>} values sheet Name → value
   */
  setValues(values) {
    const rules = Object.entries(values).flatMap(([name, value]) => {
      this.data[name] = coerceValue(String(value));
      return this.getRules(name);
    });
    this.applyRules([...new Set(rules)]);
  }

  enable() {
    // fields hidden from the start (sheet `Visible: false`) are off until a rule shows them
    this.formTag.querySelectorAll('[data-visible="false"]')
      .forEach((wrapper) => setHiddenControlsDisabled(wrapper, true));
    const onChange = (e) => {
      const field = e.target;
      const valid = e.target.checkValidity();
      if (valid) {
        let fieldId = field.id;
        let rules = [];
        const fieldset = field.closest('fieldset');
        if (fieldset && fieldset.getAttribute('data-repeatable') === 'true') {
          this.data = {
            ...this.data,
            ...getFieldsetPayload(this.formTag, fieldset.name),
          };
          fieldId = field.name;
        } else {
          this.setData(field);
        }
        if (field.type === 'radio') {
          const radios = this.formTag.elements[field.name];
          if (radios instanceof NodeList) {
            rules = [...radios].flatMap((f) => this.getRules(f.id));
          } else {
            rules = this.getRules(radios.id);
          }
        } else {
          rules = this.getRules(fieldId);
        }
        rules = [...rules, ...this.groupAndNameRules(field)];
        this.applyRules([...new Set(rules)]);
      }
    };
    this.formTag.addEventListener('change', onChange);
    // a field with Style `live-rules`: its rules run while typing too (source: the onboarding
    // Baseline credit note shows as the number is typed, QO-16)
    this.formTag.addEventListener('input', (e) => {
      if (e.isTrusted && e.target.closest?.('.live-rules')) onChange(e);
    });

    // this.formTag.addEventListener('item:add', (e) => {
    //   const fieldsetName = e.detail.item.name;
    //   let fieldset = this.formTag.elements[fieldsetName];
    //   if (fieldset instanceof RadioNodeList) {
    //     fieldset = fieldset.item(0);
    //   }
    //   this.data = {
    //     ...this.data,
    //     ...getFieldsetPayload(this.formTag, fieldsetName),
    //   };
    //   const rules = [...fieldset.elements].map((fd) => this.getRules(fd.name)).flat();
    //   this.applyRules(rules);
    // });

    // this.formTag.addEventListener('item:remove', (e) => {
    //   const fieldsetName = e.detail.item.name;
    //   let fieldset = this.formTag.elements[fieldsetName];
    //   if (fieldset instanceof RadioNodeList) {
    //     fieldset = fieldset.item(0);
    //   }
    //   this.data = {
    //     ...this.data,
    //     ...getFieldsetPayload(this.formTag, fieldsetName),
    //   };
    //   const rules = [...fieldset.elements].map((fd) => this.getRules(fd.name)).flat();
    //   this.applyRules(rules);
    // });
  }
}
