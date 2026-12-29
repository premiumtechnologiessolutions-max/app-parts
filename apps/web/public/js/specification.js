import { html } from './html.js';
import { store } from './store.js';
import { t } from './i18n.js';
const txt = (ar, en) => (store.lang === 'ar' ? ar : en);

export function choicesFor(cars, step) {
  return html`<div class="stack">
 <p class="small muted">${txt('طابق رمز المحرّك ورقم الطراز مع لوحة المصنع. إذا ما معك الرموز اختار «مش أكيد».', 'Match the type and engine codes on the build plate. Choose “Not sure” if you cannot confirm them.')}</p>
 ${cars.map(
   c => html`<a class="panel type-choice" href="${step({ variant: c.id })}"><strong><bdi>${c.engine ? [c.profile?.generation, c.profile?.trim, c.profile?.fuel && fuel(c.profile.fuel)].filter(Boolean).join(' · ') || c.model : t.engineUnsure}</bdi></strong>
 ${c.engine ? html`<span>${txt('رمز المحرّك', 'Engine')} <bdi>${c.engine}</bdi> ${c.profile?.chassis ? html` · ${txt('الطراز', 'Type')} <bdi>${c.profile.chassis}</bdi>` : ''}</span>` : ''}</a>`,
 )}
 </div>`;
}
const fuel = key =>
  ({
    petrol: txt('بنزين', 'Petrol'),
    diesel: txt('مازوت', 'Diesel'),
    hybrid: txt('هجين', 'Hybrid'),
    electric: txt('كهربا', 'Electric'),
  })[key];
export function specification(car) {
  const p = car.profile ?? {};
  const ref = p.reference || car.source;
  const cc = p.change && car.year > Number(p.change.month.slice(0, 4)) ? p.change.cc : p.cc;
  const details = [
    [txt('الجيل والفئة', 'Series and trim'), [p.generation, p.trim].filter(Boolean).join(' · ')],
    [txt('رمز الطراز', 'Type code'), p.chassis],
    [txt('رمز المحرّك', 'Engine code'), car.engine],
    [txt('الوقود', 'Fuel'), fuel(p.fuel)],
    [txt('السعة', 'Displacement'), cc && cc + ' cc'],
    [txt('الدفع', 'Drive'), p.drive],
  ].filter(([, value]) => value);
  const show = details.length > 1 || p.hint;
  return html`${car.credit ? html`<small>© ${car.credit}</small>` : ''}
 ${
   show
     ? html`<section class="receipt type-details">
 <strong>${p.hint ? txt('دليل لتحديد السنة', 'Year guide') : txt('مواصفات الطراز', 'Type details')}</strong>
 ${!p.hint ? html`<dl class="facts">${details.map(([label, val]) => html`<dt>${label}</dt><dd><bdi>${val}</bdi></dd>`)}</dl>` : ''}
 ${p.start ? html`<span>${txt('فترة الإنتاج', 'Production')} <bdi dir="ltr">${p.start} – ${p.end}</bdi></span>` : ''}
 ${p.change && car.year === Number(p.change.month.slice(0, 4)) ? html`<span>${txt('تغيّرت السعة إلى', 'Displacement changed to')} <bdi>${p.change.cc} cc · ${p.change.month}</bdi></span>` : ''}
 ${p.gearboxes?.length ? html`<span>${txt('خيارات القير خلال فترة الإنتاج', 'Transmissions across the production run')} <bdi>${p.gearboxes.join(' / ')}</bdi></span>` : ''}
 ${p.hint === 'Japan' ? html`<span>${txt('آخر إطلاق جيل باليابان قبل هالسنة أو خلالها', 'Latest Japan launch by this year')} ${p.launched}</span>` : ''}
 ${p.hint === 'advert' ? txt('السنة بحسب إعلان بيع بلبنان.', 'Year from a Lebanese classified ad.') : ''}
 <small>${txt('تأكّد من لوحة المصنع. توافق القطعة بدّو تدقيق منفصل.', 'Check the build plate. Part compatibility needs separate verification.')}</small>
 ${ref?.startsWith('https://') ? html`<a class="textlink" href="${ref}" target="_blank" rel="noopener noreferrer">${txt('راجع المصدر', 'View source')}</a>` : ''}
 </section>`
     : ''
 }`;
}
