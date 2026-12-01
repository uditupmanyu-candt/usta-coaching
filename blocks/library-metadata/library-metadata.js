/**
 * Library-metadata block — the `name` / `description` rows that follow each
 * variant on a DA block-library page (/.da/library/blocks/*). The DA Library
 * panel reads these rows from the SOURCE document; this decoration only turns
 * the rendered key/value text into a label for the library preview: the
 * variant name as a heading, the description below it.
 *
 * Rows are matched by key (case-insensitive); either row may be missing. The
 * label is moved to the top of its section so it sits ABOVE the variant example.
 *
 * @param {Element} block the library-metadata block element
 */
export default function decorate(block) {
  const values = {};
  [...block.children].forEach((row) => {
    const [keyCell, valueCell] = row.children;
    const key = keyCell?.textContent.trim().toLowerCase();
    const value = valueCell?.textContent.trim();
    if (key && value) values[key] = value;
  });

  block.textContent = '';
  if (values.name) {
    const heading = document.createElement('h2');
    heading.className = 'library-metadata-name';
    heading.textContent = values.name;
    block.append(heading);
  }
  if (values.description) {
    const description = document.createElement('p');
    description.className = 'library-metadata-description';
    description.textContent = values.description;
    block.append(description);
  }

  if (!block.children.length) {
    block.hidden = true;
    return;
  }

  const wrapper = block.parentElement;
  const section = block.closest('.section');
  if (section && wrapper && wrapper !== section.firstElementChild) section.prepend(wrapper);
}
