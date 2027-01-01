// Reusable pieces of the admin's side. Customers and suppliers never download this file.
import { html } from './html.js';
import { t, pick, money, when, describe } from './i18n.js';
import { a } from './admin-words.js';
import { partPhoto, icon } from './visuals.js';
import { kinds } from './domain/taxonomy.mjs';
import { services } from './domain/services.mjs';
import { partNo, reach, notice } from './components.js';
import { groupCars } from './supplier-components.js';
import { staffSections } from './staff.js';

const minutesSince = at => Math.max(0, Math.round((Date.now() - new Date(at).getTime()) / 60000));
const names = groups => groups.map(g => html`<strong>${g.name}</strong> <span class="ltr">${g.years}</span>`);
const joined = list => list.map((x, i) => html`${i ? t.comma : ''}${x}`);
/** Cars as one line of plain words, for a question. */
export const sayCars = groups => groups.map(g => `${g.name} \u2066${g.years}\u2069`).join(t.comma);

const links = (cls, label, list, current) =>
  html`<nav class="chips ${cls}" aria-label="${label}">
    ${list.map(
      ([key, href, words, n]) =>
        html`<a href="${href}" ${key === current ? html`aria-current="page"` : ''}
          >${words}${n ? html`<b class="count">${n}</b>` : ''}</a
        >`,
    )}
  </nav>`;
export const adminTabs = current =>
  links(
    'desktabs',
    a.tabs,
    (staffSections() ?? Object.keys(a.tab)).map(k => [
      k,
      k === 'home' ? '/admin' : '/admin/' + k,
      k === 'searches' ? a.missed : a.tab[k],
    ]),
    current,
  );
export const choiceChips = (words, current, href, counts = {}) =>
  links(
    '',
    t.filter,
    Object.entries(words).map(([k, said]) => [k, href(k), said, counts[k]]),
    current,
  );

const waits = {
  late: '/admin/orders',
  claims: '/admin/parts',
  fresh: '/admin/parts?show=new',
  missed: '/admin/searches',
  places: '/admin/places',
  errors: '/admin/errors',
};
/** One kind of work: how much of it there is, and the way to it. Nothing waiting is said quietly. */
export const waitCards = counts =>
  html`<ul class="waits">
    ${Object.entries(waits).map(
      ([k, href]) =>
        html`<li>
          <a class="waitcard ${counts[k] ? '' : 'none'}" href="${href}"
            ><b class="much">${counts[k]}</b
            ><span
              ><strong>${a.wait[k][0]}</strong><small>${a.wait[k][1]}</small></span
            >${icon('next')}</a
          >
        </li>`,
    )}
  </ul>`;
const figures = list =>
  html`<dl class="figures">
    ${list.map(
      ([label, value]) =>
        html`<div>
          <dt>${label}</dt>
          <dd>${value}</dd>
        </div>`,
    )}
  </dl>`;
const spell = minutes => (minutes === null ? a.none : a.time(Math.max(1, minutes)));
export const weekFigures = w =>
  figures([
    [a.stats.placed, w.placed],
    [a.stats.delivered, w.delivered],
    [a.stats.stopped, w.stopped],
    [a.stats.answer, spell(w.answerMinutes)],
  ]);
export const supplierFigures = s =>
  figures([
    [a.facts.parts, s.parts],
    [a.facts.open, s.open],
    [a.facts.done, s.done],
    [a.facts.missed, s.missed],
    [a.facts.answer, spell(s.answerMinutes)],
  ]);

