import { html } from '../html.js';
import { store } from '../store.js';
import { api } from '../api.js';
import { t } from '../i18n.js';
import { a } from '../admin-words.js';
import { icon } from '../visuals.js';
import { $, busy, toast, fail } from '../ui.js';
import { watchForm } from '../form.js';
import { checkSupplier } from '../domain/admin.mjs';
import { empty, field, notice, reach } from '../components.js';
import { supplierRow, supplierFigures, deviceLine, linkCard } from '../admin-components.js';
import { gate, page, act } from './admin.js';

export async function adminSuppliers() {
  if (!store.admin) return gate();
  const list = await api.adminSuppliers(),
    add = html`<a class="btn sm" href="/admin/suppliers/add">${icon('plus')}${a.addSupplier}</a>`;
  return page(
    'suppliers',
    a.tab.suppliers,
    list.length
      ? html`<ul class="rows partlist">${list.map(supplierRow)}</ul>`
      : empty(
          a.noSuppliers,
          a.noSuppliersBody,
          html`<a class="btn" href="/admin/suppliers/add">${a.addSupplier}</a>`,
          'shock_absorber',
        ),
    null,
    list.length ? add : '',
  );
}

export async function addSupplier({ go }) {
  if (!store.admin) return gate();
  return page(
    'suppliers',
    a.addSupplier,
    html`<form class="stack oneform" novalidate>
      <div data-fix></div>
      ${field('shopName', a.shopName, html`<input class="input" id="shopName" name="shopName" autocomplete="off" maxlength="80" aria-describedby="shopName-h shopName-e" />`, a.shopNameHint)}
      ${field('phone', a.shopPhone, html`<input class="input" id="phone" name="phone" type="tel" dir="ltr" inputmode="tel" autocomplete="off" maxlength="24" aria-describedby="phone-h phone-e" />`, a.shopPhoneHint)}
      <button class="btn wide">${a.create}</button>
    </form>`,
    root => {
      const form = $('form', root),
        watch = watchForm(form, {
          labels: { shopName: a.shopName, phone: a.shopPhone },
          title: t.desk.fix,
          check: checkSupplier,
        });
      form.addEventListener('submit', e => {
        e.preventDefault();
        if (!watch.ready()) return;
        busy($('.btn', form), async () => {
          try {
            const { shopName, phone } = watch.values();
            const { id } = await api.addSupplier({ shopName, phone });
            await go('/admin/suppliers/' + id, { replace: true });
            toast(a.created);
          } catch (err) {
            if (err.code === 'ALREADY_EXISTS') {
              await go('/admin/suppliers/' + err.fields.id, { replace: true });
              return fail(err);
            }
            err.fields ? watch.mark(err.fields) : fail(err);
          }
        });
      });
    },
  );
}

export async function supplierPage(ctx) {
  if (!store.admin) return gate();
  const s = await api.adminSupplier(ctx.params.id),
    on = s.status === 'active';
  return page(
    'suppliers',
    s.name,
    html`<p class="tags"><span class="tag">${on ? a.active : a.suspended}</span>${s.late ? html`<span class="tag hot">${a.lateN(s.late)}</span>` : ''}</p>
      ${supplierFigures(s)}
      <div class="split columns">
        <div class="stack">
          <section><h2>${t.callSupplier}</h2>${s.phone ? reach(s.phone) : notice('', a.noPhone)}</section>
          <section>
            <h2>${a.devices}</h2>
            ${s.devices.length ? html`<ul class="rows lines2">${s.devices.map(deviceLine)}</ul>` : html`<p class="muted">${a.devicesNone}</p>`}
          </section>
        </div>
        <div class="stack">
          ${
            on
              ? html`<section class="panel stack" data-link>
                  <h2>${icon('plus')}${a.link}</h2>
                  <p class="muted">${a.linkHint}</p>
                  <button class="btn" type="button" data-make>${a.makeLink}</button>
                  <div data-made></div>
                </section>`
              : ''
          }
          <button class="${on ? 'textlink' : 'btn'}" type="button" data-status>${on ? a.suspend : a.resume}</button>
        </div>
      </div>`,
    root => {
      const make = $('[data-make]', root),
        made = $('[data-made]', root);
      let link = '';
      make?.addEventListener('click', () =>
        busy(make, async () => {
          try {
            const { token } = await api.inviteSupplier(s.id);
            link = `${location.origin}/supplier#invite=${token}`;
            made.innerHTML = linkCard(link, !!navigator.share).s;
            make.classList.add('plain');
          } catch (e) {
            fail(e);
          }
        }),
      );
      made?.addEventListener('click', async e => {
        if (e.target.closest('[data-share]')) return void navigator.share({ url: link }).catch(() => {});
        if (!e.target.closest('[data-copy]')) return;
        const box = $('#link', made);
        box.select();
        try {
          await navigator.clipboard.writeText(link);
        } catch {
          document.execCommand('copy'); // the box is selected; old browsers copy that
        }
        toast(a.copied);
      });
      const status = $('[data-status]', root);
      status.addEventListener('click', () =>
        act(status, {
          ask: on ? a.suspendSure(s.open) : '',
          yes: a.suspend,
          work: () => api.supplierStatus(s.id, on ? 'suspended' : 'active'),
          said: on ? a.suspendedNow : a.resumedNow,
          reload: ctx.reload,
        }),
      );
      root.querySelectorAll('[data-drop]').forEach(b =>
        b.addEventListener('click', () =>
          act(b, {
            ask: a.dropSure,
            yes: a.drop,
            work: () => api.removeDevice(s.id, b.dataset.drop),
            said: a.dropped,
            reload: ctx.reload,
          }),
        ),
      );
    },
  );
}
