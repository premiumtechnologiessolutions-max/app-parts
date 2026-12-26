import { html } from '../html.js';
import { store } from '../store.js';
import { api } from '../api.js';
import { market } from '../domain/market.mjs';
import { icon, makeLogo } from '../visuals.js';
import { toast, fail } from '../ui.js';
const txt = (a, e) => (store.lang === 'ar' ? a : e);
const plans = {
  adir: ['ADIR', 'https://car.adirinsurance.com/', 'bmta', 'AD', 'أدير'],
  cumberland: [
    'Cumberland',
    'https://www.cumberland.com.lb/products/motor-insurance/',
    'a',
    'CU',
    'كمبرلاند',
  ],
  fidelity: [
    'Fidelity',
    'https://fidelity.com.lb/en/Products/Auto/Motor-Third-Party-Liability-Private-Car',
    'm',
    'FI',
    'فيديليتي',
  ],
  libano: [
    'Libano-Suisse',
    'https://libano-suisse.com/english/products/individuals/motor-insurance',
    'bmta',
    'LS',
    'ليبانو سويس',
  ],
  medgulf: [
    'MEDGULF',
    'https://www.medgulf.com.lb/products/details/26/motor-vehicle-insurance',
    'bmta',
    'MG',
    'ميدغلف',
  ],
};
const tariff = 'https://www.rtfinsurance.com/en/insurance/auto-insurance';
export async function insurancePage({ query, go }) {
  const car = store.car,
    title = txt('تأمين سيّارتك', 'Car insurance'),
    types = {
      b: txt('إلزامي', 'Mandatory'),
      m: txt('ضدّ الغير', 'Third party'),
      t: txt('خسارة كلّية', 'Total loss'),
      a: txt('شامل', 'All risks'),
    };
  const kind = Object.hasOwn(types, query.get('type')) ? query.get('type') : 'b';
  const about = {
    b: txt(
      'للأذى الجسدي اللي بيلحق بالغير. ما بيغطّي تصليح سيّارتك.',
      'Bodily injury to others. Does not pay for repairs to your car.',
    ),
    m: txt(
      'لأضرار ممتلكات الغير. اسأل عن سقف التغطية والونش.',
      'Property damage to others. Check liability limits and towing.',
    ),
    t: txt(
      'اسأل كيف بيحسبوا قيمة السيارة ونسبة الضرر المطلوبة.',
      'Check how they value your car and define a total loss.',
    ),
    a: txt(
      'اسأل عن التحمّل والسرقة والكوارث والتصليح بالوكالة.',
      'Check deductibles, theft, natural hazards and dealer repairs.',
    ),
  };
  const list = market.insurers
    .filter(k => plans[k][2].includes(kind))
    .sort((a, b) => (['b', 'm'].includes(kind) ? Number(b === 'medgulf') - Number(a === 'medgulf') : 0));
  const ratings = await api.ratings().catch(() => null);
  const carName = car ? [car.make, car.model, car.year, car.engine].filter(Boolean).join(' ') : '';
  const message =
    txt('مرحبا بدي عرض تأمين ', 'Hello, please quote ') +
    types[kind] +
    (carName ? ' — ' + carName : '') +
    txt(
      '. قديش القسط السنوي مع الرسوم؟ وشو التحمّل والاستثناءات وخدمة الونش؟',
      '. What is the annual premium with fees, deductible, exclusions and towing coverage?',
    );
  const key = 'lb.quotes.' + (car?.id ?? 'guest') + '.' + kind;
  let amounts = {};
  try {
    amounts = JSON.parse(localStorage.getItem(key)) || {};
  } catch {
    amounts = {};
  }
  const link = (href, label) =>
    html`<a class="textlink" target="_blank" rel="noopener noreferrer" href="${href}">${label} ↗</a>`;
  const detail = k => {
    const [name, url] = plans[k],
      r = ratings?.find(x => x.insurer === k);
    const eligible =
      k === 'medgulf' &&
      ['b', 'm'].includes(kind) &&
      (!car || !['pickup', 'van'].includes(car.body)) &&
      Date.now() < Date.UTC(2027, 2, 26);
    return html`<article class="policy" data-company="${k}"><div class="issuer"><span aria-hidden="true"><img alt="" src="/img/insurance/${k}.${['fidelity', 'adir'].includes(k) ? 'svg' : 'png'}"></span><div><h2 dir="ltr">${name}</h2><p class="small muted">${!ratings ? txt('تعذّر تحميل التقييمات', 'Ratings unavailable') : r ? html`<bdi>★ ${r.score} / 5 · ${r.votes}</bdi> ${txt('تقييم', 'ratings')}` : txt('بعد ما في تقييمات', 'No ratings yet')}</p></div></div>
 ${eligible ? html`<section class="tariff"><strong>${kind === 'b' ? txt('٤٥ دولار بالسنة', 'USD 45 / year') : txt('٥٥ / ٦٥ أو ٧٥ دولار بالسنة', 'USD 55, 65 or 75 / year')}</strong><p class="small">${kind === 'b' ? txt('سقف إصابات الغير ٥٠٠ ألف دولار.', 'USD 500,000 bodily injury limit.') : txt('سقوف الأضرار بالترتيب ٥٠٠ ألف · ٧٥٠ ألف ومليون دولار.', 'Property limits respectively USD 500k, 750k and 1m.')}</p><p class="small">${txt('لسيارة ركّاب خصوصية عبر RTF. سعر منشور للتوضيح · أكّده قبل الشراء.', 'Private passenger cars through RTF. Published example, confirm before buying.')}</p>${link(tariff, txt('تعرفة RTF', 'RTF tariff'))} <bdi class="small">26 Dec 2026</bdi></section>` : html`<p class="muted">${txt('السعر حسب عرض الشركة', 'Ask the provider for a quote')}</p>`}
 ${link(url, txt('التغطية والتواصل', 'Plans & contact'))}
 <details><summary>${txt('سجّل عرض أو قيّم الشركة', 'Save a quote or rate')}</summary>
 <form data-quote><label>${txt('عرضك السنوي بالدولار', 'Your annual quote in USD')}<input class="input" type="number" min="0.01" step="0.01" max="999999" inputmode="decimal" name="premium" value="${amounts[k] ?? ''}"></label>
 <button class="btn sm">${txt('احفظ', 'Save')}</button><button type="button" class="textlink" data-clear>${txt('امحِ', 'Clear')}</button></form>
 ${car || r?.mine ? html`<form data-rate><label>${txt('كيف كانت تجربتك؟', 'How was your experience?')}<select class="input" name="stars" required><option value="">${txt('اختار تقييم', 'Select rating')}</option>${[5, 4, 3, 2, 1, 0].map(n => html`<option value="${n}" ${r?.mine === n ? html`selected` : ''}>${n ? '★'.repeat(n) : txt('احذف تقييمي', 'Remove my rating')}</option>`)}</select></label><button class="btn sm">${txt('ثبّت تقييمي', 'Submit rating')}</button></form>` : html`<a class="textlink" href="/garage/add">${txt('زيد سيّارتك لتقيّم', 'Add your car to rate')}</a>`}</details>
 </article>`;
  };
  return {
    title,
    body: html`<div class="wrap cover-page"><section class="cover-top"><div><span class="eyebrow">${txt('لبنان  /  دليل التأمين', 'LEBANON  /  INSURANCE')}</span><h1>${title}</h1><p>${txt('قارِن نفس نوع التغطية · وخبّي عروضك عَ هالجهاز.', 'Compare like coverage and keep quotes on this device.')}</p></div>
 <a class="my-policy" href="${car ? '/garage/' + car.id : '/garage/add'}">${car ? makeLogo(car.make) : icon('plus')}<span>${car ? html`<bdi>${carName}</bdi><small>${txt('دفتر السيارة وتذكير التجديد', 'Car book & renewal reminder')}</small>` : txt('زيد سيّارتك', 'Add your car')}</span>${icon('next')}</a></section>
 <nav class="policy-types" aria-label="${title}">${Object.entries(types).map(([id, label]) => html`<a href="/insurance?type=${id}" ${id === kind ? html`aria-current="page"` : ''}>${label}</a>`)}</nav><p class="muted">${about[kind]}</p>
 <details class="quote-letter"><summary>${txt('حضّر رسالة لطلب عرض', 'Prepare a quote request')}</summary><p>${message}</p><button data-copy class="btn sm">${txt('انسخ الرسالة', 'Copy request')}</button></details>
 <div data-summary aria-live="polite"></div>
 <div class="policy-grid">${list.map(detail)}</div>
 <p class="small muted section">${txt('دليل مختصر. منعرض بس التغطيات اللي لقيناها بالمصادر. التقييمات آراء مستخدمين بالتطبيق. ما تحقّقنا من البوالص. تقييم واحد لكل حساب ولكل شركة. عروضك الشخصية بتنحفظ محلياً.', 'Selected providers and documented plans only. One community rating per account and provider. Policy ownership is unverified. Personal quotes stay on this device.')}</p></div>`,
    mount(root) {
      const summary = () => {
        const sorted = list.filter(k => +amounts[k] > 0).sort((x, y) => amounts[x] - amounts[y]);
        root.querySelector('[data-summary]').innerHTML = sorted.length
          ? html`<section class="comparison"><h2>${txt('عروضك من الأرخص', 'Your quotes by price')}</h2>${sorted.map(k => html`<p><bdi>${plans[k][0]}</bdi><bdi>USD ${amounts[k]}</bdi></p>`)}<small>${txt('قارن سقف التغطية والتحمّل كمان.', 'Check limits and deductibles too.')}</small></section>`
              .s
          : '';
      };
      summary();
      root.querySelector('[data-copy]').onclick = async () => {
        try {
          await navigator.clipboard.writeText(message);
          toast(txt('نسخنا الرسالة', 'Copied'));
        } catch {
          toast(txt('حدّد النص وانسخه', 'Select and copy the text'));
        }
      };
      for (const el of root.querySelectorAll('[data-company]')) {
        const k = el.dataset.company,
          q = el.querySelector('[data-quote]'),
          rate = el.querySelector('[data-rate]');
        const save = () => {
          const n = q.elements.premium.valueAsNumber;
          if (n > 0) amounts[k] = n;
          else delete amounts[k];
          try {
            localStorage.setItem(key, JSON.stringify(amounts));
            summary();
            toast(txt('حفظنا التغيير', 'Saved'));
          } catch {
            toast(txt('ما قدرنا نحفظ', 'Storage unavailable'));
          }
        };
        q.onsubmit = e => {
          e.preventDefault();
          save();
        };
        el.querySelector('[data-clear]').onclick = () => {
          q.reset();
          q.elements.premium.value = '';
          save();
        };
        if (rate)
          rate.onsubmit = async e => {
            e.preventDefault();
            try {
              await api.rate(k, Number(rate.elements.stars.value));
              await go('/insurance?type=' + kind, { replace: true });
              toast(txt('تحدّث التقييم', 'Rating updated'));
            } catch (err) {
              fail(err);
            }
          };
      }
    },
  };
}
