import { errorText } from './i18n.js';
import { $ } from './ui.js';
import { fixList } from './components.js';

/**
 * One behaviour for every form: a field turns right as soon as it is right, complains only once the person has
 * moved on, and after the first press the form lists everything still missing, each item a way to its field.
 *
 * `labels` maps a field's name to its label, `check(values)` returns {errors} keyed the same way. A question with
 * several inputs has its fieldset's id for a name, and `groups` says which inputs belong to it.
 */
export function watchForm(
  form,
  { labels, check, title = undefined, onInput = _values => {}, groups = {}, read = undefined },
) {
  let tried = false; // after the first press, the list of what is left stays on screen
  const values = () => (read ? read(form) : Object.fromEntries(new FormData(form)));
  // By id: several boxes of one question share their name.
  const at = name => (name ? $('#' + name, form) : null);
  const show = (name, code) => {
    const input = at(name),
      line = $(`#${name}-e`, form);
    if (!line) return;
    line.textContent = code ? errorText({ code }) : '';
    line.hidden = !code;
    code ? input.setAttribute('aria-invalid', 'true') : input.removeAttribute('aria-invalid');
    input.closest('.field')?.classList.toggle('good', !code && !!input.value?.trim());
  };
  const list = errors => {
    // The server may add a word about an error that is not a field of this form.
    const left = Object.keys(errors).filter(k => labels[k]),
      box = $('[data-fix]', form);
    if (!box || box.dataset.left === left.join()) return; // a form of one field needs no list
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
    at(Object.keys(errors)[0])?.focus();
  };
  const recheck = (of, leaving) => {
    const name = groups[of] ?? of;
    if (!labels[name]) return;
    const { errors } = check(values()),
      input = at(name);
    if (!errors[name] || tried || (leaving && input.value?.trim())) show(name, errors[name]);
    if (tried) list(errors);
  };
  form.addEventListener('input', e => {
    onInput(values());
    recheck(e.target.name, false);
  });
  form.addEventListener('focusout', e => recheck(e.target.name, true));
  for (const name of Object.keys(labels)) if (at(name)?.value?.trim()) recheck(name, true);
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
