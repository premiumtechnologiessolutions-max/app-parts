import { html } from './html.js';
import { store } from './store.js';
import { api } from './api.js';
import { busy, confirmBox, toast, fail } from './ui.js';
const tr = (a, e) => (store.lang === 'ar' ? a : e);
export function referencePanel(entries) {
  const input = (key, label, type = 'text', limit = 80) =>
    html`<label>${label}<input name="${key}" class="input" type="${type}" dir="auto" maxlength="${limit}" required></label>`;
  return html`<section class="panel stack">
 <h2>${tr('أرقام مرجعية موثّقة', 'Reviewed part numbers')}</h2>
 <p class="small muted">${tr('المرجع بيساعد بالبحث. التوافق مع السيارة بدّو مراجعة منفصلة.', 'References help with search. Verify fit separately for each application.')}</p>
 ${entries.map(
   r => html`<article class="receipt stack"><bdi>${r.kind === 'oem' ? 'OEM' : tr('المصنّع', 'Manufacturer')} · ${r.reference}</bdi>
 <p><a href="${r.source}" rel="noopener noreferrer" target="_blank">${r.publisher} · ${r.edition}</a> · ${tr('لغاية', 'through')} <bdi>${r.until}</bdi></p>
 <button type="button" class="textlink" data-withdraw="${r.id}">${tr('اسحب المرجع', 'Withdraw reference')}</button></article>`,
 )}
 <details><summary class="textlink">${tr('أضف مرجع', 'Add reference')}</summary>
 <form data-reference-form class="stack"><label>${tr('نوع الرقم', 'Number type')}<select class="input" name="kind"><option value="oem">OEM</option><option value="manufacturer">${tr('المصنّع', 'Manufacturer')}</option></select></label>
 ${input('reference', tr('رقم القطعة', 'Part reference'))}
 ${input('publisher', tr('الناشر', 'Publisher'), 'text', 120)}
 ${input('edition', tr('إصدار الكتالوغ', 'Catalogue edition'))}
 ${input('source', tr('رابط المصدر', 'Source URL'), 'url', 600)}
 ${input('until', tr('صالح لغاية', 'Valid through'), 'date')}
 <button class="btn">${tr('انشر بعد التدقيق', 'Publish reviewed number')}</button></form></details></section>`;
}
export function bindReferences(root, { params, reload }) {
  const form = root.querySelector('[data-reference-form]');
  const save = (button, body) =>
    busy(button, async () => {
      try {
        await api.publishEntry('numbers/' + params.id, body);
        await reload();
      } catch (e) {
        if (e.status === 422 || e.status === 409)
          toast(
            tr(
              'راجع الرقم والتاريخ والمصدر. ما فيك تكرّر نفس المرجع.',
              'Check the number, date and HTTPS source. Duplicate references are blocked.',
            ),
            true,
          );
        else fail(e);
      }
    });
  form.onsubmit = e => {
    e.preventDefault();
    save(form.querySelector('button'), Object.fromEntries(new FormData(form)));
  };
  for (const b of root.querySelectorAll('[data-withdraw]'))
    b.onclick = async () => {
      if (
        await confirmBox(
          tr('تسحب هالرقم من البحث؟', 'Withdraw this number from search?'),
          tr('اسحب', 'Withdraw'),
        )
      )
        await save(b, { withdraw: b.dataset.withdraw });
    };
}
