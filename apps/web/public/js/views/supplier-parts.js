import { html } from '../html.js';
import { store } from '../store.js';
import { api } from '../api.js';
import { t, pick, describe } from '../i18n.js';
import { partPhoto, icon } from '../visuals.js';
import { $, busy, toast, fail, confirmBox } from '../ui.js';
import { watchForm } from '../form.js';
import { mountCarPicker, pickedCars } from '../car-picker.js';
import { conditions, checkOffer, checkNewPart } from '../domain/offer.mjs';
import { kinds, normalizeTerm } from '../domain/taxonomy.mjs';
import { empty, field, finder, notice, partNo, referenceMatch } from '../components.js';
import {
  deskTabs,
  typedPrice,
  offerRow,
  offerState,
  partBrief,
  carPicker,
  groupCars,
  kindOptions,
} from '../supplier-components.js';
import { gate } from './supplier.js';

/** @param {ReturnType<typeof html>|string} [more] */
const input = (name, value, more = '') =>
  html`<input class="input" id="${name}" name="${name}" autocomplete="off" aria-describedby="${name}-h ${name}-e" value="${value}" ${more} />`;
const cars = v => pickedCars(v.cars).map(c => c.id);

export async function supplierParts(ctx) {
  if (!store.suppliers.length) return gate(ctx);
  const list = await api.offers();
  const words = o =>
    normalizeTerm([o.name.ar, o.name.en, o.manufacturer, o.partNumber, o.description].join(' '));
  return {
    title: t.desk.parts,
    body: html`<div class="wrap narrow">
      <p class="muted">${store.suppliers.map(s => s.name).join(t.comma)}</p>
      <div class="head">
        <h1>${t.desk.parts}</h1>
        ${list.length ? html`<a class="btn sm" href="/supplier/parts/add">${icon('plus')}${t.desk.addPart}</a>` : ''}
      </div>
      ${deskTabs('parts', store.waiting)}
      ${
        list.length
          ? html`${list.length > 6 ? html`<div class="finder local">${icon('search')}<input class="input" type="search" data-find maxlength="80" aria-label="${t.desk.findIn}" placeholder="${t.desk.findIn}" /></div>` : ''}
              <ul class="rows offers-mine">${list.map(offerRow)}</ul>
              <p class="muted" data-none hidden>${t.desk.findNone}</p>`
          : empty(
              t.desk.partsNone,
              t.desk.partsNoneBody,
              html`<a class="btn" href="/supplier/parts/add">${t.desk.addPart}</a>`,
              'shock_absorber',
            )
      }
    </div>`,
    mount(root) {
      $('[data-find]', root)?.addEventListener('input', e => {
        const q = normalizeTerm(e.target.value);
        let left = 0;
        [...$('.offers-mine', root).children].forEach((li, i) => {
          li.hidden = !words(list[i]).includes(q);
          if (!li.hidden) left++;
        });
        $('[data-none]', root).hidden = left > 0;
      });
    },
  };
}

const offerFields = (o, makes) =>
  html`<div class="two">
      ${field('price', t.desk.price, input('price', typedPrice(o?.unitMinor), html`inputmode="decimal" dir="ltr" maxlength="12"`))}
      ${field('stock', t.desk.stock, input('stock', o?.onHand ?? '', html`inputmode="numeric" dir="ltr" maxlength="4"`), o?.reserved ? t.desk.held(o.reserved) : '')}
    </div>
    ${carPicker(makes, o?.fits ?? [])}`;

const stateChoice = () =>
  html`<fieldset>
    <legend class="label">${t.desk.state}</legend>
    <div class="choices">
      ${conditions.map((c, i) => html`<label><input type="radio" name="condition" value="${c}" ${i ? '' : html`checked`} />${t.condition[c]}</label>`)}
    </div>
  </fieldset>`;
