/*
 * course-filter — user-facing strings for the signed-in card states.
 *
 * The built-in English and Spanish text below (copied from the source site's own
 * table) is what the block shows. The catalog sheet's optional `labels` tab
 * (key | English | Spanish) overrides it cell by cell, so wording can be changed in
 * DA without a code change; a missing tab, row or blank cell keeps the built-in
 * text, so a label is never empty. The column is chosen by the course's LMS
 * `language` (unknown language -> English). `{name}` is replaced with the
 * course/badge the user must complete first (the course row's courseNameForLocker,
 * or the `lockerNameDefault` string).
 */

const LANGUAGES = ['English', 'Spanish'];

export const LABEL_ROWS = [
  {
    key: 'completeSafePlay',
    English: 'Complete Safe Play to Access',
    Spanish: 'Completa Safe Play para obtener acceso',
  },
  {
    key: 'completeConstraint',
    English: 'Complete the {name} to Access',
    Spanish: 'Completa {name} para obtener acceso',
  },
  {
    key: 'upgradeToRallyPackage',
    English: 'Upgrade to a Rally Package to Access',
    Spanish: 'Actualiza al Paquete Rally para obtener acceso',
  },
  {
    key: 'completeSafePlayAndConstraint',
    English: 'Complete Safe Play and the {name} to Access',
    Spanish: 'Completa Safe Play y la {name} para obtener acceso',
  },
  {
    key: 'completeConstraintAndRally',
    English: 'Complete the {name} and upgrade to a Rally Package to Access',
    Spanish: 'Completa la {name} y actualiza al Paquete Rally para obtener acceso',
  },
  {
    key: 'completeSafePlayAndRally',
    English: 'Complete Safe Play and upgrade to a Rally Package to Access',
    Spanish: 'Completa Safe Play y actualiza al Paquete Rally para obtener acceso',
  },
  {
    key: 'completeAll',
    English: 'Complete Safe Play, the {name} and upgrade to a Rally Package to Access',
    Spanish: 'Completa Safe Play, la {name} y actualiza al Paquete Rally para obtener acceso',
  },
  {
    key: 'lockerNameDefault',
    English: 'Development Coach Badge',
    Spanish: 'Development Coach Badge',
  },
  { key: 'startCourse', English: 'Start Course', Spanish: 'Iniciar curso' },
  { key: 'continueCourse', English: 'Continue Course', Spanish: 'Continuar con el curso' },
  { key: 'reviewContent', English: 'Review Content', Spanish: 'Revisar contenido' },
  { key: 'courseCompleted', English: 'Course Completed', Spanish: 'Curso completado' },
  { key: 'inProgress', English: 'In progress', Spanish: 'En curso' },
  { key: 'notStarted', English: 'Not started', Spanish: 'No iniciado' },
];

const defaults = Object.fromEntries(LANGUAGES.map((lang) => [
  lang, Object.fromEntries(LABEL_ROWS.map((row) => [row.key, row[lang]])),
]));

let current = defaults;

/** Applies the sheet's `labels` rows over the built-in text (call once, before rendering). */
export function setLabels(rows = []) {
  current = Object.fromEntries(LANGUAGES.map((lang) => [lang, { ...defaults[lang] }]));
  rows.forEach((row) => {
    if (!row || !row.key) return;
    LANGUAGES.forEach((lang) => {
      const text = String(row[lang] || '').trim();
      if (text) current[lang][String(row.key).trim()] = text;
    });
  });
}

/**
 * Text for a key in the course's language. `{name}` is filled with `name`, or
 * with the `lockerNameDefault` string when no name is given.
 */
export function label(key, language, name = '') {
  const lang = current[language] ? language : 'English';
  const text = current[lang][key] || defaults.English[key] || '';
  return text.replace('{name}', name || current[lang].lockerNameDefault || '');
}
