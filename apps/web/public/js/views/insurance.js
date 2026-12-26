import { html } from '../html.js';
import { store } from '../store.js';
import { api } from '../api.js';
import { market } from '../domain/market.mjs';
import { icon, makeLogo } from '../visuals.js';
import { toast, fail, busy } from '../ui.js';
const txt = (a, e) => (store.lang === 'ar' ? a : e);
import { plans, example, validAmount, readQuotes, saveQuote, checkedRatings } from '../insurance-data.js';
import { parseDollars } from '../domain/money.mjs';
import { quoteKey } from '../quote-storage.js';

const ratingLabel = (ratings, r) =>
  !ratings
    ? txt('تعذّر تحميل التقييمات', 'Ratings unavailable')
    : r
      ? html`<bdi>★ ${r.score} / 5 · ${r.votes}</bdi> ${txt('تقييم', 'ratings')}`
      : txt('بعد ما في تقييمات', 'No ratings yet');
export async function insurancePage({ query }) {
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
    .filter(k => plans[k]?.covers.includes(kind))
    .sort((a, b) => (['b', 'm'].includes(kind) ? Number(b === 'medgulf') - Number(a === 'medgulf') : 0));
  const ratings = await api
    .ratings()
    .then(checkedRatings)
    .catch(() => null);
  const carName = car ? [car.make, car.model, car.year, car.engine].filter(Boolean).join(' ') : '';
  const message =
    txt('مرحبا بدي عرض تأمين ', 'Hello, please quote ') +
    types[kind] +
    (carName ? ' — ' + carName : '') +
    txt(
      '. قديش القسط السنوي مع الرسوم؟ وشو التحمّل والاستثناءات وخدمة الونش؟',
      '. What is the annual premium with fees, deductible, exclusions and towing coverage?',
    );
  const key = quoteKey(car?.id, kind);
  let amounts = readQuotes(key);
  const locale = store.lang === 'ar' ? 'ar-LB' : 'en-GB';
  const dollars = amount => amount.toLocaleString(locale);
  const link = (href, label) =>
    html`<a class="textlink" target="_blank" rel="noopener noreferrer" href="${href}">${label} ↗</a>`;
  const detail = k => {
    const { name, url, logo } = plans[k],
      r = ratings?.find(x => x.insurer === k),
      price = example(k, kind, car?.body),
      scope = key + '.' + k;
    return html`<article class="policy" data-company="${k}" aria-labelledby="provider-${k}">
     <div class="issuer"><span aria-hidden="true"><img alt="" src="/img/insurance/${logo}"></span>
     <div><h2 id="provider-${k}" dir="ltr">${name}</h2><p class="small muted" data-rating role="status">${ratingLabel(ratings, r)}</p></div></div>
 ${
   price
     ? html`<section class="tariff">
 <table>
 <caption>${txt('مثال من RTF بالدولار', 'RTF example in USD')}</caption>
 <thead><tr><th scope="col">${txt('القسط السنوي', 'Annual premium')}</th><th scope="col">${kind === 'b' ? txt('سقف الإصابات', 'Injury limit') : txt('سقف الأضرار', 'Property limit')}</th></tr></thead>
 <tbody>${price.amounts.map((amount, index) => html`<tr><th scope="row"><bdi>${dollars(amount)}</bdi></th><td><bdi>${dollars(price.limits[index])}</bdi></td></tr>`)}</tbody>
 </table>
 <p class="small">${txt('لسيارة ركّاب خصوصية. أكّد السعر والتغطية قبل الشراء.', 'Private passenger cars. Confirm price and cover before buying.')}</p>
 ${link(price.source, txt('تعرفة RTF', 'RTF tariff'))} <time class="small" datetime="${price.checked}">${new Date(price.checked).toLocaleDateString(locale, { dateStyle: 'medium', timeZone: 'UTC' })}</time></section>`
     : html`<p class="muted">${txt('السعر حسب عرض الشركة', 'Ask the provider for a quote')}</p>`
 }
 ${link(url, txt('التغطية والتواصل', 'Plans & contact'))}
 <details data-remember-open="${scope}"><summary>${txt('سجّل عرض أو قيّم الشركة', 'Save a quote or rate')}<span class="sr"> ${name}</span></summary>
 <form data-quote data-draft="${scope}.quote" novalidate><label>${txt('عرضك السنوي بالدولار', 'Your annual quote in USD')}<input class="input" dir="ltr" type="text" required maxlength="20" aria-describedby="error-${k}" inputmode="decimal" name="premium" value="${amounts[k] ?? ''}"></label>
 <p class="error" id="error-${k}" hidden role="alert"></p><button class="btn sm">${txt('احفظ', 'Save')}</button><button type="button" class="textlink" data-clear>${txt('امحِ', 'Clear')}</button></form>
 ${car || r?.mine ? html`<form data-rate data-draft="${scope}.rating"><label>${txt('كيف كانت تجربتك؟', 'How was your experience?')}<select class="input" name="stars" required><option value="">${txt('اختار تقييم', 'Select rating')}</option>${[5, 4, 3, 2, 1, 0].map(n => html`<option value="${n}" ${r?.mine === n ? html`selected` : ''}>${n ? n + ' / 5 ' + '★'.repeat(n) : txt('احذف تقييمي', 'Remove my rating')}</option>`)}</select></label><button class="btn sm">${txt('ثبّت تقييمي', 'Submit rating')}</button></form>` : html`<a class="textlink" href="/garage/add">${txt('زيد سيّارتك لتقيّم', 'Add your car to rate')}</a>`}</details>
 </article>`;
  };
  return {
    title,
    body: html`<div class="wrap cover-page"><section class="cover-top"><div><span class="eyebrow">${txt('لبنان  /  دليل التأمين', 'LEBANON  /  INSURANCE')}</span><h1>${title}</h1><p>${txt('قارِن نفس نوع التغطية · وخبّي عروضك عَ هالجهاز.', 'Compare like coverage and keep quotes on this device.')}</p></div>
 <a class="my-policy" href="${car ? '/garage/' + car.id : '/garage/add'}">${car ? makeLogo(car.make) : icon('plus')}<span>${car ? html`<bdi>${carName}</bdi><small>${txt('دفتر السيارة وتذكير التجديد', 'Car book & renewal reminder')}</small>` : txt('زيد سيّارتك', 'Add your car')}</span>${icon('next')}</a></section>
 <nav class="policy-types" aria-label="${title}">${Object.entries(types).map(([id, label]) => html`<a href="/insurance?type=${id}" ${id === kind ? html`aria-current="page"` : ''}>${label}</a>`)}</nav><p class="muted">${about[kind]}</p>
 <details class="quote-letter" data-remember-open="${key}.request"><summary>${txt('حضّر رسالة لطلب عرض', 'Prepare a quote request')}</summary><p>${message}</p><button data-copy class="btn sm">${txt('انسخ الرسالة', 'Copy request')}</button></details>
 <div data-summary aria-live="polite"></div>
 <div class="policy-grid">${list.map(detail)}</div>
 <p class="small muted section">${txt('دليل مختصر. منعرض بس التغطيات اللي لقيناها بالمصادر. التقييمات آراء مستخدمين بالتطبيق. ما تحقّقنا من البوالص. تقييم واحد لكل حساب ولكل شركة. عروضك الشخصية بتنحفظ محلياً.', 'Selected providers and documented plans only. One community rating per account and provider. Policy ownership is unverified. Personal quotes stay on this device.')}</p></div>`,
    mount(root) {
      const summary = () => {
        const sorted = list.filter(k => +amounts[k] > 0).sort((x, y) => amounts[x] - amounts[y]);
        root.querySelector('[data-summary]').innerHTML = sorted.length
          ? html`<section class="comparison"><h2>${txt('عروضك من الأرخص', 'Your quotes by price')}</h2>${sorted.map(k => html`<p><bdi>${plans[k].name}</bdi><bdi>USD ${amounts[k]}</bdi></p>`)}<small>${txt('قارن سقف التغطية والتحمّل كمان.', 'Check limits and deductibles too.')}</small></section>`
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
        const field = q.elements.premium,
          error = q.querySelector('.error');
        const warn = message => {
          error.textContent = message;
          error.hidden = !message;
          if (message) field.setAttribute('aria-invalid', 'true');
          else field.removeAttribute('aria-invalid');
        };
        field.oninput = () => warn('');
        const save = amount => {
          try {
            amounts = saveQuote(key, k, amount);
            field.defaultValue = field.value = amount === null ? '' : String(amount);
            warn('');
            summary();
            toast(amount === null ? txt('محينا العرض', 'Quote cleared') : txt('حفظنا العرض', 'Quote saved'));
          } catch {
            toast(txt('ما قدرنا نحفظ عَ هالجهاز', 'Storage unavailable'), true);
          }
        };
        q.onsubmit = e => {
          e.preventDefault();
          const amount = parseDollars(field.value) / 100;
          if (!validAmount(amount)) {
            warn(
              txt(
                'اكتب مبلغ بين ٠٫٠١ و٩٩٩٬٩٩٩ دولار. حطّ خانتين بعد الفاصلة كحدّ أقصى.',
                'Enter USD 0.01 to 999,999 with up to two decimal places.',
              ),
            );
            field.focus();
            return;
          }
          save(amount);
        };
        el.querySelector('[data-clear]').onclick = () => save(null);
        if (rate)
          rate.onsubmit = async e => {
            e.preventDefault();
            const select = rate.elements.stars;
            if (!select.value) return;
            await busy(rate.querySelector('button'), async () => {
              select.disabled = true;
              try {
                const updated = checkedRatings(await api.rate(k, Number(select.value)));
                if (!el.isConnected) return;
                const current = updated.find(x => x.insurer === k);
                el.querySelector('[data-rating]').innerHTML = html`${ratingLabel(updated, current)}`.s;
                const value = String(current?.mine ?? '');
                for (const option of select.options) option.defaultSelected = option.value === value;
                select.value = value;
                toast(
                  current?.mine
                    ? txt('تحدّث التقييم', 'Rating updated')
                    : txt('محينا تقييمك', 'Rating removed'),
                );
              } catch (err) {
                if (el.isConnected) fail(err);
              } finally {
                select.disabled = false;
              }
            });
          };
      }
    },
  };
}