/** Only a used part may come without a number, and then nobody is asked for one. */
function mountBare(form) {
  const line = $('[data-bare]', form),
    { number, unnumbered } = form.elements;
  const sync = () => {
    line.hidden = form.elements.condition.value !== 'used';
    if (line.hidden) unnumbered.checked = false;
    number.disabled = unnumbered.checked;
    number.closest('.field').hidden = unnumbered.checked;
  };
  form.addEventListener('change', e => {
    if (!['condition', 'unnumbered'].includes(e.target.name)) return;
    sync();
    number.dispatchEvent(new Event('input', { bubbles: true })); // the list of what is missing follows
  });
  sync();
}

/** First find the part, so that ten suppliers of one filter end up on one page; only then describe a new one. */
export async function addPart(ctx) {
  if (!store.suppliers.length) return gate(ctx);
  const { query, go } = ctx,
    fresh = query.has('new'),
    id = query.get('part');
  if (!fresh && !id) {
    const q = query.get('q') ?? '',
      { items } = q ? await api.parts({ q }) : { items: [] },
      number = /\d/.test(q) ? q : '';
    return {
      title: t.desk.addPart,
      body: html`<div class="wrap narrow stack">
        <h1>${t.desk.which}</h1>
        <p class="muted">${t.desk.whichSub}</p>
        ${finder(q)}
        ${items.length ? html`<ul class="rows">${items.map(p => html`<li><a class="partrow" href="/supplier/parts/add?part=${p.id}">${partPhoto(p.kind)}<div><h3>${pick(p.name)}</h3><p class="small muted">${p.manufacturer} ${partNo(p)}<br />${describe(p.description)}</p>${referenceMatch(p.matchedReference)}</div></a></li>`)}</ul>` : ''}
        ${q && !items.length ? html`<p><strong>${t.noneFor(q)}</strong></p>` : ''}
        ${q ? html`<a class="btn plain" href="/supplier/parts/add?${new URLSearchParams({ new: '1', number })}">${icon('plus')}${t.desk.newPart}</a>` : ''}
      </div>`,
      mount(root) {
        $('.finder', root).addEventListener('submit', e => {
          e.preventDefault();
          const v = e.target.q.value.trim();
          if (v) go('/supplier/parts/add?' + new URLSearchParams({ q: v }));
        });
      },
    };
  }
  const [makes, part] = await Promise.all([api.vehicles(), fresh ? null : api.part(id)]);
  const several = store.suppliers.length > 1;
  return {
    title: t.desk.addPart,
    body: html`<div class="wrap narrow">
      <h1>${t.desk.addPart}</h1>
      <br />
      <form class="stack" novalidate>
        ${part ? partBrief(part) : notice('', t.desk.newPartNote)}
        <div data-fix></div>
        ${several ? field('shop', t.shop, html`<select class="input" id="shop" name="shop">${store.suppliers.map(s => html`<option value="${s.id}">${s.name}</option>`)}</select>`) : ''}
        ${
          fresh
            ? html`${field('kind', t.desk.kind, html`<select class="input" id="kind" name="kind" aria-describedby="kind-e"><option value="">${t.choose}</option>${kindOptions()}</select>`)}
                ${stateChoice()}
                ${field('maker', t.desk.maker, input('maker', '', html`maxlength="60"`), t.desk.makerHint)}
                ${field('number', t.desk.number, input('number', query.get('number') ?? '', html`dir="ltr" maxlength="40" autocapitalize="characters"`), t.desk.numberHint)}
                <label class="check" data-bare hidden><input type="checkbox" name="unnumbered" /><span>${t.noNumber}<br /><small class="muted">${t.desk.noNumberHint}</small></span></label>
                ${field('description', t.desk.details, input('description', '', html`maxlength="120"`), t.desk.detailsHint)}`
            : stateChoice()
        }
        ${offerFields(null, makes)}
        <button class="btn wide">${t.desk.publish}</button>
      </form>
    </div>`,
    mount(root) {
      const form = $('form', root);
      mountCarPicker(form, makes);
      const labels = {
        ...(fresh && {
          kind: t.desk.kind,
          maker: t.desk.maker,
          number: t.desk.number,
          description: t.desk.details,
        }),
        price: t.desk.price,
        stock: t.desk.stock,
      };
      const watch = watchForm(form, {
        labels,
        title: t.desk.fix,
        check: v => ({
          errors: { ...(fresh && checkNewPart(v, kinds, v.condition).errors), ...checkOffer(v).errors },
        }),
      });
      if (fresh) mountBare(form);
      form.addEventListener('submit', e => {
        e.preventDefault();
        if (!watch.ready()) return;
        const v = watch.values(),
          { kind, maker, number, description, unnumbered } = v;
        busy($('.btn.wide', form), async () => {
          try {
            await api.publish({
              organizationId: v.shop ?? store.suppliers[0].id,
              ...(fresh
                ? { part: { kind, maker, number, description, unnumbered: !!unnumbered } }
                : { partId: id }),
              condition: v.condition,
              price: v.price,
              stock: v.stock,
              fits: cars(v),
            });
            await go('/supplier/parts', { replace: true });
            toast(t.desk.published);
          } catch (err) {
            if (err.code === 'ALREADY_LISTED') {
              await go('/supplier/parts/' + err.fields.offerId, { replace: true });
              return toast(t.desk.listed);
            }
            err.fields ? watch.mark(err.fields) : fail(err);
          }
        });
      });
    },
  };
}