/** An order as the site sees it: the part, the shop and where it stands. Never who it is for. */
export const adminOrder = o => {
  const open = ['processing', 'shipped'].includes(o.state);
  return html`<li class="deskorder" data-order="${o.id}">
    <div class="brief">
      ${partPhoto(o.kind)}
      <div>
        <h3>${pick(o.name)} <span class="ltr">×${o.quantity}</span></h3>
        <p class="small muted">
          ${o.manufacturer} ${partNo(o)}${t.comma}${t.condition[o.condition]}<br />${when(o.createdAt)}
        </p>
      </div>
    </div>
    <p class="stands ${o.late ? 'late' : ''}">
      ${icon(o.late ? 'triangle' : 'orders')}<span
        ><strong>${o.late ? a.reason[o.supplierActive ? o.stands : 'suspended'] : t.step[o.step]}</strong><br /><span
          class="small"
          >${a.ago(minutesSince(o.since))}</span
        ></span
      >
    </p>
    <p class="sumline">
      <a class="textlink" href="/admin/suppliers/${o.supplierId}">${o.supplier}</a><span class="price">${money(o.dueMinor)}</span>
    </p>
    ${open ? (o.supplierPhone ? reach(o.supplierPhone) : notice('', a.noPhone)) : ''}
    ${o.state === 'processing' ? html`<button class="textlink" type="button" data-close>${a.close}</button>` : ''}
  </li>`;
};

export const placeTags = p =>
  html`${p.state === 'suggested' ? html`<span class="tag hot">${a.places.suggested}</span>` : ''}${p.state === 'hidden' ? html`<span class="tag">${a.places.hidden}</span>` : ''}${p.wrongNumber ? html`<span class="tag hot">${a.places.wrongNumber(p.wrongNumber)}</span>` : ''}${p.closed ? html`<span class="tag hot">${a.places.closed(p.closed)}</span>` : ''}${p.checkedAt ? html`<span class="tag">${a.places.checked(when(p.checkedAt))}</span>` : ''}`;
/** A place in the directory, or one that wants to be. */
export const placeLine = p =>
  html`<li>
    <a class="partrow" href="/admin/places/${p.id}"
      ><span class="shot mark">${icon('services')}</span>
      <div>
        <h3>${p.name}</h3>
        <p class="small muted">${p.kinds.map(k => pick(services[k])).join(t.comma)}<br />${p.area}${t.comma}${t.gov[p.governorate]}</p>
        <p class="tags">${placeTags(p)}</p>
      </div></a
    >
  </li>`;

export const partTags = p =>
  html`${p.wanted ? html`<span class="tag hot">${a.wanted}</span>` : ''}${p.unchecked ? html`<span class="tag">${a.unchecked}</span>` : ''}${p.hidden ? html`<span class="tag">${a.hidden}</span>` : ''}`;
export const adminPart = p =>
  html`<li>
    <a class="partrow" href="/admin/parts/${p.id}"
      >${partPhoto(p.kind)}
      <div>
        <h3>${pick(p.name)}</h3>
        <p class="small muted">${p.manufacturer} ${partNo(p)}<br />${describe(p.description)}</p>
        ${p.cars ? html`<p class="small">${a.saidBy(p.cars, p.suppliers)}</p>` : ''}
        <p class="tags">${partTags(p)}</p>
      </div></a
    >
  </li>`;
export const sellerLine = o =>
  html`<li>
    <a class="textlink" href="/admin/suppliers/${o.supplierId}">${o.supplier}</a
    ><span class="small muted">${t.condition[o.condition]}${o.status === 'paused' ? html`${t.comma}${t.desk.paused}` : ''}</span
    ><span class="price">${money(o.unitMinor)}</span>
  </li>`;

/** What each supplier says their part fits, as they said it. */
export function claimLines(makes, claims) {
  const shops = group(claims, c => c.supplier);
  return [...shops].map(
    ([shop, cars]) =>
      html`<li>
        <span class="small muted">${shop}</span><br />${joined(names(groupCars(makes, cars)))}
      </li>`,
  );
}
function group(list, key) {
  const out = new Map();
  for (const x of list) out.set(key(x), [...(out.get(key(x)) ?? []), x]);
  return out;
}
/** Reviewed decisions, one line for each source, with the way to take one back. */
export function evidenceLines(makes, evidence) {
  return [...group(evidence, e => [e.status, e.source, e.revision].join('\n'))].map(([, list]) => {
    const [{ status, source, revision }] = list,
      cars = groupCars(makes, list);
    return html`<li>
      <p>
        <span class="fit ${status}">${icon(status === 'verified' ? 'check' : 'triangle')}${status === 'verified' ? a.fits : a.never}</span>
      </p>
      <p>${joined(names(cars))}</p>
      <p class="small muted">${a.source(source)}${t.comma}<span class="ltr">${revision}</span></p>
      <button class="textlink" type="button" data-retract="${list.map(c => c.id).join()}" data-names="${sayCars(cars)}">
        ${a.retract}
      </button>
    </li>`;
  });
}

