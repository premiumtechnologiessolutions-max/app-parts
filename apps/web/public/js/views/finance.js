import { html } from '../html.js';
import { api } from '../api.js';
import { store } from '../store.js';
import { busy, toast, fail, confirmBox } from '../ui.js';
import { parseDollars, usdText } from '../domain/money.mjs';
import { gate } from './admin.js';

const isUuid = s => /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(s);
const tr = (ar, en) => (store.lang === 'ar' ? ar : en);
const money = n => html`<bdi dir="ltr">$${usdText(n, { fixed: true, group: true })}</bdi>`;
const path = '/admin/finance';
const link = q => path + '?' + q;
const kindName = k => (k === 'receipt' ? tr('قبض', 'Receipt') : tr('ردّ مبلغ', 'Refund'));
function figures(r) {
  const labels = {
    outstanding: tr('بلا إيصال', 'Unconfirmed'),
    expected: tr('قيمة التسليم', 'Delivered'),
    received: tr('المقبوض', 'Collected'),
    refunded: tr('المردود', 'Refunded'),
    net: tr('الصافي', 'Net collected'),
  };
  return html`<dl class="cash-totals">${Object.entries(labels).map(([k, label]) => html`<div><dt>${label}</dt><dd>${money(r[k])}</dd></div>`)}</dl>`;
}
const note = () =>
  html`<p class="small muted">${tr('المبالغ بالدولار حسب إيصالاتك. تسجيل الإيصال ما بيحوّل مصاري.', 'USD amounts reflect your records. Logging a receipt moves no money.')}</p>`;
