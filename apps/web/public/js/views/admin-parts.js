import { referencePanel, bindReferences } from '../reference-panel.js';
import { html } from '../html.js';
import { store } from '../store.js';
import { api } from '../api.js';
import { t, pick, describe, errorText } from '../i18n.js';
import { a } from '../admin-words.js';
import { icon } from '../visuals.js';
import { $, busy, toast, fail, confirmBox } from '../ui.js';
import { watchForm } from '../form.js';
import { mountCarPicker, pickedCars } from '../car-picker.js';
import { checkNewPart } from '../domain/offer.mjs';
import { checkReview } from '../domain/admin.mjs';
import { kinds } from '../domain/taxonomy.mjs';
import { empty, field } from '../components.js';
import { carPicker, groupCars, kindOptions, partBrief } from '../supplier-components.js';
import {
  choiceChips,
  adminPart,
  partTags,
  sellerLine,
  claimLines,
  evidenceLines,
  sayCars,
} from '../admin-components.js';
import { gate, page, act } from './admin.js';

export async function adminParts({ query, go }) {
  if (!store.admin) return gate();
  const q = query.get('q')?.trim() ?? '',
    show = Object.hasOwn(a.list, query.get('show') ?? '') ? query.get('show') : 'claims',
    { items, total } = await api.adminParts(q ? { q } : { show });
  return page(
    'parts',
    a.tab.parts,
    [
      choiceChips(
        a.list,
        q ? '' : show,
        k => (k === 'claims' ? '/admin/parts' : '/admin/parts?show=' + k),
        q ? {} : { [show]: total },
      ),
      html`<form class="finder" role="search">${icon('search')}<input class="input" name="q" type="search" maxlength="80" value="${q}" aria-label="${a.find}" placeholder="${a.find}" enterkeyhint="search" /><button class="btn" aria-label="${t.searchGo}">${icon('next')}</button></form>`,
      items.length
        ? html`<ul class="rows partlist">${items.map(adminPart)}</ul>`
        : q
          ? empty(t.noneFor(q), t.noneBody, '', 'side_mirror')
          : empty(...a.empty[show], '', 'shock_absorber'),
      total > items.length ? html`<p class="small muted">${a.some(items.length, total)}</p>` : '',
    ],
    root => {
      $('.finder', root).addEventListener('submit', e => {
        e.preventDefault();
        const v = e.target.q.value.trim();
        go(v ? '/admin/parts?' + new URLSearchParams({ q: v }) : '/admin/parts');
      });
    },
  );
}

// Whoever goes through a catalogue uses one source for many parts, so the last one is offered again.
let lastSource = '';
/** @param {ReturnType<typeof html>|string} [more] */
const input = (name, value, more = '') =>
  html`<input class="input" id="${name}" name="${name}" autocomplete="off" aria-describedby="${name}-h ${name}-e" value="${value}" ${more} />`;

