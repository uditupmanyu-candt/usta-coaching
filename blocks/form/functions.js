/**
 * Get Full Name
 * @name getFullName Concats first name and last name
 * @param {string} firstname in Stringformat
 * @param {string} lastname in Stringformat
 * @return {string}
 */
function getFullName(firstname, lastname) {
  return `${firstname} ${lastname}`.trim();
}

/**
 * Custom submit function
 * @param {scope} globals
 */
function submitFormArrayToString(globals) {
  const data = globals.functions.exportData();
  Object.keys(data).forEach((key) => {
    if (Array.isArray(data[key])) {
      data[key] = data[key].join(',');
    }
  });
  globals.functions.submitForm(data, true, 'application/json');
}

/**
 * Calculate the number of days between two dates.
 * @param {*} endDate
 * @param {*} startDate
 * @returns {number} returns the number of days between two dates
 */
function days(endDate, startDate) {
  const start = typeof startDate === 'string' ? new Date(startDate) : startDate;
  const end = typeof endDate === 'string' ? new Date(endDate) : endDate;

  // return zero if dates are valid
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) {
    return 0;
  }

  const diffInMs = Math.abs(end.getTime() - start.getTime());
  return Math.floor(diffInMs / (1000 * 60 * 60 * 24));
}

/**
 * Whole years since a yyyy-mm-dd date, on the local calendar (source condition adapt `age`), e.g.
 * `age(dateOfBirth) < 18` on the date the visitor typed. -1 when there is no valid date.
 * @param {string} date
 * @returns {number}
 */
function age(date) {
  const [y, m, d] = String(date || '').split('-').map(Number);
  if (!y || !m || !d) return -1;
  const now = new Date();
  let years = now.getFullYear() - y;
  if (now.getMonth() + 1 < m || (now.getMonth() + 1 === m && now.getDate() < d)) years -= 1;
  return years;
}

/**
 * Does a checkbox group (list of values) or a text contain `value`? (source operator `contains`
 * / `arrayIncludes`), e.g. `contains(seasons, "FALL")`.
 * @param {string|string[]} list
 * @param {string} value
 * @returns {boolean}
 */
function contains(list, value) {
  if (Array.isArray(list)) return list.map(String).includes(String(value));
  return typeof list === 'string' && list.includes(String(value));
}

// eslint-disable-next-line import/prefer-default-export
export {
  getFullName, days, submitFormArrayToString, age, contains,
};
