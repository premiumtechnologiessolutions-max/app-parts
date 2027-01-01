import { market } from '../domain/market.mjs';
import { html } from '../html.js';
import { store } from '../store.js';
import { api } from '../api.js';
import { t, when } from '../i18n.js';
import { icon } from '../visuals.js';
import { fail, confirmBox } from '../ui.js';
import { helpRows } from '../components.js';
export async function roadside({ reload, initialized }) {
  // Emergency numbers must show even if this request fails.
  const governorate = store.governorate;
  const readyData = initialized()
    .catch(() => {})
    .then(() =>
      Promise.all([
        api.roadside().catch(() => []),
        api.people().catch(() => store.people),
        api.places({ kind: 'tow', governorate }).then(
          r => r.places.slice(0, 3),
          () => [],
        ),
        import('../service-components.js').catch(() => null),
      ]),
    );
  const call = (n, label) => html`<a href="tel:${n}"><b>${icon('phone')}${n}</b>${label}</a>`;
  return {
    title: t.stuckTitle,
    body: html`<div class="wrap split"><div><section class="help"><h1>${t.stuckTitle}</h1><p>${t.danger}</p><div class="calls">${call(market.emergency.redCross, t.redCross)}${call(market.emergency.civil, t.civil)}${call(market.emergency.police, t.police)}</div></section><ol class="steps">${t.safe.map(s => html`<li>${s}</li>`)}</ol>
</div>
 <div><p class="notice">${t.pilotRoadside}</p><div data-more></div></div></div>`,
    mount(root) {
      const box = root.querySelector('[data-more]');
      readyData.then(([list, people, tow, more]) => {
        if (!box.isConnected) return;
        box.innerHTML = html`  ${more ? more.whoComes(people, tow) : ''}
  <section class="section">${helpRows()}</section>
  ${list.length ? html`<section class="section"><h2>${t.yourRequests}</h2><ul class="rows">${list.map(r => html`<li class="entry"><div><p class="small muted">${when(r.createdAt)}</p><h3>${t.cat[r.category]}</h3><p class="muted">${t.rstate[r.state]}</p>${r.state === 'requested' ? html`<button class="textlink" type="button" data-cancel="${r.id}">${t.cancelRequest}</button>` : ''}</div></li>`)}</ul></section>` : ''}`.s;
        box.querySelectorAll('[data-cancel]').forEach(b =>
          b.addEventListener('click', async () => {
            if (await confirmBox(t.cancelRequest, t.cancelRequest)) {
              try {
                await api.cancelRoadside(b.dataset.cancel);
              } catch (x) {
                fail(x);
              }
              reload();
            }
          }),
        );
      });
    },
  };
}
