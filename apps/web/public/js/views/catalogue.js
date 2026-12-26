import { html } from '../html.js';
import { store } from '../store.js';
import { api } from '../api.js';
import { t, pick } from '../i18n.js';
import {
  mine,
  finder,
  filters,
  partCards,
  pageFrom,
  pager,
  partGroups,
  sectionTiles,
  kindTiles,
  kindRows,
  guideCard,
  empty,
} from '../components.js';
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
      ${mine(store.car)} ${page.body}
    </div>`,
    mount(root) {
      root.querySelector('.chips [aria-current]')?.scrollIntoView({ block: 'nearest', inline: 'center' });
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
    here = change =>
      '/parts?' +
      new URLSearchParams(Object.entries({ ...find, fit, condition, ...change }).filter(([, v]) => v));
  const page = pageFrom(query);
  const { items, truncated } = await api.parts({
    ...find,
    condition,
    fit,
    variant: car?.variantId,
    page: page > 1 ? page : null,
  });
  if (!items.length && page > 1)
    return empty(t.pageGone, '', html`<a class="btn" href="${here({})}">${t.firstPage}</a>`);
  if (!items.length && !fit && !condition) return null;
  return html`${filters({ car, fit, condition, here })}
  ${
    items.length
      ? html`${show(items, condition)}${pager({ page, truncated }, n => here({ page: n > 1 ? n : null }))}`
      : empty(
          t.filteredOut,
          t.filteredOutBody,
          html`<a class="btn" href="${here({ fit: '', condition: '' })}">${t.showAll}</a>`,
          find.kind ?? 'engine',
        )
  }`;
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