function overview(r, go, title) {
  const query = new URLSearchParams({ from: r.from, to: r.to, q: r.q, page: r.page });
  if (r.open) query.set('open', '1');
  const next = n => link(new URLSearchParams({ ...Object.fromEntries(query), page: n }));
  return {
    title,
    body: html`<div class="wrap narrow stack operations">
 <a class="textlink" href="/admin">${tr('الإدارة', 'Administration')}</a>
 <h1>${title}</h1>
 <p>${tr('الدفع عند الاستلام حسب تاريخ التسليم بتوقيت بيروت. الأرقام بتشمل كل الإيصالات المسجّلة لهالطلبات لليوم.', 'Cash on delivery by delivery date in Beirut. Totals include all entries recorded to date for these orders.')}</p>
 <details class="panel" ${r.q || r.open ? html`open` : ''}><summary><bdi>${r.from} → ${r.to}</bdi> · ${tr('فلتر', 'Filters')}</summary>
 <form class="stack" data-filter>
 <label>${tr('من', 'From')}<input class="input" type="date" name="from" value="${r.from}" required></label>
 <label>${tr('لغاية', 'Through')}<input class="input" type="date" name="to" value="${r.to}" required></label>
 <label>${tr('اسم المورّد أو بداية رقم الطلب', 'Supplier or start of order ID')}<input class="input" type="search" name="q" maxlength="80" value="${r.q}"></label>
 <label><input type="checkbox" name="open" value="1" ${r.open ? html`checked` : ''}> ${tr('طلبات بعد ناقصها إيصال', 'Only orders missing receipts')}</label>
 <p role="alert" data-problem></p><button class="btn">${tr('طبّق', 'Apply')}</button><a class="textlink" href="${path}">${tr('آخر ٣٠ يوم', 'Last 30 days')}</a>
 </form></details>
 <section class="panel stack"><h2>${tr('عدد الطلبات', 'Orders')} · ${r.total}</h2>${figures(r.sums)}${note()}</section>
 ${r.items.map(
   v => html`<article class="panel stack">
 <h2><bdi>${v.supplier}</bdi></h2>
 <span><bdi>${v.day} · #${v.id.slice(0, 8)}</bdi></span>
 <p>${tr('قيمة التسليم', 'Delivered')} ${money(v.expected)} · ${v.outstanding === '0' ? tr('الإيصالات مكتملة', 'Fully recorded') : html`${tr('بلا إيصال', 'Unconfirmed')} ${money(v.outstanding)}`}</p>
 <a class="btn plain" data-cash="${v.id}" href="${link(query) + '&id=' + v.id}">${tr('راجع الإيصالات', 'Review receipts')}<span class="sr"> ${v.id.slice(0, 8)}</span></a></article>`,
 )}
 ${r.items.length ? '' : html`<p>${tr('ما في طلبات مسلّمة بهالصفحة. جرّب تغيّر الفترة أو الفلتر.', 'No deliveries on this page. Try a different period or filter.')}</p>`}
 <nav class="actions">${r.page > 1 ? html`<a class="textlink" href="${next(r.page - 1)}">${tr('السابق', 'Previous')}</a>` : ''}${r.page * 12 < r.total ? html`<a class="textlink" href="${next(r.page + 1)}">${tr('التالي', 'Next')}</a>` : ''}</nav>
 </div>`,
    mount(root) {
      root.querySelector('[data-filter]').onsubmit = e => {
        e.preventDefault();
        const filters = new URLSearchParams();
        for (const [key, value] of new FormData(e.target))
          if (typeof value === 'string') filters.append(key, value);
        const diff = Date.parse(filters.get('to')) - Date.parse(filters.get('from'));
        if (
          !(diff >= 0 && diff <= 365 * 86400000) ||
          !['from', 'to'].every(k => /^20\d\d-/.test(filters.get(k)))
        ) {
          root.querySelector('[data-problem]').textContent = tr(
            'حدّد فترة بين يوم و٣٦٦ يوم ضمن ٢٠٠٠ و٢٠٩٩.',
            'Choose 1 to 366 days within 2000–2099.',
          );
          return;
        }
        go(link(filters));
      };
    },
  };
}
function record(r, query, reload, title) {
  const reverseText = tr('عكس القيد', 'Reverse entry');
  const reversed = new Set(r.entries.map(e => e.reverses));
  const choices = [];
  if (r.outstanding !== '0') choices.push(['receipt', kindName('receipt')]);
  if (r.refundable && r.net !== '0') choices.push(['refund', kindName('refund')]);
  for (const e of r.entries)
    if (
      !e.reverses &&
      !reversed.has(e.revision) &&
      (e.kind === 'refund' || BigInt(e.amount) <= BigInt(r.net))
    )
      choices.push([
        String(e.revision),
        reverseText + ' #' + e.revision + ' · ' + kindName(e.kind) + ' · USD ' + usdText(e.amount),
      ]);
  const back = new URLSearchParams(query);
  back.delete('id');
  return {
    title,
    body: html`<div class="wrap narrow stack operations">
 <a class="textlink" href="${link(back)}">${title}</a>
 <h1><bdi>${r.supplier}</bdi></h1>
 <div class="panel stack"><p><bdi dir="ltr">${r.day} · #${r.id.slice(0, 8)}</bdi></p><details><summary>${tr('رقم الطلب الكامل', 'Full order ID')}</summary><bdi dir="ltr">${r.id}</bdi></details>${figures(r)}${note()}</div>
 ${
   !r.editable
     ? html`<p>${tr('حدا تاني لازم يراجع طلباتك وطلبات شركتك.', 'Another owner must review your orders or those of your business.')}</p>`
     : choices.length
       ? html`<form data-ledger class="panel stack">
 <h2>${tr('تسجيل إيصال', 'Record an entry')}</h2>
 <label>${tr('العملية', 'Action')}<select class="input" name="actionType">${choices.map(([value, label]) => html`<option value="${value}">${label}</option>`)}</select></label>
 <label>${tr('المبلغ بالدولار', 'Amount in USD')}<input class="input" name="amount" inputmode="decimal" maxlength="20" dir="ltr" required></label>
 <label>${tr('مرجع الإيصال أو التصحيح', 'Receipt or correction reference')}<input class="input" name="proof" dir="ltr" minlength="3" maxlength="64" required aria-describedby="proof-help" autocomplete="off"></label>
 <p class="small muted" id="proof-help">${tr('بلّش بحرف لاتيني. استعمل رمز فريد من ٣ لـ٦٤ خانة بلا أسماء أو أرقام تلفون.', 'Start with a Latin letter. Use a unique 3–64 character code without names or phone numbers.')}</p>
 <p role="alert" data-problem></p>
 <button class="btn" type="submit">${tr('راجع وسجّل', 'Review and record')}</button></form>`
       : ''
 }
 ${r.refundable ? '' : html`<p class="small muted">${tr('لتسجّل ردّ مبلغ لازم مسؤول تاني يسكّر طلب الإرجاع كمحلول.', 'A different administrator must resolve a return before you can log a refund.')}</p>`}
 <h2>${tr('سجلّ الإيصالات', 'Receipt history')}</h2>
 ${
   r.entries.length
     ? r.entries.map(
         e => html`<article class="panel stack" data-revision="${e.revision}">
 <strong><bdi>#${e.revision}</bdi> · ${e.reverses ? reverseText + ' #' + e.reverses + ' · ' : ''}${kindName(e.kind)} · ${money(e.amount)} ${reversed.has(e.revision) ? tr('· معكوس', '· Reversed') : ''}</strong>
 <div class="cash-proof"><span>${tr('المرجع', 'Reference')} · <bdi dir="ltr" data-proof>${e.proof}</bdi></span><time class="small muted" datetime="${e.at}">${new Date(e.at).toLocaleString(store.lang === 'ar' ? 'ar-LB' : 'en-GB', { timeZone: 'Asia/Beirut', dateStyle: 'medium', timeStyle: 'short' })}</time></div>
 </article>`,
       )
     : tr('ما في إيصالات بعد', 'No receipts yet')
 }
 </div>`,
    mount(root) {
      const form = root.querySelector('[data-ledger]');
      if (!form) return;
      const { amount, actionType, proof } = form.elements;
      const selected = () => r.entries.find(e => e.revision === Number(actionType.value));
      actionType.onchange = () => {
        const e = selected();
        amount.readOnly = !!e;
        amount.value = e ? usdText(e.amount) : '';
      };
      actionType.onchange();
      form.onsubmit = event => {
        event.preventDefault();
        busy(form.querySelector('button'), async () => {
          const error = form.querySelector('[data-problem]');
          error.textContent = '';
          const e = selected(),
            kind = e?.kind ?? actionType.value;
          const body = {
            revision: r.revision,
            kind,
            amount: amount.value,
            proof: proof.value.trim().toUpperCase(),
            reverses: e?.revision,
          };
          const cents = parseDollars(body.amount);
          if (
            !cents ||
            (!e && cents > Number(kind === 'refund' ? r.net : r.outstanding)) ||
            !/^[A-Z][A-Z0-9_./-]{2,63}$/.test(body.proof)
          ) {
            error.textContent = tr(
              'راجع المبلغ المتاح ورمز الإيصال.',
              'Check the available amount and receipt code.',
            );
            return;
          }
          if (
            !(await confirmBox(
              html`${actionType.selectedOptions[0].text} · ${money(cents)} <br><bdi class="cash-code" dir="ltr">${body.proof}</bdi>`,
              tr('أكّد التسجيل', 'Confirm entry'),
            ))
          )
            return;
          try {
            await api.publishEntry('cash/' + r.id, body);
            toast(tr('تسجّل الإيصال', 'Entry recorded'));
            await reload();
          } catch (err) {
            if (err.status === 409)
              error.textContent = tr(
                'المرجع مستعمل أو السجلّ تغيّر. حدّث الصفحة قبل المتابعة.',
                'Reference already used or record changed. Reload before continuing.',
              );
            else if (err.status === 422)
              error.textContent = tr('راجع المبلغ وقرار الإرجاع.', 'Check the amount and return decision.');
            else fail(err);
          }
        });
      };
    },
  };
}
export async function finance({ query, go, reload }) {
  if (!store.admin) return gate();
  const title = tr('التحصيل والمرتجعات', 'Collections and refunds');
  const id = query.get('id');
  if (id && !isUuid(id)) return gate();
  const filters = Object.fromEntries(['from', 'to', 'open', 'page', 'q'].map(k => [k, query.get(k)]));
  try {
    const r = await api.operations(id ? 'cash/' + id : 'cash', id ? {} : filters);
    return id ? record(r, query, reload, title) : overview(r, go, title);
  } catch (err) {
    if (err.status === 404) return gate();
    if (err.status === 422)
      return {
        title,
        body: html`<div class="wrap narrow stack"><h1>${title}</h1><a class="textlink" href="${path}">${tr('فترة غير صالحة. ارجع لآخر ٣٠ يوم.', 'Invalid filter. Return to the last 30 days.')}</a></div>`,
      };
    throw err;
  }
}
