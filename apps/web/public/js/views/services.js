import { myVisits, mountVisits } from '../visits.js';
import { html } from '../html.js';
import { store } from '../store.js';
import { api } from '../api.js';
import { t, pick } from '../i18n.js';
import { v } from '../service-words.js';
import { icon } from '../visuals.js';
import { $, busy, confirmBox, fail, toast } from '../ui.js';
import { empty, helpRows } from '../components.js';
import { watchForm } from '../form.js';
import { governorates } from '../domain/contact.mjs';
import { checkPerson, checkPlace, isService, services } from '../domain/services.mjs';
import * as c from '../service-components.js';

/** Keeping, dropping and adding one's own people, wherever they are listed. */
export function mountPeople(root, { people, reload }) {
  const form = $('[data-person]', root);
  if (form) {
    const watch = watchForm(form, {
      labels: { kind: v.kind, personName: v.personName, phone: v.phone },
      title: v.fix,
      check: checkPerson,
    });
    form.addEventListener('submit', e => {
      e.preventDefault();
      if (!watch.ready()) return;
      busy($('.btn.wide', form), async () => {
        try {
          await api.keepPerson(watch.values());
          form.reset();
          await reload();
          toast(v.saved);
        } catch (err) {
          err.fields ? watch.mark(err.fields) : fail(err);
        }
      });
    });
  }
  root.querySelectorAll('[data-drop]').forEach(button =>
    button.addEventListener('click', async () => {
      const p = people.find(x => x.id === button.dataset.drop);
      if (!(await confirmBox(v.dropSure(p.name), v.drop))) return;
      await busy(button, async () => {
        try {
          await api.dropPerson(p.id);
          toast(v.dropped);
        } catch (err) {
          fail(err);
        }
      });
      reload();
    }),
  );
}
/** The buttons on a place from the directory: keep its number, or say that it is wrong. */
export function mountPlaces(root, { places, kind, reload }) {
  root.querySelectorAll('[data-place]').forEach(row => {
    const p = places.find(x => x.id === row.dataset.place);
    row.addEventListener('click', e => {
      const keep = e.target.closest('[data-keep]'),
        wrong = e.target.closest('[data-wrong]'),
        reason = e.target.closest('[data-reason]');
      if (keep)
        busy(keep, async () => {
          try {
            await api.keepPerson({
              kind: p.kinds.includes(kind) ? kind : p.kinds[0],
              personName: p.name.slice(0, 60),
              phone: p.phone,
            });
            await reload();
            toast(v.saved);
          } catch (err) {
            fail(err);
          }
        });
      if (wrong) wrong.closest('.actions').outerHTML = c.wrongForm().s;
      if (reason)
        busy(reason, async () => {
          try {
            await api.reportPlace(p.id, reason.dataset.reason);
            reason.closest('.actions').remove();
            toast(v.reported);
          } catch (err) {
            fail(err);
          }
        });
    });
  });
}

const directoryLink = (kind, page = 1) => {
  const params = new URLSearchParams();
  if (kind) params.set('kind', kind);
  if (page > 1) params.set('page', String(page));
  return params.size ? `/services?${params}` : '/services';
};

export async function servicesPage({ query, go, reload }) {
  const kind = isService(query.get('kind')) ? query.get('kind') : '',
    governorate = governorates.includes(store.governorate) ? store.governorate : '',
    requestedPage = query.get('page') ?? '1';
  const [people, { places, kinds, page = 1, more }, visits] = await Promise.all([
    api.people(),
    api.places({ kind, governorate, page: /^[1-9]\d{0,4}$/.test(requestedPage) ? requestedPage : '1' }),
    api.visits().catch(() => null),
  ]);
  const kept = p => people.some(x => x.phone === p.phone),
    chip = (k, words, n) =>
      html`<a href="${directoryLink(k)}" ${k === kind ? html`aria-current="page"` : ''}>${words}${n ? html` <b class="count quiet">${n}</b>` : ''}</a>`;
  return {
    title: v.title,
    body: html`<div class="wrap split">
      <div class="stack">
        <h1>${v.title}</h1><a class="insurance-link" href="/insurance">${icon('admin')}${store.lang === 'ar' ? 'قارن تأمين سيّارتك' : 'Compare car insurance'}${icon('next')}</a>
        <p class="muted">${v.sub}</p>${myVisits(visits)}
        ${people.length ? html`<section><h2>${v.mine}</h2><ul class="rows">${people.map(c.personRow)}</ul></section>` : ''}
        <div class="field">
          <label for="where">${v.where}</label>
          <span class="control"><select class="input" id="where"><option value="">${v.anywhere}</option>${governorates.map(g => html`<option value="${g}" ${g === governorate ? html`selected` : ''}>${t.gov[g]}</option>`)}</select></span>
        </div>
        <nav class="chips" aria-label="${v.kinds}">
          ${chip('', v.all)}${Object.entries(services).map(([k, x]) => chip(k, pick(x), kinds[k]))}
        </nav>
        ${
          places.length
            ? html`<ul class="places">${places.map(p => c.placeRow(p, { kept: kept(p) }))}</ul>
                <a class="btn plain" href="/services/suggest">${icon('plus')}${v.suggest}</a>`
            : empty(
                v.none,
                v.noneBody,
                html`<a class="btn" href="/services/suggest">${v.suggest}</a>`,
                html`<span class="mark">${icon('services')}</span>`,
              )
        }
        ${
          page > 1 || more
            ? html`<nav class="actions" aria-label="${v.pages}">
                ${page > 1 ? html`<a class="btn plain" rel="prev" href="${directoryLink(kind, page - 1)}">${v.previous}</a>` : ''}
                ${more ? html`<a class="btn plain" rel="next" href="${directoryLink(kind, page + 1)}">${v.next}</a>` : ''}
              </nav>`
            : ''
        }
      </div>
      <div class="stack">
        ${c.personForm({ kind, open: !people.length })}
        ${helpRows(['lights'])}
      </div>
    </div>`,
    mount(root) {
      root.querySelector('.chips [aria-current]')?.scrollIntoView({ block: 'nearest', inline: 'center' });
      $('#where', root).addEventListener('change', e => {
        store.governorate = e.target.value;
        go(directoryLink(kind), { replace: true });
      });
      mountPeople(root, { people, reload });
      mountVisits(root, reload, false, kind);
      mountPlaces(root, { places, kind, reload });
    },
  };
}

export const suggestPage = ({ go }) => ({
  title: v.suggest,
  body: html`<div class="wrap narrow stack">
    <h1>${v.suggest}</h1>
    <p class="muted">${v.suggestBody}</p>
    <form class="stack" novalidate>
      <div data-fix></div>
      ${c.placeFields({ governorate: store.governorate })}
      <button class="btn wide">${v.suggestSend}</button>
    </form>
  </div>`,
  mount(root) {
    const form = $('form', root),
      watch = watchForm(form, {
        labels: c.placeLabels(),
        read: c.placeValues,
        title: v.fix,
        check: checkPlace,
      });
    form.addEventListener('submit', e => {
      e.preventDefault();
      if (!watch.ready()) return;
      busy($('.btn.wide', form), async () => {
        try {
          await api.suggestPlace(watch.values());
          await go('/services', { replace: true });
          toast(v.suggested);
        } catch (err) {
          err.fields ? watch.mark(err.fields) : fail(err);
        }
      });
    });
  },
});
