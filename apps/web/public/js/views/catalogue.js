import { html } from '../html.js';
import { store } from '../store.js';
import { api } from '../api.js';
import { t, pick } from '../i18n.js';
import {
  mine,
  finder,
  filters,
  partCards,
  partGroups,
  sectionTiles,
  kindTiles,
  kindRows,
  guideCard,
  empty,
} from '../components.js';
import { carHint } from '../car-answers.js';
import { conditions } from '../vocabulary.js';
import { kinds, zones, kindsInZone, matchKinds } from '../domain/taxonomy.mjs';
import { mountSuggest } from '../suggest.js';

const link = ([href, words, on]) =>
  html`<a href="${href}" ${on ? html`aria-current="true"` : ''}>${words}</a>`;
const zoneChips = now => [
  ['/parts', t.allParts, !now],
  ...zones.map(z => ['/parts?zone=' + z, t.zone[z], z === now]),
];
/** From a kind, one tap goes to its neighbours, and one to the whole section. */
const kindChips = kind => {
  const { zone } = kinds[kind];
  return [
    ['/parts?zone=' + zone, t.wholeZone(t.zone[zone])],
    ...kindsInZone(zone).map(k => ['/parts?kind=' + k, pick(kinds[k]), k === kind]),
  ];
};

/**
 * The catalogue narrows in one direction: every section, the kinds of a section, the parts of a kind. A search
 * lands on whichever of those it means: one kind, a choice of kinds, or parts by number or maker.
 */
export async function catalogue({ query, go }) {
  const q = query.get('q')?.trim() ?? '',
    meant = q ? matchKinds(q) : [],
    zone = zones.includes(query.get('zone')) ? query.get('zone') : '',
    kind = Object.hasOwn(kinds, query.get('kind') ?? '')
      ? query.get('kind')
      : meant.length === 1
        ? meant[0]
        : '';
  const hint = q && /[0-9٠-٩]{4}/.test(q) && kind ? carHint(await api.vehicles().catch(() => []), q) : null;
  const active = store.car;
  const candidate =
    hint && !(active?.make === hint.make && active.model === hint.model && String(active.year) === hint.year);
  const saved =
    candidate &&
    store.garage.filter(c => c.make === hint.make && c.model === hint.model && String(c.year) === hint.year);
  const carPrompt = candidate
    ? html`<aside class="search-car"><b>${t.suggestCar} <bdi>${hint.make} ${hint.model} ${hint.year}</bdi></b><p class="small">${active ? t.currentSearch : t.generalSearch}</p>
  ${saved.length ? saved.map(c => html`<button class="btn plain" type="button" data-select-car="${c.id}">${t.use} · ${c.nickname || c.model} ${c.engine || ''}</button>`) : html`<a class="btn plain" href="/garage/add?${new URLSearchParams({ search: q, partKind: kind, ...hint })}">${t.confirmCar}</a>`}</aside>`
    : '';
  const page = kind
    ? await partsOfKind(kind, query)
    : zone || meant.length
      ? await chooseKind(zone, meant)
      : q
        ? await partsNamed(q, query)
        : await everything();
  return {
    title: page.title,
    body: html`<div class="wrap">
      <h1>${q && !query.get('kind') ? `«${q}»` : page.title}</h1>
      ${page.intro ? html`<p class="muted">${page.intro}</p>` : ''}
      <br />
      ${finder(q, true)}
      <nav class="chips" aria-label="${t.sections}">${(page.chips ?? zoneChips(zone)).map(link)}</nav>
      ${carPrompt} ${candidate && !active ? '' : mine(active)} ${page.body}
    </div>`,
    mount(root) {
      root.querySelector('.chips [aria-current]')?.scrollIntoView({ block: 'nearest', inline: 'center' });
      root.querySelectorAll('[data-select-car]').forEach(button =>
        button.addEventListener('click', () => {
          store.car = button.dataset.selectCar;
          go('/parts?' + query, { replace: true });
        }),
      );
      mountSuggest(root.querySelector('.finder'), go);
      root.querySelector('.finder').addEventListener('submit', e => {
        e.preventDefault();
        const v = e.target.q.value.trim();
        go(v ? '/parts?' + new URLSearchParams({ q: v }) : '/parts');
      });
    },
  };
}

