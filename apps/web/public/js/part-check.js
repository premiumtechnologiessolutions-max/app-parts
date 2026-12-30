import { html } from './html.js';
import { t, carName, pick, describe } from './i18n.js';
import { store } from './store.js';
import { market } from './domain/market.mjs';
import { requestReference } from './domain/request.mjs';
import { guide } from './domain/guide.mjs';
import { toast } from './ui.js';

const date = value =>
  new Date(value).toLocaleDateString(store.lang === 'ar' ? 'ar-LB-u-nu-latn' : 'en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: market.zone,
  });

// Only vehicle descriptors the driver can inspect before copying. Do not include a nickname, record ID,
// plate, delivery details, personal notes or supplier contact information.
export function question(part, car, condition) {
  const w = t.partCheck;
  return [
    w.ask,
    [carName(car), car.year, car.engine && t.engineSize(car.engine)].filter(Boolean).join(' · '),
    [pick(part.name), part.manufacturer, t.condition[condition]].join(' · '),
    part.partNumber || t.noNumber,
    describe(part.description),
    w.confirm,
    pick(guide[part.kind].match),
  ]
    .filter(Boolean)
    .join('\n');
}

export function partCheck(p, car, first) {
  const w = t.partCheck,
    review = p.fitReview,
    refs = p.references ?? [];
  const params = new URLSearchParams({ kind: p.kind });
  const ref = requestReference(p.partNumber);
  if (ref) params.set('reference', ref);
  const ask = car && first && first.fit !== 'incompatible';
  if (!ask && !refs.length && !review) return '';
  return html`<details class="part-check">
 <summary>${ask ? w.title : w.references}</summary>
 <div class="stack">
  ${
    review
      ? html`<p data-proof><b>${t.basis[review.basis]}</b><br>
    ${review.publisher ? html`<bdi>${review.publisher} · ${review.revision}</bdi><br>` : ''}
    <span class="muted small">${w.reviewed} <bdi>${date(review.reviewedAt)}</bdi></span></p>`
      : ''
  }
  ${
    refs.length
      ? html`<section>
   <h2>${w.references}</h2>
   <ul class="rows">${refs.map(
     r => html`<li data-reference>
     <b>${w[r.kind]} · <bdi dir="ltr">${r.value}</bdi></b>
     <p class="small muted"><bdi>${r.publisher} · ${r.revision}</bdi> · <bdi>${date(r.reviewedAt)}</bdi></p>
   </li>`,
   )}</ul></section>`
      : ''
  }
  <p class="small muted">${w.limit}</p>
  ${
    ask
      ? html`<div class="fit-question">
    <div><label for="fit-question">${w.message}</label><button class="btn sm plain" type="button" data-fit-copy>${w.copy}</button></div>
    <textarea class="input" id="fit-question" readonly data-fit-message rows="8" dir="auto">${question(p, car, first.condition)}</textarea>
   </div>
   <p class="small muted">${w.private}</p>
   <a class="btn plain" data-request-fit href="/requests?${params.toString()}">${w.request}</a>
   <p class="small muted">${w.requestHint}</p>`
      : ''
  }
 </div></details>`;
}
export function mountPartCheck(root, p, car) {
  const note = root.querySelector('[data-fit-message]');
  if (!note) return () => {};
  root.querySelector('[data-fit-copy]').addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(note.value);
      toast(t.partCheck.copied);
    } catch {
      note.focus();
      note.select();
      toast(t.partCheck.manual);
    }
  });
  return condition => {
    note.value = question(p, car, condition);
  };
}
