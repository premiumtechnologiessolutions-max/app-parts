import { html } from '../html.js';
import { store } from '../store.js';
import { api } from '../api.js';
import { busy, toast, fail, confirmBox } from '../ui.js';

import { kinds } from '../domain/taxonomy.mjs';
import { usdText } from '../domain/money.mjs';
import { compressedPhoto } from '../owner-photo.js';
import { carPhoto } from '../visuals.js';
import { gate } from './admin.js';

const tr = (ar, en) => (store.lang === 'ar' ? ar : en);
/** @param {ReturnType<typeof html>|string} [attrs] */
const field = (name, label, value = '', type = 'text', attrs = '', required = true) => html`<label>${label}
<input class="input" name="${name}" type="${type}" value="${value}" dir="auto" ${attrs} ${required ? html`required` : ''}></label>`;
const list = (key, label, chosen, options, locked = false) =>
  html`<label>${label}<select class="input" name="${key}" ${locked ? html`disabled` : ''}>${Object.entries(options).map(([id, text]) => html`<option value="${id}" ${chosen === id ? html`selected` : ''}>${text}</option>`)}</select></label>`;
const yes = (key, label, checked) =>
  html`<label><input type="checkbox" name="${key}" ${checked ? html`checked` : ''}> ${label}</label>`;
