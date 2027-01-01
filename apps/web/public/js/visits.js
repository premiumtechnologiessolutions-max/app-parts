import { html } from './html.js';
import { api } from './api.js';
import { store } from './store.js';
import { services } from './domain/services.mjs';
import { market } from './domain/market.mjs';
import { v } from './service-words.js';
import { pick } from './i18n.js';
import { busy, toast, fail, confirmBox } from './ui.js';
const today = () => new Date().toLocaleDateString('en-CA', { timeZone: market.zone });
const when = x =>
  new Date(x.startsAt).toLocaleString(store.lang === 'ar' ? 'ar-LB' : 'en-GB', {
    dateStyle: 'medium',
    timeStyle: 'short',
    timeZone: market.zone,
  });
const action = (x, state, label) =>
  html`<button type="button" class="btn plain sm" data-slot-id="${x.id}" data-visit="${state}" ${x.canRelease ? html`data-release` : ''}>${label}</button>`;
const slotRows = openings =>
  openings.map(
    x =>
      html`<li class="stack"><b>${pick(services[x.kind])} · ${when(x)}</b>${action(x, 'requested', v.visits.request)}</li>`,
  );
export function openSlots(p) {
  const w = v.visits;
  return p.openings?.length
    ? html`<details><summary class="textlink">${w.slots}</summary><p class="small muted">${w.note}</p>
 <ul class="rows" data-openings>${slotRows(p.openings)}</ul>
 ${p.moreOpenings ? html`<button type="button" class="btn plain sm" data-more-slots="${p.id}" data-after="${p.openings.at(-1).id}">${w.moreSlots}</button><p class="small muted" role="status"></p>` : ''}</details>`
    : '';
}
function row(x, staff) {
  const w = v.visits;
  return html`<li class="stack" data-visit-state="${x.state}"><b>${staff ? '' : x.name} ${pick(services[x.kind])} · ${when(x)}</b><p>${w[x.state]}</p>
 ${staff && x.state === 'requested' ? html`${action(x, 'accepted', w.accept)}${action(x, 'declined', w.decline)}` : ''}
 ${staff && x.state === 'accepted' && Date.parse(x.startsAt) <= Date.now() ? action(x, 'completed', w.finish) : ''}
 ${x.state === 'accepted' || (staff ? x.state === 'available' : x.state === 'requested') ? action(x, 'cancelled', w.cancel) : ''}
 ${!staff && x.canRelease ? html`<p class="small muted">${w.releaseHint}</p>${action(x, 'cancelled', w.release)}` : ''}
 ${!staff && x.state === 'accepted' && x.phone ? html`<a class="textlink" dir="ltr" href="tel:${x.phone}">${x.phone}</a>` : ''}</li>`;
}
const retry = () => html`<button type="button" class="textlink" data-retry>${v.visits.refresh}</button>`;
export function myVisits(list) {
  return list === null
    ? retry()
    : list.length
      ? html`<section class="panel stack"><h2>${v.visits.title}</h2><p class="small muted">${v.visits.note}</p>
 <ul class="rows">${list.map(x => row(x, false))}</ul>${retry()}</section>`
      : '';
}
export function deskVisits(list) {
  const w = v.visits;
  return list === null
    ? retry()
    : list.map(
        p => html`<section class="panel stack"><h2>${w.slots} · ${p.name}</h2>
 <form data-publish="${p.id}" class="stack" data-no-draft>
 <p class="muted">${w.period} · ${market.zone}</p>
 <label>${w.kind}<select name="kind" class="input">${p.kinds.filter(k => k !== 'tow').map(k => html`<option value="${k}">${pick(services[k])}</option>`)}</select></label>
 <label>${w.day}<input type="date" min="${today()}" name="day" class="input" required></label>
 <label>${w.hour}<select name="hour" class="input">${Array.from({ length: 24 }, (_, i) => html`<option value="${i}">${i}:00</option>`)}</select></label>
 <button class="btn">${w.publish}</button></form>
 <ul class="rows">${p.slots.map(x => row(x, true))}</ul>${retry()}</section>`,
      );
}
export function mountVisits(root, reload, staff, kind = '') {
  const execute = (button, send) =>
    busy(button, async () => {
      try {
        await send();
        await reload();
      } catch (e) {
        if ([409, 422].includes(e.status))
          toast(e.status === 409 ? v.visits.conflict : v.visits.period, true);
        else fail(e);
      }
    });
  for (const form of root.querySelectorAll('[data-publish]'))
    form.onsubmit = e => {
      e.preventDefault();
      const data = Object.fromEntries(new FormData(form));
      execute(form.querySelector('button'), () =>
        api.slot(form.dataset.publish, { ...data, hour: Number(data.hour) }),
      );
    };
  const changeVisit = async b => {
    const state = b.dataset.visit;
    if (
      !(await confirmBox(
        b.hasAttribute('data-release')
          ? `${v.visits.releaseConfirm} ${b.closest('li').querySelector('b').textContent}`
          : state === 'requested'
            ? v.visits.confirm + ' ' + v.visits.note
            : b.textContent + ' · ' + b.closest('li').querySelector('b').textContent,
        b.textContent,
        { stop: state === 'cancelled' || state === 'declined' },
      ))
    )
      return;
    execute(b, () => api.visit(b.dataset.slotId, state, staff));
  };
  const bindChoices = container => {
    for (const b of container.querySelectorAll('[data-visit]')) b.onclick = () => changeVisit(b);
  };
  bindChoices(root);
  for (const b of root.querySelectorAll('[data-more-slots]'))
    b.onclick = () =>
      busy(b, async () => {
        try {
          const { openings, more } = await api.placeSlots(b.dataset.moreSlots, {
            kind,
            after: b.dataset.after,
          });
          const details = b.closest('details'),
            list = details.querySelector('[data-openings]'),
            count = list.children.length;
          list.insertAdjacentHTML('beforeend', html`${slotRows(openings)}`.s);
          bindChoices(list);
          if (more) b.dataset.after = openings.at(-1).id;
          else {
            details.querySelector('[role="status"]').textContent = v.visits.noMoreSlots;
            b.remove();
          }
          if (document.activeElement === document.body)
            (list.children[count]?.querySelector('[data-visit]') ?? details.querySelector('summary')).focus();
        } catch (e) {
          fail(e);
        }
      });
}
