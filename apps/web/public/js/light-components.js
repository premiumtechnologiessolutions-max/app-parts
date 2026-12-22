// The warning lights of a dashboard: what each one means and what to do.
import { html } from './html.js';
import { store } from './store.js';
import { t } from './i18n.js';
import { v } from './service-words.js';
import { warningIcon } from './warning-icons.js';
import { services } from './domain/services.mjs';
import { acts, lights, lightsSource } from './domain/warning-lights.mjs';

/** One warning light: closed it is the light, open it says what to do. */
export const lightCard = key => {
  const l = lights[key],
    [name, says, todo] = l[store.lang];
  return html`<details class="light ${l.colour}" name="light">
    <summary>
      ${warningIcon(key)}<span
        ><b>${name}</b><small>${v.lights.colour[l.colour]}${t.comma}${v.lights.act[l.act]}</small></span
      >
    </summary>
    <div class="stack">
      <p><strong>${v.lights.todo}</strong><br />${todo}</p>
      <p><strong>${v.lights.says}</strong><br />${says}</p>
      <div class="actions">
        <a class="btn sm ${l.act === 'stop' ? '' : 'plain'}" href="/services?kind=${l.service}">${v.lights.who(services[l.service][store.lang])}</a>${l.kind ? html`<a class="textlink" href="/parts?kind=${l.kind}">${v.lights.part}</a>` : ''}
      </div>
    </div>
  </details>`;
};
export const lightCards = () =>
  html`<div class="lightlist">
    ${acts.flatMap(act => Object.keys(lights).filter(k => lights[k].act === act)).map(lightCard)}
  </div>`;
export const lightsNote = () =>
  html`<p class="small muted">
    ${v.lights.source(lightsSource.reviewedBy)}
    ${lightsSource.sources.map(([name, url], i) => html`${i ? t.comma : ''}<a href="${url}" target="_blank" rel="noopener">${name}</a>`)}
  </p>`;