const immutable = v => (v.id ? html`readonly` : '');
const covers = () => ({
  b: tr('إلزامي', 'Mandatory'),
  m: tr('ضدّ الغير', 'Third party'),
  t: tr('خسارة كلّية', 'Total loss'),
  a: tr('شامل', 'All risks'),
});
const options = values => Object.fromEntries(values.map(v => [v, v || '—']));
const format = (section, v, plans) => {
  if (section === 'companies')
    return [v.name, v.nameAr === v.name ? '' : v.nameAr].filter(Boolean).join(' · ');
  if (section === 'stock')
    return [v.supplier, v.manufacturer, v.reference, kinds[v.kind]?.[store.lang], v.condition]
      .filter(Boolean)
      .join(' · ');
  if (section === 'vehicles')
    return [v.make, v.model, v.year, v.profile?.trim, v.engine, v.profile?.chassis]
      .filter(Boolean)
      .join(' · ');
  return [plans[v.company]?.name, covers()[v.cover], 'USD ' + v.ceiling.toLocaleString('en-US')].join(' · ');
};
const status = (section, v) => {
  if (section === 'stock')
    return (
      'USD ' +
      usdText(v.unitMinor) +
      ' · ' +
      tr('بالمخزون', 'In stock') +
      ' ' +
      v.stock +
      ' · ' +
      tr('محجوز', 'Reserved') +
      ' ' +
      v.reserved
    );
  if (section === 'companies')
    return (
      v.covers
        .split('')
        .map(k => covers()[k])
        .join(' · ') +
      ' / ' +
      (!v.active
        ? tr('موقوفة', 'Inactive')
        : v.expired
          ? tr('انتهت بتاريخ ', 'Expired ') + v.until
          : v.until
            ? tr('لغاية ', 'Through ') + v.until
            : tr('من الدليل الأساسي', 'Original listing'))
    );
  if (section === 'vehicles') return v.listed ? tr('ظاهر', 'Listed') : tr('مخفي', 'Hidden');
  return 'USD ' + v.premium + ' · ' + (v.active ? v.reviewed + ' → ' + v.until : tr('موقوف', 'Inactive'));
};
function vehicle(v) {
  const p = v.profile ?? {},
    lock = immutable(v);
  return html`${v.id ? carPhoto(v) : ''}
 <p class="small muted">${tr('لجيل أو محرّك مختلف زيد سجلّ جديد لحتّى ما تنتقل أدلّة التوافق.', 'Add a separate record for another generation or engine to keep compatibility evidence separate.')}</p>
 ${field('make', tr('الماركة', 'Make'), v.make, 'text', lock)}
 ${field('model', tr('الموديل', 'Model'), v.model, 'text', lock)}
 ${field('makeAr', tr('الماركة بالعربي', 'Arabic make'), v.makeAr)}
 ${field('modelAr', tr('الموديل بالعربي', 'Arabic model'), v.modelAr)}
 ${field('year', tr('سنة الصنع', 'Build year'), v.year, 'number', html`min="1886" max="${new Date().getFullYear() + 1}" ${lock}`)}
 ${list('body', tr('الهيكل', 'Body'), v.body, { sedan: tr('سيدان', 'Sedan'), hatch: tr('هاتشباك', 'Hatchback'), suv: tr('دفع رباعي / كروس أوفر', 'SUV'), pickup: tr('بيك أب', 'Pickup'), van: tr('فان', 'Van') }, !!v.id)}
 ${field('generation', tr('الجيل', 'Generation'), p.generation, 'text', lock, false)}
 ${field('trim', tr('الفئة', 'Trim'), p.trim, 'text', lock, false)}
 ${field('chassis', tr('رمز الطراز · بلا رقم الشاسيه الشخصي', 'Type code, no personal VIN'), p.chassis, 'text', lock, false)}
 ${field('engine', tr('رمز المحرّك · بيتطلّب الجيل والفئة والطراز', 'Engine code, requires generation, trim and type'), v.engine, 'text', lock, false)}
 ${field('cc', tr('سعة المحرّك بالـ cc', 'Displacement in cc'), p.cc, 'number', html`min="1" max="20000"`, false)}
 ${list('fuel', tr('الوقود', 'Fuel'), p.fuel, { '': '—', petrol: tr('بنزين', 'Petrol'), diesel: tr('مازوت', 'Diesel'), electric: tr('كهربا', 'Electric'), hybrid: tr('هجين', 'Hybrid') })}
 ${list('drive', tr('نظام الدفع', 'Drivetrain'), p.drive, options(['', 'RWD', 'FWD', 'AWD', '4WD']))}
 ${field('source', tr('مصدر المواصفات', 'Specification source'), v.source, v.source?.startsWith('wikidata:') ? 'text' : 'url')}
 <label>${tr('صورة مرخّصة لنفس الطراز والسنة', 'Licensed photo of this exact type and year')}<input class="input" type="file" accept="image/jpeg,image/webp,image/png" name="photo"></label>
 ${field('credit', tr('حقوق الصورة', 'Photo credit'), v.credit ?? '', 'text', html`minlength="2" maxlength="120"`, false)}
 ${v.credit ? yes('remove', tr('احذف الصورة', 'Remove photo'), false) : ''}
 ${yes('listed', tr('ظاهر بالسجلّ', 'List in selector'), v.listed)}`;
}
function companies(v) {
  return html`<p class="small muted">${tr('اسم الشركة الرسمي ثابت لحماية التقييمات. سجّل أي شركة مختلفة بهويّة جديدة.', 'The registered name stays fixed to protect ratings. Add a new record for a different insurer.')}</p>
 ${field('name', tr('اسم الشركة الرسمي', 'Registered name'), v.name, 'text', html`maxlength="90" minlength="2" ${immutable(v)}`)}
 ${field('nameAr', tr('الاسم بالعربي', 'Arabic display name'), v.nameAr, 'text', html`minlength="2" maxlength="90"`)}
 ${field('source', tr('رابط التغطيات الرسمي', 'Official plan URL'), v.source, 'url', html`pattern="https://.+" maxlength="600"`)}
 <fieldset class="stack"><legend>${tr('التغطيات الموثّقة', 'Documented coverage')}</legend>
 ${Object.entries(covers()).map(([key, label]) => yes('plan_' + key, label, v.covers?.includes(key)))}</fieldset>
 ${field('until', tr('صالح لغاية بتوقيت بيروت', 'Valid through in Beirut'), v.until, 'date')}
 <label>${tr('شعار مرخّص للشركة', 'Licensed company logo')}<input class="input" type="file" accept="image/jpeg,image/webp,image/png" name="photo"></label>
 ${field('credit', tr('مصدر الشعار وحقوقه', 'Logo source and credit'), v.credit ?? '', 'text', html`minlength="2" maxlength="120"`, false)}
 ${v.credit ? yes('remove', tr('احذف الشعار المرفوع', 'Remove uploaded logo'), false) : ''}
 ${yes('active', tr('انشر بالدليل', 'List this company'), v.active)}
 <p class="small muted">${tr('إيقاف الشركة أو إزالة تغطية بيوقّف تعرفاتها. إعادة النشر بتتطلّب مراجعة السعر.', 'Removing a company or a cover deactivates its rates. Review them before republishing.')}</p>`;
}
function terms(v, plans) {
  const lock = immutable(v);
  return html`<p class="small muted">${tr('لسيّارات الركّاب الخصوصية. انشر بس من مصدر معتمد وبالدولار الكامل.', 'Private passenger cars. Enter whole USD from an approved source. Dates follow Beirut time.')}</p>
 ${list(
   'company',
   tr('الشركة', 'Company'),
   v.company,
   Object.fromEntries(
     Object.entries(plans)
       .filter(([, p]) => p.listed || p.code === v.company)
       .map(([id, p]) => [id, p.name]),
   ),
   !!v.id,
 )}
 ${list('cover', tr('التغطية', 'Coverage'), v.cover, covers(), !!v.id)}
 ${field('ceiling', tr('سقف التغطية بالدولار', 'Coverage limit in USD'), v.ceiling, 'number', html`min="1" ${lock}`)}
 ${field('premium', tr('القسط السنوي بالدولار', 'Annual premium in USD'), v.premium, 'number', html`min="1" max="999999"`)}
 ${field('source', tr('رابط المصدر', 'Source URL'), v.source, 'url')}
 ${field('reviewed', tr('تاريخ المراجعة', 'Review date'), v.reviewed, 'date')}
 ${field('until', tr('صالح لغاية', 'Valid through'), v.until, 'date')}
 ${yes('active', tr('انشر خلال هالفترة', 'Publish during this period'), v.active)}`;
}
const stock = v => html`
 ${field('price', tr('سعر القطعة بالدولار', 'Unit price in USD'), usdText(v.unitMinor), 'text', html`inputmode="decimal" maxlength="20"`)}
 ${field('newStock', tr('العدد الإجمالي مع المحجوز', 'Total including reserved'), v.stock, 'number', html`min="${v.reserved}" max="9999"`)}
 ${field('reason', tr('سبب التعديل · بلا معلومات شخصية', 'Reason, no personal data'), '', 'text', html`minlength="3" maxlength="180"`)}`;
