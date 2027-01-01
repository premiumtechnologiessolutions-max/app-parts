import { bookingPanel, bindBooking } from '../booking-panel.js';
import { html } from '../html.js';
import { store } from '../store.js';
import { api } from '../api.js';
import { a } from '../admin-words.js';
import { t } from '../i18n.js';
import { icon } from '../visuals.js';
import { $, busy, confirmBox, fail, toast } from '../ui.js';
import { empty, notice, reach } from '../components.js';
import { watchForm } from '../form.js';
import { checkPlace } from '../domain/services.mjs';
import { placeFields, placeLabels, placeValues } from '../service-components.js';
import { placeLine, placeTags } from '../admin-components.js';
import { gate, page } from './admin.js';

export async function adminPlaces() {
  if (!store.admin) return gate();
  const list = await api.adminPlaces(),
    add = cls => html`<a class="btn ${cls}" href="/admin/places/add">${icon('plus')}${a.places.add}</a>`;
  return page(
    'places',
    a.tab.places,
    list.length
      ? html`<p class="muted">${a.places.rule}</p><ul class="rows partlist">${list.map(placeLine)}</ul>`
      : empty(a.places.none, a.places.noneBody, add(''), html`<span class="mark">${icon('services')}</span>`),
    null,
    list.length ? add('sm') : '',
  );
}
export async function adminPlace(ctx) {
  if (!store.admin) return gate();
  const { id } = ctx.params,
    p = id ? await api.adminPlace(id) : null;
  const authority = id
    ? await api.operations('booking/' + id).catch(e => {
        if (e.status !== 404) throw e;
        return null;
      })
    : null;
  return page(
    'places',
    p?.name ?? a.places.add,
    html`<p class="tags">${p ? placeTags(p) : ''}</p>
      ${notice('', a.places.rule)}
      ${p ? html`<section class="section"><h2>${a.places.call}</h2>${reach(p.phone)}</section>` : ''}
      <form class="stack oneform" novalidate>
        <div data-fix></div>
        ${placeFields(p ?? {})}
        <button class="btn wide">${a.places.save}</button>
        ${p && p.state !== 'hidden' ? html`<button class="textlink" type="button" data-hide>${a.places.hide}</button>` : ''}
      </form>
      ${authority ? bookingPanel(authority) : ''}`,
    root => {
      if (authority) bindBooking(root, authority, ctx.reload);
      const form = $('form', root),
        watch = watchForm(form, {
          labels: placeLabels(),
          read: placeValues,
          title: t.desk.fix,
          check: checkPlace,
        });
      form.addEventListener('submit', e => {
        e.preventDefault();
        if (!watch.ready()) return;
        busy($('.btn.wide', form), async () => {
          try {
            await api.savePlace(id, watch.values());
            await ctx.go('/admin/places', { replace: true });
            toast(a.places.saved);
          } catch (err) {
            if (err.code === 'ALREADY_EXISTS') {
              await ctx.go('/admin/places/' + err.fields.id, { replace: true });
              return fail(err);
            }
            err.fields ? watch.mark(err.fields) : fail(err);
          }
        });
      });
      const hide = $('[data-hide]', root);
      hide?.addEventListener('click', async () => {
        if (!(await confirmBox(a.places.hideSure, a.places.hide))) return;
        busy(hide, async () => {
          try {
            await api.hidePlace(id);
            await ctx.go('/admin/places', { replace: true });
            toast(a.places.hid);
          } catch (err) {
            fail(err);
          }
        });
      });
    },
  );
}
