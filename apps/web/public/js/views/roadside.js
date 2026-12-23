import { html } from '../html.js';
import { store } from '../store.js';
import { api } from '../api.js';
import { t, when } from '../i18n.js';
import { icon } from '../visuals.js';
import { fail, confirmBox } from '../ui.js';
import { helpRows } from '../components.js';
export function roadside({ reload, ready }) {
  const call = (n, label) => html`<a href="tel:${n}"><b>${icon('phone')}${n}</b>${label}</a>`;
  return {
    title: t.stuckTitle,
    body: html`<div class="wrap split"><div><section class="help"><h1>${t.stuckTitle}</h1><p>${t.danger}</p><div class="calls">${call(140, t.redCross)}${call(125, t.civil)}${call(112, t.police)}${call(175, t.fire)}</div></section><ol class="steps">${t.safe.map(s => html`<li>${s}</li>`)}</ol>
 <p class="notice">${t.pilotRoadside}</p></div><div><div data-help></div><section class="section">${helpRows()}</section><div data-history></div></div></div>`,
    mount(root) {
      const help = root.querySelector('[data-help]'),
        history = root.querySelector('[data-history]');
      let live = true;
      let people = store.people,
        tow = [],
        more;
      const show = () => {
        if (live && more) help.innerHTML = more.whoComes(people, tow).s;
      };
      import('../service-components.js')
        .then(m => {
          more = m;
          show();
        })
        .catch(() => {});
      api
        .places({ kind: 'tow', governorate: store.governorate })
        .then(r => {
          tow = r.places.slice(0, 3);
          show();
        })
        .catch(() => {});
      ready.then(() => {
        if (!live) return;
        api
          .people()
          .then(p => {
            people = p;
            show();
          })
          .catch(() => {});
        api
          .roadside()
          .then(list => {
            if (!live || !list.length) return;
            history.innerHTML =
              html`<section class="section"><h2>${t.yourRequests}</h2><ul class="rows">${list.map(r => html`<li class="entry"><div><p class="small muted">${when(r.createdAt)}</p><h3>${t.cat[r.category]}</h3><p class="muted">${t.rstate[r.state]}</p>${r.state === 'requested' ? html`<button class="textlink" type="button" data-cancel="${r.id}">${t.cancelRequest}</button>` : ''}</div></li>`)}</ul></section>`.s;
            root.querySelectorAll('[data-cancel]').forEach(b =>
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
          })
          .catch(() => {});
      });
      return () => {
        live = false;
      };
    },
  };
}