async function everything() {
  const stock = await api.stock(store.car?.variantId);
  return {
    title: t.parts,
    body: zones.map(
      z =>
        html`<section class="group">
          <div class="head">
            <h2>${t.zone[z]}</h2>
            <a class="textlink" href="/parts?zone=${z}" aria-label="${t.whatDoes}${t.comma}${t.zone[z]}">${t.whatDoes}</a>
          </div>
          ${kindTiles(kindsInZone(z), stock)}
        </section>`,
    ),
  };
}
async function chooseKind(zone, meant) {
  const stock = await api.stock(store.car?.variantId);
  return {
    title: zone ? t.zone[zone] : t.parts,
    intro: t.whichKind,
    body: kindRows(zone ? kindsInZone(zone) : meant, stock),
  };
}

/** Parts for sale with the filters. Changing one choice never drops the others. */
async function forSale(find, query, show) {
  const car = store.car,
    condition = conditions.includes(query.get('condition')) ? query.get('condition') : '',
    fit = car && query.get('fit') === 'mine' ? 'mine' : '',
    side = find.kind && ['side_mirror', 'headlamp', 'tail_lamp'].includes(find.kind) ? sideOf(query) : '',
    here = change =>
      '/parts?' +
      new URLSearchParams(
        Object.entries({
          ...find,
          q: query.get('q'),
          fit,
          condition,
          side: query.get('side') === 'any' ? 'any' : side,
          ...change,
        }).filter(([, v]) => v),
      );
  const { items } = await api.parts({ ...find, condition, fit, side, variant: car?.variantId });
  if (!items.length && !fit && !condition && !side) return null;
  return html`${side ? html`<div class="notice"><b>${side === 'left' ? t.sideLeft : t.sideRight}</b><p class="small">${t.sideNote}</p><a class="textlink" href="${here({ side: 'any' })}">${t.bothSides}</a></div>` : ''}${filters({ car, fit, condition, here })}
  ${
    items.length
      ? show(items, condition)
      : empty(
          t.filteredOut,
          t.filteredOutBody,
          html`<a class="btn" href="${here({ fit: '', condition: '', side: 'any' })}">${t.showAll}</a>`,
          find.kind ?? 'engine',
        )
  }`;
}
function sideOf(query) {
  if (query.has('side')) return ['left', 'right'].includes(query.get('side')) ? query.get('side') : '';
  const words = (query.get('q') || '').toLowerCase().split(/[^\p{L}]+/u);
  const left = words.some(w => /^(?:left|gauche|chmel|shmel|(?:ال)?(?:شمال|يسار))$/.test(w));
  const right = words.some(w => /^(?:right|droite?|yamin|yaminne|(?:ال)?يمين)$/.test(w));
  return left === right ? '' : left ? 'left' : 'right';
}
async function partsOfKind(kind, query) {
  const { zone } = kinds[kind],
    list = await forSale({ kind }, query, partCards);
  return {
    title: pick(kinds[kind]),
    chips: kindChips(kind),
    body: html`${
      list ??
      empty(
        t.noOffers,
        t.noOffersBody,
        html`<a class="btn" href="/parts?zone=${zone}">${t.wholeZone(t.zone[zone])}</a>`,
        kind,
      )
    }${guideCard(kind)}`,
  };
}
async function partsNamed(q, query) {
  const list = await forSale({ q }, query, partGroups);
  return {
    title: t.parts,
    body: list ?? html`${empty(t.noneFor(q), t.noneBody, '', 'headlamp')}${sectionTiles()}`,
  };
}
