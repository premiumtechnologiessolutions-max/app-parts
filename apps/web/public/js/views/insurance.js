import { t } from '../i18n.js';
import { html } from '../html.js';
import { store } from '../store.js';
import { api } from '../api.js';
import { market } from '../domain/market.mjs';
import { ownerPhoto } from '../owner-photo.js';
import { icon, makeLogo } from '../visuals.js';
import { toast, fail, busy } from '../ui.js';
const txt = (a, e) => (store.lang === 'ar' ? a : e);
import {
  plans as originals,
  example as illustration,
  tierChange,
  readPolicies,
  savePolicy,
  decimal,
  quoteFromFields,
  quoteExpired,
  checkedRatings,
} from '../insurance-data.js';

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
  const [directory, terms, ratings] = await Promise.all([
    api.insurers().catch(() => null),
    api.terms().catch(() => null),
    api
      .ratings()
      .then(checkedRatings)
      .catch(() => null),
  ]);
  const plans = Object.fromEntries(
    (directory ?? []).map(p => [
      p.code,
      {
        ...p,
        name: txt(p.nameAr, p.name),
        providerName: { en: p.name, ar: p.nameAr },
        logo: originals[p.code]?.logo,
      },
    ]),
  );
  const list = Object.keys(plans)
    .filter(k => plans[k].covers.includes(kind))
    .sort((a, b) =>
      store.demo && ['b', 'm'].includes(kind) ? Number(b === 'medgulf') - Number(a === 'medgulf') : 0,
    );
  function example(company, type, body) {
    if (!terms || ['pickup', 'van'].includes(body)) return null;
    const today = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Beirut' }).format(new Date());
    const rows = terms.filter(
      t => t.company === company && t.cover === type && t.reviewed <= today && t.until >= today,
    );
    if (!rows.length) return store.demo && !plans[company]?.until ? illustration(company, type, body) : null;
    return { rows, amounts: rows.map(r => r.premium), limits: rows.map(r => r.ceiling) };
  }
  const personal = car && ownerPhoto(car.id);
  const carName = car ? [car.make, car.model, car.year, car.engine].filter(Boolean).join(' ') : '';
  // Only public choices cross from the tour. No personal records or garage IDs in links.
  const initialCompany = list.includes(query.get('company')) ? query.get('company') : '';
  const initialSource = example(initialCompany, kind, car?.body);
  const initialTier = initialSource?.limits.findIndex(n => String(n) === query.get('limit')) ?? -1;
  const question = {
    b: txt(
      'شو سقف التعويض عن الإصابات للشخص وللحادث؟',
      'What are the injury limits per person and per accident?',
    ),
    m: txt(
      'شو حدود التعويض لأضرار ممتلكات الغير؟ والونش مشمول؟',
      'What are the limits for damage to other people’s property? Is towing included?',
    ),
    t: txt(
      'كيف بتحدّدوا قيمة السيارة ونسبة الضرر للخسارة الكلّية؟',
      'How do you value the car and set the total loss threshold?',
    ),
    a: txt(
      'السرقة والكوارث والتصليح بالوكالة مشمولين؟',
      'Are theft, natural hazards and dealership repairs covered?',
    ),
  }[kind];
  const requestText = (company, limit) =>
    [
      txt('مرحبا', 'Hello') +
        (company ? ' ' + plans[company].name : '') +
        t.comma +
        txt('بدي عرض تأمين ', 'please quote ') +
        types[kind] +
        (carName ? ' — ' + carName : '') +
        '.',
      limit ? txt('السقف المطلوب ', 'Requested limit ') + 'USD ' + limit.toLocaleString('en-US') + '.' : '',
      txt(
        'قدّيش القسط السنوي مع الرسوم؟ وشو التحمّل والاستثناءات؟',
        'What is the annual premium with fees? What are the deductible and exclusions?',
      ),
      question,
    ]
      .filter(Boolean)
      .join('\n');
  const key = quoteKey(car?.id, kind);
  let quotes = readPolicies(key);
  const words = t.quoteTerms;
  const privacy = store.demo
    ? txt('عروض التجربة مؤقّتة. ما بينبعت شي للشركات.', 'Temporary demo quotes. Nothing goes to insurers.')
    : words.local;
  const validity = txt('آخر يوم للعرض', 'Valid through');
  const expired = txt('انتهت الصلاحية · اطلب عرض جديد', 'Expired · request a new quote');
  const validHint = txt('الصلاحية مش محدّدة', 'Validity unknown');
  const locale = store.lang === 'ar' ? 'ar-LB' : 'en-GB';
  const dollars = amount => amount.toLocaleString(locale);
  const link = (href, label) =>
    html`<a class="textlink" target="_blank" rel="noopener noreferrer" href="${href}">${label} ↗</a>`;
  const detail = k => {
    const { name, url, logo, mark, credit, revision } = plans[k],
      artwork = mark
        ? '/v1/shop/insurer-mark/' + mark + '?v=' + revision
        : logo
          ? '/img/insurance/' + logo
          : null,
      r = ratings?.find(x => x.insurer === k),
      price = example(k, kind, car?.body),
      scope = key + '.' + k;
    return html`<article class="policy" data-company="${k}" aria-labelledby="provider-${k}">
     <div class="issuer"><span aria-hidden="true">${artwork ? html`<img alt="" src="${artwork}" loading="lazy">` : icon('admin')}</span>
     <div><h2 id="provider-${k}" dir="auto">${name}</h2><p class="small muted" data-rating role="status">${ratingLabel(ratings, r)}</p></div></div>
 ${credit ? html`<small class="muted">${txt('حقوق الشعار', 'Logo credit')} · <bdi>${credit}</bdi></small>` : ''}
 ${
   price
     ? html`<section class="tariff">
 ${price.amounts.length > 1 ? html`<p class="small">${t.coverChoice.prompt}</p>` : ''}
 <table>
 <caption>${'rows' in price ? txt('تعرفة منشورة بالدولار', 'Published rates in USD') : txt('مثال من RTF بالدولار', 'RTF example in USD')}</caption>
 <thead><tr><th scope="col">${txt('القسط السنوي', 'Annual premium')}</th><th scope="col">${kind === 'b' ? txt('سقف الإصابات', 'Injury limit') : kind === 'm' ? txt('سقف الأضرار', 'Property limit') : txt('سقف التغطية', 'Coverage limit')}</th></tr></thead>
 <tbody>${price.amounts.map((amount, index) => html`<tr><th scope="row"><bdi>${dollars(amount)}</bdi></th><td>${price.limits.length === 1 ? html`<bdi>${dollars(price.limits[index])}</bdi>` : html`<button type="button" data-limit="${index}" aria-pressed="${index === 0}"><bdi>${dollars(price.limits[index])}</bdi></button>`}</td></tr>`)}</tbody>
 </table>
 ${price.amounts.length > 1 ? html`<p class="small" data-difference role="status">${t.coverChoice.first}</p>` : ''}
 <p class="small">${txt('لسيارة ركّاب خصوصية. أكّد السعر والتغطية قبل الشراء.', 'Private passenger cars. Confirm price and cover before buying.')}</p>
 ${'rows' in price ? price.rows.map(row => html`<p class="small">${link(row.source, txt('المصدر', 'Source') + ' · USD ' + dollars(row.ceiling))} · ${txt('لغاية', 'through')} <bdi>${row.until}</bdi></p>`) : html`${link(price.source, txt('تعرفة RTF', 'RTF tariff'))} <time class="small" datetime="${price.checked}">${new Date(price.checked).toLocaleDateString(locale, { dateStyle: 'medium', timeZone: 'UTC' })}</time>`}</section>`
     : ''
 }
 <div class="policy-actions">
 <button type="button" data-prepare class="btn plain sm">${icon('draft')}${txt('حضّر طلب عرض', 'Draft request')}<span class="sr"> ${name}</span></button>
 <a class="provider-url" target="_blank" rel="noopener noreferrer" href="${url}">${txt('موقع الشركة', 'Website')}<span class="sr"> ${name}</span>${icon('external')}</a></div>
 <details data-remember-open="${scope}"><summary>${txt('سجّل عرض أو قيّم الشركة', 'Save a quote or rate')}<span class="sr"> ${name}</span>${icon('down')}</summary>
 <form data-quote data-draft="${scope}.quote" novalidate><label>${txt('عرضك السنوي بالدولار', 'Your annual quote in USD')}<input class="input" dir="ltr" type="text" required maxlength="20" aria-describedby="error-${k}" inputmode="decimal" name="premium" value="${decimal(quotes[k]?.premium)}"></label>
 <p class="small muted">${words.hint}</p>
 ${['deductible', 'limit'].map(f => html`<label>${words[f]}<input class="input" dir="ltr" inputmode="decimal" maxlength="20" aria-describedby="error-${k}" name="${f}" value="${decimal(quotes[k]?.[f])}"></label>`)}
 <label>${validity}<input class="input" name="validUntil" type="date" dir="ltr" value="${quotes[k]?.validUntil ?? ''}" aria-describedby="error-${k}"></label>
 <label>${words.exclusions}<textarea class="input" name="exclusions" maxlength="200" dir="auto">${quotes[k]?.exclusions ?? ''}</textarea></label>
 <p class="small muted">${privacy}</p>
 <p class="error" id="error-${k}" hidden role="alert"></p><button class="btn sm">${txt('احفظ', 'Save')}</button><button type="button" class="textlink" data-clear>${txt('امحِ', 'Clear')}</button><button type="button" class="textlink" data-request ${quotes[k] ? html`hidden` : ''}>${words.mark}</button></form>
 ${car || r?.mine ? html`<form data-rate data-draft="${scope}.rating"><label>${txt('كيف كانت تجربتك؟', 'How was your experience?')}<select class="input" name="stars" required><option value="">${txt('اختار تقييم', 'Select rating')}</option>${[5, 4, 3, 2, 1, 0].map(n => html`<option value="${n}" ${r?.mine === n ? html`selected` : ''}>${n ? n + ' / 5 ' + '★'.repeat(n) : txt('احذف تقييمي', 'Remove my rating')}</option>`)}</select></label><button class="btn sm">${txt('ثبّت تقييمي', 'Submit rating')}</button></form>` : html`<a class="textlink" href="/garage/add">${txt('زيد سيّارتك لتقيّم', 'Add your car to rate')}</a>`}</details>
 </article>`;
  };
  const cleared = txt('محينا العرض', 'Quote cleared');
  const storageUnavailable = txt('ما قدرنا نحفظ عَ هالجهاز', 'Storage unavailable');
  const clearQuote = txt('امحِ العرض', 'Clear quote');
  const summary = () => {
    // Keep comparisons in directory order even when a tour example is featured first.
    const saved = [
      ...Object.keys(plans).filter(k => quotes[k]),
      ...Object.keys(quotes).filter(k => !Object.hasOwn(plans, k)),
    ];
    if (!saved.length) return '';
    return html`<section class="comparison"><h2 tabindex="-1">${words.title}</h2>
 <div class="terms-grid">${saved.map(k => {
   const q = quotes[k];
   const name =
     plans[k]?.name ??
     q.providerName?.[store.lang] ??
     originals[k]?.name ??
     txt('عرض من شركة غير مدرجة', 'Quote from an unlisted insurer');
   const availability = !directory
     ? txt('دليل الشركات مش متاح هلّق', 'Provider directory unavailable')
     : !plans[k]
       ? txt('الشركة مش مدرجة هلّق', 'Provider no longer listed')
       : !list.includes(k)
         ? txt('هالتغطية مش مدرجة لهالشركة هلّق', 'Coverage no longer listed for this provider')
         : '';
   return html`<section data-saved-quote="${k}"><h3 dir="auto">${name}</h3>
   ${availability ? html`<p class="small muted" data-quote-availability>${availability}</p>` : ''}
   ${q.state === 'received' ? html`<p class="small" data-validity>${!q.validUntil ? validHint : html`<strong>${quoteExpired(q, market.zone) ? expired : validity}</strong> · <bdi>${q.validUntil}</bdi>`}</p>` : ''}
   ${q.state === 'requested' ? html`<strong>${words.pending}</strong>` : html`<dl>${['premium', 'deductible', 'limit', 'exclusions'].map(f => html`<dt>${words[f]}</dt><dd dir="auto">${f === 'exclusions' ? q.exclusions || words.unknown : q[f] == null ? words.unknown : html`<bdi>USD ${decimal(q[f])}</bdi>`}</dd>`)}</dl>`}
   ${q.recorded ? html`<small>${words.date} · ${new Date(q.recorded).toLocaleDateString(locale, { timeZone: market.zone })}</small>` : ''}
   ${availability ? html`<button type="button" class="textlink" data-clear-saved-quote="${k}">${clearQuote}<span class="sr"> · ${name}</span></button>` : ''}</section>`;
 })}</div><small>${privacy}</small></section>`;
  };
  return {
    title,
    body: html`<div class="wrap cover-page"><section class="cover-top"><div><span class="eyebrow">${txt('لبنان  /  دليل التأمين', 'LEBANON  /  INSURANCE')}</span><h1>${title}</h1><p>${txt('اختار التغطية وقارن عروض الشركات.', 'Choose your cover and compare quotes.')}</p></div>
 <a class="my-policy" href="${car ? '/garage/' + car.id : '/garage/add'}">${personal ? html`<img class="policy-photo" src="${personal}" alt="">` : car ? makeLogo(car.make) : icon('plus')}<span>${car ? html`<bdi>${carName}</bdi><small>${txt('دفتر السيارة وتذكير التجديد', 'Car book & renewal reminder')}</small>` : txt('زيد سيّارتك', 'Add your car')}</span>${icon('next')}</a></section>
 <nav class="policy-types" aria-label="${title}">${Object.entries(types).map(([id, label]) => html`<a href="/insurance?type=${id}" ${id === kind ? html`aria-current="page"` : ''}>${label}</a>`)}</nav><p class="cover-guide">${icon('admin')}${about[kind]}</p>
 <details class="quote-letter" data-remember-open="${key}.request"><summary>${icon('draft')}${txt('حضّر رسالة لطلب عرض', 'Prepare a quote request')}${icon('down')}</summary>
 <div class="draft-body">
 <div class="request-options">
 <label>${txt('شركة التأمين', 'Insurance company')}<select class="input" data-recipient>
 <option value="">${txt('طلب عام', 'General enquiry')}</option>${list.map(k => html`<option value="${k}">${plans[k].name}</option>`)}
 </select></label>
 <label hidden data-ceiling>${txt('السقف المطلوب بالدولار', 'Requested limit in USD')}<select class="input" data-request-limit></select></label></div>
 <div class="draft-text"><p role="status" data-letter dir="auto"></p>
 <div class="draft-footer"><small class="muted">${txt('النسخ ما بيبعت الرسالة للشركة.', 'Copying won’t send the message.')}</small>
 <button data-copy class="btn sm">${icon('copy')}${txt('انسخ الرسالة', 'Copy request')}</button></div></div></div></details>
 <div data-summary aria-live="polite">${summary()}</div>
 ${directory ? (list.length ? '' : html`<p role="status">${txt('بعد ما في شركة منشورة لهالتغطية.', 'No providers listed for this coverage yet.')}</p>`) : html`<div data-insurer-directory><p role="alert">${txt('ما قدرنا نحمّل دليل الشركات.', 'The provider directory could not be loaded.')}</p><button type="button" class="textlink" data-retry>${txt('جرّب مرّة تانية', 'Retry directory')}</button></div>`}
 ${terms ? '' : html`<p role="status">${txt('ما قدرنا نحمّل التعرفات', 'Rates unavailable')}</p>`}${list.length ? html`<div class="directory-heading"><h2>${txt('شركات التأمين', 'Insurance providers')}</h2>${terms && list.some(k => !example(k, kind, car?.body)) ? html`<p class="small muted">${txt('ما في سعر منشور؟ اطلب عرض من الشركة.', 'For unlisted prices, request a quote from the provider.')}</p>` : ''}</div>` : ''}
 <div class="policy-grid">${list.map(detail)}</div>
 <p class="small muted section">${txt('دليل مختصر. منعرض بس التغطيات اللي لقيناها بالمصادر. التقييمات آراء مستخدمين بالتطبيق. ما تحقّقنا من البوالص. تقييم واحد لكل حساب ولكل شركة. عروضك الشخصية بتنحفظ محلياً.', 'Selected providers and documented plans only. One community rating per account and provider. Policy ownership is unverified. Personal quotes stay on this device.')}</p></div>`,
    mount(root) {
      const letter = root.querySelector('.quote-letter');
      const summaryPanel = root.querySelector('[data-summary]');
      const updateSummary = () => (summaryPanel.innerHTML = html`${summary()}`.s);
      summaryPanel.onclick = e => {
        const button = e.target.closest('[data-clear-saved-quote]');
        if (!button) return;
        try {
          quotes = savePolicy(key, button.dataset.clearSavedQuote, null);
          updateSummary();
          (summaryPanel.querySelector('h2') ?? letter.querySelector('summary')).focus({
            preventScroll: true,
          });
          toast(cleared);
        } catch {
          toast(storageUnavailable, true);
        }
      };
      const recipient = letter.querySelector('[data-recipient]');
      const ceiling = letter.querySelector('[data-request-limit]');
      const note = letter.querySelector('[data-letter]');
      const selectedTier = el =>
        Number(el?.querySelector('[data-limit][aria-pressed=true]')?.dataset.limit ?? 0);
      const renderRequest = (company, index) => {
        const source = example(company, kind, car?.body);
        const limit = source?.limits[index];
        recipient.value = company;
        letter.querySelector('[data-ceiling]').hidden = !source;
        ceiling.innerHTML = source
          ? source.limits
              .map(
                (amount, i) =>
                  html`<option value="${i}" ${index === i ? html`selected` : ''}>${amount.toLocaleString('en-US')}</option>`
                    .s,
              )
              .join('')
          : '';
        note.textContent = requestText(company, limit);
        // Keep a language switch or reload on the same public options. Never serialize the draft or car.
        if (company || query.has('company') || query.has('limit')) {
          const options = new URLSearchParams({ type: kind });
          if (company) options.set('company', company);
          if (limit) options.set('limit', String(limit));
          history.replaceState(history.state, '', '/insurance?' + options);
          query = options;
        }
      };
      const companyCard = k => (k ? root.querySelector('[data-company="' + k + '"]') : null);
      const selectTier = (el, index) => {
        const k = el.dataset.company;
        const source = example(k, kind, car?.body);
        const destination = el.querySelector('[data-difference]');
        if (!source) {
          const tariff = el.querySelector('.tariff');
          if (tariff) tariff.textContent = t.coverChoice.expired;
        } else if (destination) {
          const delta = source.amounts[index] < source.amounts[0] ? null : tierChange(source, index);
          for (const item of el.querySelectorAll('[data-limit]'))
            item.setAttribute('aria-pressed', String(Number(item.dataset.limit) === index));
          destination.innerHTML = !delta
            ? html`${txt('القسط السنوي', 'Annual premium')} <bdi>USD ${dollars(source.amounts[index])}</bdi>`
                .s
            : index
              ? html`${t.coverChoice.extra} <bdi dir="ltr">USD ${dollars(delta.premium)}</bdi> ${t.coverChoice.more} <bdi dir="ltr">USD ${dollars(delta.limit)}</bdi>`
                  .s
              : html`${t.coverChoice.first}`.s;
        }
        renderRequest(k, index);
      };
      if (initialCompany && initialTier >= 0) selectTier(companyCard(initialCompany), initialTier);
      else renderRequest(initialCompany, 0);
      recipient.onchange = () => renderRequest(recipient.value, selectedTier(companyCard(recipient.value)));
      ceiling.onchange = () => selectTier(companyCard(recipient.value), Number(ceiling.value));
      root.querySelector('[data-copy]').onclick = async () => {
        if (ceiling.options.length && !example(recipient.value, kind, car?.body)) {
          selectTier(companyCard(recipient.value), 0);
          toast(t.coverChoice.expired, true);
          return;
        }
        try {
          await navigator.clipboard.writeText(note.textContent);
          toast(txt('نسخنا الرسالة', 'Copied'));
        } catch {
          const range = document.createRange();
          range.selectNodeContents(note);
          const selection = window.getSelection();
          selection?.removeAllRanges();
          selection?.addRange(range);
          toast(txt('انسخ النص المحدّد', 'Copy the selected text'));
        }
      };
      for (const el of root.querySelectorAll('[data-company]')) {
        const k = el.dataset.company,
          q = el.querySelector('[data-quote]'),
          rate = el.querySelector('[data-rate]');
        for (const button of el.querySelectorAll('[data-limit]'))
          button.onclick = () => selectTier(el, Number(button.dataset.limit));
        el.querySelector('[data-prepare]').onclick = () => {
          selectTier(el, selectedTier(el));
          letter.open = true;
          recipient.focus({ preventScroll: true });
          letter.scrollIntoView({ block: 'center' });
        };
        const field = q.elements.premium,
          error = q.querySelector('.error');
        const pending = q.querySelector('[data-request]');
        const warn = (message, input) => {
          error.textContent = message;
          error.hidden = !message;
          for (const e of q.elements) e.removeAttribute('aria-invalid');
          if (input) {
            input.setAttribute('aria-invalid', 'true');
            input.focus();
          }
        };
        q.oninput = () => warn('');
        const save = record => {
          try {
            quotes = savePolicy(key, k, record && { ...record, providerName: plans[k].providerName });
            for (const f of ['premium', 'deductible', 'limit', 'exclusions', 'validUntil']) {
              const input = q.elements[f];
              input.defaultValue = input.value = ['exclusions', 'validUntil'].includes(f)
                ? (record?.[f] ?? '')
                : decimal(record?.[f]);
            }
            pending.hidden = !!record;
            warn('');
            updateSummary();
            toast(
              !record
                ? cleared
                : record.state === 'requested'
                  ? words.pending
                  : txt('حفظنا العرض', 'Quote saved'),
            );
          } catch {
            toast(storageUnavailable, true);
          }
        };
        pending.onclick = () => {
          if (!quotes[k] && !Array.from(q.elements).some(e => e.name && e.value))
            save({
              state: 'requested',
              recorded: new Date().toISOString(),
              premium: null,
              deductible: null,
              limit: null,
              exclusions: '',
            });
          else warn(words.hint, field);
        };
        q.onsubmit = e => {
          e.preventDefault();
          const values = new FormData(q);
          const field = name => String(values.get(name) ?? '');
          const result = quoteFromFields({
            premium: field('premium'),
            deductible: field('deductible'),
            limit: field('limit'),
            validUntil: field('validUntil'),
            exclusions: field('exclusions'),
          });
          if ('error' in result) {
            const input = q.elements[result.error];
            return warn(
              result.error === 'premium'
                ? txt('اكتب مبلغ بين ٠٫٠١ و٩٩٩٬٩٩٩ دولار.', 'Enter USD 0.01 to 999,999.') + ' ' + words.error
                : result.error === 'validUntil'
                  ? txt('تأكّد من تاريخ العرض', 'Check the date')
                  : words.error,
              input,
            );
          }
          if (q.elements.validUntil.validity.badInput)
            return warn(txt('تأكّد من تاريخ العرض', 'Check the date'), q.elements.validUntil);
          save(result.record);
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
