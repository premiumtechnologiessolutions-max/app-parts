import { html } from '../html.js';
import { v } from '../service-words.js';
import { notice } from '../components.js';
import { lightCards, lightsNote } from '../light-components.js';

export const lightsPage = () => ({
  title: v.lights.title,
  body: html`<div class="wrap narrow stack">
    <h1>${v.lights.title}</h1>
    <p class="muted">${v.lights.sub}</p>
    ${notice('bad', v.lights.rule)} ${lightCards()}
    <a class="textlink" href="/roadside">${v.lights.stuck}</a>
    ${lightsNote()}
  </div>`,
  mount(root) {
    // One at a time, also where the browser does not know that details can share a name.
    const all = [...root.querySelectorAll('.light')];
    for (const d of all)
      d.addEventListener('toggle', () => d.open && all.forEach(x => x !== d && x.open && (x.open = false)));
  },
});