export async function adminPartPage(ctx) {
  if (!store.admin) return gate();
  const [p, makes, refs] = await Promise.all([
    api.adminPart(ctx.params.id),
    api.vehicles(),
    api.operations('numbers/' + ctx.params.id).catch(e => {
      if (e.status !== 404) throw e;
      return null;
    }),
  ]);
  const claimed = [...new Map(p.claims.filter(c => !c.reviewed).map(c => [c.id, c])).values()];
  return page(
    'parts',
    pick(p.name),
    html`<div class="split columns">
      <div class="stack">
        ${partBrief(p)}
        <p class="tags">${partTags(p)}</p>
        <form class="panel stack" data-review novalidate>
          <h2>${icon('check')}${a.review}</h2>
          <div data-fix></div>
          ${carPicker(
            makes,
            claimed.filter(c => !c.engine && !c.profile?.chassis),
            { title: a.theseCars, hint: a.reviewHint },
          )}
          ${field('source', a.sourceLabel, input('source', lastSource, html`maxlength="200"`), a.sourceHint)}
          <div class="verdicts">
            <button class="btn" name="status" value="verified">${a.fits}</button
            ><button class="btn plain" name="status" value="incompatible">${a.never}</button>
          </div>
        </form>
      </div>
      <div class="stack">
        <section>
          <h2>${a.known}</h2>
          ${p.evidence.length ? html`<ul class="rows told">${evidenceLines(makes, p.evidence)}</ul>` : html`<p class="muted">${a.knownNone}</p>`}
        </section>
        ${p.claims.length ? html`<section><h2>${a.claims}</h2><ul class="rows told">${claimLines(makes, p.claims)}</ul>${claimed.length ? '' : html`<p class="small muted">${a.claimsDone}</p>`}</section>` : ''}
        ${p.offers.length ? html`<section><h2>${a.sellers}</h2><ul class="rows lines2">${p.offers.map(sellerLine)}</ul></section>` : ''}
        ${refs ? referencePanel(refs) : ''}
        <form class="panel stack" data-details novalidate>
          <h2>${a.details}</h2>
          ${p.addedBy ? html`<p class="small muted">${a.addedBy(p.addedBy)}</p>` : ''}
          <div data-fix></div>
          ${field('kind', t.desk.kind, html`<select class="input" id="kind" name="kind" aria-describedby="kind-e">${kindOptions(p.kind)}</select>`)}
          ${field('maker', t.desk.maker, input('maker', p.manufacturer, html`maxlength="60"`), t.desk.makerHint)}
          ${p.numbered ? field('number', t.desk.number, input('number', p.partNumber, html`dir="ltr" maxlength="40" autocapitalize="characters"`), t.desk.numberHint) : html`<p class="small muted">${t.noNumber}</p>`}
          ${field('description', t.desk.details, input('description', describe(p.description), html`maxlength="120"`), t.desk.detailsHint)}
          <button class="btn plain">${a.saveChecked}</button>
        </form>
        <button class="textlink" type="button" data-hide>${p.hidden ? a.unhide : a.hide}</button>
      </div>
    </div>`,
    root => {
      const review = $('[data-review]', root),
        details = $('[data-details]', root);
      mountCarPicker(review, makes);
      if (refs) bindReferences(root, ctx);
      const watch = watchForm(review, {
        labels: { source: a.sourceLabel },
        title: t.desk.fix,
        check: ({ source }) => checkReview({ source, status: 'verified' }),
      });
      review.addEventListener('submit', async e => {
        e.preventDefault();
        const b = e.submitter ?? $('.verdicts .btn', review),
          status = b.value,
          chosen = pickedCars(review.cars.value);
        if (!chosen.length) {
          toast(errorText({ code: 'NO_CARS' }), true);
          return $('#pickMake', review).focus();
        }
        if (!watch.ready()) return;
        const said = sayCars(groupCars(makes, chosen)),
          fits = status === 'verified';
        if (
          !(await confirmBox(fits ? a.sureFits(said) : a.sureNever(said), fits ? a.yesFits : a.yesNever, {
            stop: !fits,
          }))
        )
          return;
        await busy(b, async () => {
          try {
            const { source } = watch.values();
            const saved = await api.reviewFit(p.id, { cars: chosen.map(c => c.id), status, source });
            lastSource = String(source).trim();
            toast(a.reviewed(saved.cars));
            // Nothing left to decide here: back to the list for the next one.
            if (claimed.length && claimed.every(c => chosen.some(x => x.id === c.id)))
              return await ctx.go('/admin/parts');
            await ctx.reload();
          } catch (err) {
            err.fields ? watch.mark(err.fields) : fail(err);
          }
        });
      });
      const facts = watchForm(details, {
        labels: {
          kind: t.desk.kind,
          maker: t.desk.maker,
          ...(p.numbered && { number: t.desk.number }),
          description: t.desk.details,
        },
        title: t.desk.fix,
        check: v => checkNewPart({ ...v, unnumbered: !p.numbered }, kinds, 'used'),
      });
      details.addEventListener('submit', e => {
        e.preventDefault();
        if (!facts.ready()) return;
        const { kind, maker, number, description } = facts.values();
        busy($('.btn', details), async () => {
          try {
            await api.savePart(p.id, {
              kind,
              maker,
              ...(description !== describe(p.description) && { description }),
              ...(p.numbered ? { number } : { unnumbered: true }),
            });
            toast(a.checked);
            await ctx.reload();
          } catch (err) {
            if (err.code === 'ALREADY_EXISTS') {
              await ctx.go('/admin/parts/' + err.fields.id);
              return fail(err);
            }
            err.fields ? facts.mark(err.fields) : fail(err);
          }
        });
      });
      const hide = $('[data-hide]', root);
      hide.addEventListener('click', () =>
        act(hide, {
          ask: p.hidden ? '' : a.hideSure,
          yes: a.hide,
          work: () => api.hidePart(p.id, !p.hidden),
          said: p.hidden ? a.unhid : a.hid,
          reload: ctx.reload,
        }),
      );
      root.querySelectorAll('[data-retract]').forEach(b =>
        b.addEventListener('click', () =>
          act(b, {
            ask: a.retractSure(b.dataset.names),
            yes: a.retract,
            work: () => api.retractFit(p.id, b.dataset.retract.split(',')),
            said: a.retracted,
            reload: ctx.reload,
          }),
        ),
      );
    },
  );
}
