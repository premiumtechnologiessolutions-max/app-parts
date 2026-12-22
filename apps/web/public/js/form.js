import { errorText } from './i18n.js';
import { $ } from './ui.js';
import { fixList } from './components.js';

/**
 * One behaviour for every form: a field turns right as soon as it is right, complains only once the person has
 * moved on, and after the first press the form lists everything still missing, each item a way to its field.
 *
 * `labels` maps a field's name to its label, `check(values)` returns {errors} keyed the same way.
 */
export function watchForm(form, { labels, check, title, onInput = () => {} }) {
  let tried = false; // after the first press, the list of what is left stays on screen
  const values = () => Object.fromEntries(new FormData(form));
  const show = (name, code) => {
    const input = form.elements[name],
      line = $(`#${name}-e`, form);
    if (!line) return;
    line.textContent = code ? errorText({ code }) : '';
    line.hidden = !code;
    code ? input.setAttribute('aria-invalid', 'true') : input.removeAttribute('aria-invalid');
    input.closest('.field').classList.toggle('good', !code && input.value.trim() !== '');
  };
  const list = errors => {
    const left = Object.keys(errors),
      box = $('[data-fix]', form);
    if (box.dataset.left === left.join()) return;
    box.dataset.left = left.join();
    box.innerHTML = left.length
      ? fixList(
          left.map(k => [k, labels[k]]),
          title,
        ).s
      : '';
  };
  /** Shows these errors, from here or from the server, and goes to the first. */
  const mark = errors => {
    for (const name of Object.keys(labels)) show(name, errors[name]);
    list(errors);
    form.elements[Object.keys(errors)[0]]?.focus();
  };
  const recheck = (name, leaving) => {
    if (!labels[name]) return;
    const { errors } = check(values()),
      input = form.elements[name];
    if (!errors[name] || tried || (leaving && input.value.trim())) show(name, errors[name]);
    if (tried) list(errors);
  };
  form.addEventListener('input', e => {
    onInput(values());
    recheck(e.target.name, false);
  });
  form.addEventListener('focusout', e => recheck(e.target.name, true));
  for (const name of Object.keys(labels)) if (form.elements[name]?.value.trim()) recheck(name, true);
  return {
    values,
    mark,
    /** To be asked on submit: true when nothing is missing. */
    ready() {
      const { errors } = check(values());
      tried = true;
      mark(errors);
      return !Object.keys(errors).length;
    },
  };
}