export const supplierRow = s =>
  html`<li>
    <a class="shoprow" href="/admin/suppliers/${s.id}"
      ><span
        ><strong>${s.name}</strong><small>${a.supplierLine(s.parts, s.open)}</small
        ><span class="tags"
          >${s.status === 'suspended' ? html`<span class="tag">${a.suspended}</span>` : ''}${s.late ? html`<span class="tag hot">${a.lateN(s.late)}</span>` : ''}${s.devices ? '' : html`<span class="tag">${a.devicesNone}</span>`}</span
        ></span
      >${icon('next')}</a
    >
  </li>`;
export const deviceLine = d =>
  html`<li>
    <span
      ><strong>${a.device(d.joined && when(d.joined))}</strong><br /><span class="small muted"
        >${d.alerts ? a.alertsOn : a.alertsOff}</span
      ></span
    ><button class="textlink" type="button" data-drop="${d.id}">${a.drop}</button>
  </li>`;
/** A single-use link, on screen once. `canShare` adds the phone's own way of sending things. */
export const linkCard = (link, canShare) =>
  html`<div class="stack tight" role="status">
    <p>${a.linkOnce}</p>
    <input class="input" id="link" readonly dir="ltr" value="${link}" aria-label="${a.link}" />
    <div class="actions">
      <button class="btn sm" type="button" data-copy>${a.copy}</button>${canShare ? html`<button class="btn plain sm" type="button" data-share>${a.share}</button>` : ''}
    </div>
  </div>`;

export const searchLine = s =>
  html`<li data-term="${s.term}">
    <span><strong>${s.term}</strong><br /><span class="small muted">${a.times(s.times)}${t.comma}${when(s.lastAt)}</span></span
    ><button class="textlink" type="button" data-handled>${a.handled}</button>
  </li>`;

const about = {
  part: ['fit_confirmed', 'fit_ruled_out', 'fit_retracted', 'part_checked', 'part_hidden', 'part_shown'],
  supplier: [
    'supplier_added',
    'supplier_invited',
    'supplier_suspended',
    'supplier_resumed',
    'device_removed',
  ],
};
/** An error from somebody's phone, for whoever repairs it. The words are the machine's own, so they stay in English. */
export const errorLine = e =>
  html`<li>
    <span
      ><strong class="ltr">${e.message}</strong><br /><span class="small muted"
        >${a.times(e.times)}${t.comma}${when(e.lastAt)}<br /><span class="ltr">${e.place} ${e.release}</span></span
      ></span
    ><button class="textlink" type="button" data-settle="${e.id}">${a.errors.settle}</button>
  </li>`;
export const logLine = e => {
  const detail = { ...e.detail, kind: pick(kinds[e.detail.kind]) },
    said = html`<strong>${e.who}</strong> ${Object.hasOwn(a.did, e.action) ? a.did[e.action](detail) : a.did.other_event()}`,
    to = about.part.includes(e.action)
      ? '/admin/parts/'
      : about.supplier.includes(e.action)
        ? '/admin/suppliers/'
        : null;
  return html`<li>
    <span>${to ? html`<a href="${to}${e.subjectId}">${said}</a>` : said}</span
    ><time class="small muted" datetime="${e.at}">${when(e.at)} <span class="ltr">${new Date(e.at).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}</span></time>
  </li>`;
};
export const accessLine = d =>
  html`<li>
    <span
      ><strong>${d.name}</strong>${d.mine ? html` <span class="tag">${a.mine}</span>` : ''}<br /><span
        class="small muted"
        >${a.until(when(d.until))}</span
      ></span
    ><button class="textlink" type="button" data-revoke="${d.id}" ${d.mine ? html`data-mine` : ''} data-name="${d.name}">
      ${a.revoke}
    </button>
  </li>`;