export async function editPart(ctx) {
  if (!store.suppliers.length) return gate(ctx);
  const [o, makes] = await Promise.all([api.offer(ctx.params.id), api.vehicles()]);
  const state = offerState(o),
    against = groupCars(
      makes,
      o.fits.filter(c => c.ruledOut),
    ).map(g => `${g.name} ${g.years}`);
  return {
    title: pick(o.name),
    body: html`<div class="wrap narrow">
      <h1>${t.desk.edit}</h1>
      <p><strong class="state ${state}">${t.desk[state]}</strong> <span class="muted">${t.condition[o.condition]}</span></p>
      <br />
      <!-- Reloads must show the fetched offer, including its stock and fitment revisions. -->
      <form class="stack" data-no-draft novalidate>
        ${partBrief(o)}
        <div data-fix></div>
        ${against.length ? notice('', t.desk.ruledOut(against.join(t.comma))) : ''}
        ${offerFields(o, makes)}
        <button class="btn wide">${t.desk.save}</button>
      </form>
      <div class="actions section">
        <button class="btn plain" type="button" data-status="${o.status === 'paused' ? 'active' : 'paused'}">${o.status === 'paused' ? t.desk.resume : t.desk.pause}</button>
        <button class="textlink" type="button" data-status="withdrawn">${t.desk.drop}</button>
      </div>
    </div>`,
    mount(root) {
      const form = $('form', root);
      mountCarPicker(form, makes);
      const watch = watchForm(form, {
        labels: { price: t.desk.price, stock: t.desk.stock },
        title: t.desk.fix,
        check: checkOffer,
      });
      const stale = async err => {
        fail(err);
        if (err.status === 409) await ctx.reload();
      };
      form.addEventListener('submit', e => {
        e.preventDefault();
        if (!watch.ready()) return;
        const v = watch.values();
        busy($('.btn.wide', form), async () => {
          try {
            await api.saveOffer(o.id, {
              version: o.version,
              seen: o.onHand,
              fitRevision: o.fitRevision,
              price: v.price,
              stock: v.stock,
              fits: cars(v),
            });
            await ctx.go('/supplier/parts', { replace: true });
            toast(t.desk.saved);
          } catch (err) {
            err.fields ? watch.mark(err.fields) : await stale(err);
          }
        });
      });
      root.querySelector('.actions').addEventListener('click', async e => {
        const b = e.target.closest('[data-status]');
        if (!b) return;
        const to = b.dataset.status;
        if (to === 'withdrawn' && !(await confirmBox(t.desk.dropAsk, t.desk.drop))) return;
        busy(b, async () => {
          try {
            await api.offerStatus(o.id, to, o.version);
            if (to === 'withdrawn') await ctx.go('/supplier/parts', { replace: true });
            else await ctx.reload();
            toast({ active: t.desk.resumedNow, paused: t.desk.pausedNow, withdrawn: t.desk.dropped }[to]);
          } catch (err) {
            await stale(err);
          }
        });
      });
    },
  };
}