async function payload(form, section, v) {
  const el = k => form.elements.namedItem(k);
  const value = k => el(k).value.trim();
  const data = { id: v.id, revision: v.revision ?? -1 };
  if (section === 'stock')
    return {
      ...data,
      price: value('price'),
      newStock: Number(value('newStock')),
      stock: v.stock,
      reason: value('reason'),
    };
  data.source = value('source');
  if (section === 'companies')
    return withMedia(el, {
      ...data,
      name: value('name'),
      nameAr: value('nameAr'),
      covers: Object.keys(covers())
        .filter(k => el('plan_' + k).checked)
        .join(''),
      until: value('until'),
      active: el('active').checked,
    });
  if (section === 'terms')
    return {
      ...data,
      company: value('company'),
      cover: value('cover'),
      ceiling: Number(value('ceiling')),
      premium: Number(value('premium')),
      reviewed: value('reviewed'),
      until: value('until'),
      active: el('active').checked,
    };
  for (const k of ['make', 'model', 'makeAr', 'modelAr', 'engine', 'body']) data[k] = value(k);
  data.year = Number(value('year'));
  data.profile = {};
  for (const k of ['generation', 'chassis', 'trim', 'fuel', 'drive']) data.profile[k] = value(k);
  if (value('cc')) data.profile.cc = Number(value('cc'));
  data.listed = el('listed').checked;
  return withMedia(el, data);
}
async function withMedia(el, data) {
  const file = el('photo').files[0];
  if (el('remove')?.checked) data.photo = 'remove';
  else if (file) {
    data.credit = el('credit').value.trim();
    try {
      data.photo = await compressedPhoto(file);
      if (data.photo.length > 240000 || !data.credit) throw Error();
    } catch {
      throw Object.assign(new Error(), { code: 'INVALID_PHOTO' });
    }
  }
  return data;
}
export async function operations({ query, go, reload }) {
  if (!store.admin) return gate();
  const tabs = {
    stock: tr('الأسعار والمخزون', 'Prices and stock'),
    vehicles: tr('السيارات', 'Vehicles'),
    companies: tr('شركات التأمين', 'Insurers'),
    terms: tr('التعرفات', 'Insurance rates'),
  };
  const section = Object.hasOwn(tabs, query.get('section')) ? query.get('section') : 'stock',
    q = query.get('q') || '';
  const title = tr('إدارة المنصّة', 'Platform controls');
  const result = await api.operations(section, { q, page: query.get('page') }).catch(e => {
    if (e.status !== 404) throw e;
  });
  if (!result) return gate();
  const { items, page, more } = result;
  const plans =
    section === 'terms'
      ? Object.fromEntries(
          (await api.operations('directory')).map(p => [
            p.code,
            { ...p, name: store.lang === 'ar' ? p.nameAr : p.name },
          ]),
        )
      : {};
  const demand = section === 'stock' ? await api.operations('demand') : [];
  const link = (n = 1, search = q, tab = section) =>
    '/admin/operations?' + new URLSearchParams({ section: tab, q: search, page: String(n) });
  const add = tr('أضف سجلّ', 'Add record');
  return {
    title,
    body: html`<div class="wrap narrow stack operations">
 <a class="textlink" href="/admin">${tr('الإدارة', 'Administration')}</a><h1>${title}</h1>
 <nav class="policy-types" aria-label="${title}">${Object.entries(tabs).map(([id, label]) => html`<a href="${link(1, '', id)}" ${section === id ? html`aria-current="page"` : ''}>${label}</a>`)}</nav>
 ${demand.length ? html`<details class="panel"><summary>${tr('الطلبات المفتوحة · آخر ٣٠ يوم', 'Open requests · last 30 days')}</summary><p>${tr('الأكثر انتظاراً للردّ · بلا ردّ من مجموع الطلبات', 'Ranked by unanswered requests · unanswered / total')}</p><ul class="rows">${demand.map(r => html`<li><bdi>${r.make} ${r.model} ${r.year}</bdi> · ${kinds[r.kind]?.[store.lang]} <bdi>${r.waiting} / ${r.total}</bdi></li>`)}</ul></details>` : ''}
 <form class="stack" data-search><label>${section === 'vehicles' ? tr('الموديل أو السنة أو الرمز', 'Model, year or code') : section === 'stock' ? tr('المورّد أو رقم القطعة', 'Supplier or part number') : tr('اسم الشركة', 'Company name')}<input class="input" type="search" name="q" maxlength="80" value="${q}"></label><button class="btn plain">${tr('فتّش', 'Search')}</button></form>
 ${section === 'terms' && !Object.values(plans).some(p => p.listed) ? html`<a class="textlink" href="${link(1, '', 'companies')}">${tr('انشر شركة بالأول', 'Publish a company first')}</a>` : section !== 'stock' ? html`<button class="btn" type="button" data-edit="-1">${add}</button>` : ''}
 <section data-editor hidden></section>
 <div data-results class="stack">${items.length ? '' : tr('ما في نتائج', 'No results')}
 ${items.map((v, i) => html`<article class="panel stack"><strong><bdi>${format(section, v, plans)}</bdi></strong><span>${status(section, v)}</span><button type="button" class="btn plain" data-edit="${i}">${tr('عدّل', 'Edit')}<span class="sr"> ${format(section, v, plans)}</span></button></article>`)}
 <div class="actions">${page > 1 ? html`<a class="textlink" href="${link(page - 1)}">${tr('السابق', 'Previous')}</a>` : ''} ${more ? html`<a class="textlink" href="${link(page + 1)}">${tr('التالي', 'Next')}</a>` : ''}</div></div></div>`,
    mount(root) {
      const editor = root.querySelector('[data-editor]'),
        results = root.querySelector('[data-results]');
      root.querySelector('[data-search]').onsubmit = e => {
        e.preventDefault();
        go(link(1, e.target.elements.q.value.trim()));
      };
      for (const button of root.querySelectorAll('[data-edit]'))
        button.onclick = () => {
          const v = items[Number(button.dataset.edit)] ?? {};
          editor.innerHTML =
            html`<form class="panel stack"><h2 tabindex="-1">${v.id ? format(section, v, plans) : add}</h2>
 ${{ vehicles: vehicle, terms, stock, companies }[section](v, plans)}
 <p role="alert" data-problem></p><button class="btn" type="submit">${tr('احفظ التعديلات', 'Save changes')}</button><button type="button" class="btn plain">${tr('إلغاء', 'Cancel')}</button></form>`.s;
          results.hidden = true;
          editor.hidden = false;
          const form = editor.querySelector('form');
          form.querySelector('h2').focus();
          if (section === 'terms') {
            const { company, cover } = form.elements;
            const sync = () => {
              for (const option of cover.options)
                option.disabled = !plans[company.value].covers.includes(option.value);
              if (!v.id && cover.selectedOptions[0]?.disabled) cover.value = plans[company.value].covers[0];
            };
            company.onchange = sync;
            sync();
          }
          form.querySelector('[type=button]').onclick = () => {
            editor.hidden = true;
            results.hidden = false;
            button.focus();
          };
          form.onsubmit = e => {
            e.preventDefault();
            busy(form.querySelector('[type=submit]'), async () => {
              try {
                if (section === 'companies') {
                  const selected = Object.keys(covers()).filter(
                    k => form.elements.namedItem('plan_' + k).checked,
                  );
                  if (!selected.length) {
                    editor.querySelector('[data-problem]').textContent = tr(
                      'اختار تغطية واحدة على الأقل',
                      'Select at least one cover',
                    );
                    return;
                  }
                  if (
                    v.active &&
                    (!form.elements.active.checked || [...v.covers].some(k => !selected.includes(k))) &&
                    !(await confirmBox(
                      tr('التعرفات المتأثّرة رح تتوقّف. متأكّد؟', 'Affected rates will be withdrawn. Continue?'),
                      tr('أكّد', 'Confirm'),
                    ))
                  )
                    return;
                }
                await api.publishEntry(section, await payload(form, section, v));
                toast(tr('انحفظ التعديل', 'Changes saved'));
                await reload();
              } catch (error) {
                const problem = editor.querySelector('[data-problem]');
                if (error.status === 409)
                  problem.textContent = tr(
                    'السجل موجود أو تغيّر. ارجع للنتائج وحدّث الصفحة.',
                    'Duplicate or outdated record. Reload before editing again.',
                  );
                else if (error.code === 'INVALID_PHOTO')
                  problem.textContent = tr(
                    'جرّب صورة أصغر مع حقوق الصورة.',
                    'Use a smaller photo and include a credit.',
                  );
                else if (error.status === 422)
                  problem.textContent = tr(
                    'راجع المبالغ والرموز والتواريخ ورابط المصدر الآمن.',
                    'Check amounts, codes, dates and the HTTPS source.',
                  );
                else fail(error);
              }
            });
          };
        };
    },
  };
}
