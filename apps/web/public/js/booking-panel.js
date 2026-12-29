import { html } from './html.js';
import { store } from './store.js';
import { api } from './api.js';
import { busy, confirmBox, toast, fail } from './ui.js';
const t = (ar, en) => (store.lang === 'ar' ? ar : en);
export function bookingPanel(p) {
  const heading = t('مين بيدير المواعيد؟', 'Who manages appointments?');
  return html`<section class="panel oneform stack" data-booking>
 <h2>${heading}</h2>
 ${
   p.mandate
     ? html`<strong>${p.company}</strong><p>${p.enabled ? t('التفويض ساري لغاية', 'Authorized through') : t('التفويض موقوف أو منتهي', 'Authorization unavailable or expired')} <bdi>${p.expiry}</bdi></p>
 <p>${t('مواعيد مقبلة بحاجة لمتابعة', 'Upcoming requests and bookings')} · ${p.upcoming}</p>
 <p class="small muted">${t('إذا تغيّرت معلومات الكراج أو توقّف التفويض ما بتعود المواعيد متاحة. نسّق مع أصحاب الحجوزات قبل الإيقاف.', 'Changes to the listing or revocation make bookings unavailable. Coordinate with affected drivers before revoking access.')}</p>
 <button type="button" class="btn plain" data-revoke>${t('أوقف التفويض', 'Revoke access')}</button>`
     : p.companies?.length
       ? html`<form class="stack" data-authorize>
 <p class="small muted">${t('بعد التأكّد من هوية الشركة وصلاحيّتها. كل حساب مورّد تابع للشركة بيقدر يدير المواعيد.', 'Verify the organization and its authority first. All its supplier accounts can manage appointments.')}</p>
 <label>${t('الشركة المخوّلة', 'Authorized organization')}<select class="input" name="company" required><option value="">—</option>${p.companies.map(c => html`<option value="${c.id}">${c.name} · ${c.id.slice(0, 8)}</option>`)}</select></label>
 <label>${t('مرجع الموافقة الداخلي من دون معلومات شخصية', 'Internal consent reference without personal data')}<input class="input" name="proof" dir="ltr" minlength="3" maxlength="100" pattern="[a-zA-Z0-9][a-zA-Z0-9_.\\x2f\\x2d]{2,99}" autocomplete="off" required></label>
 <label>${t('آخر نهار للتفويض بتوقيت بيروت', 'Authorized through in Beirut')}<input class="input" type="date" name="until" required></label>
 <button class="btn">${t('فعّل إدارة المواعيد', 'Authorize bookings')}</button></form>`
       : html`<p>${t('تأكد من وجود شركة ناشطة وكراج منشور بخدمة غير الونش.', 'Requires an active organization and a listed, checked location with a service other than towing.')}</p>`
 }
 <p role="alert" data-error></p></section>`;
}
export function bindBooking(root, p, reload) {
  const panel = root.querySelector('[data-booking]');
  const button = panel.querySelector('button');
  const submit = async e => {
    e.preventDefault();
    const form = panel.querySelector('form');
    const selected = form?.elements.company.selectedOptions[0].textContent;
    const question = form
      ? t('تعطي إدارة المواعيد لـ ', 'Authorize booking management for ') + selected + '?'
      : t(
          'أوقف الصلاحية؟ المواعيد المقبلة المتأثرة',
          'Revoke booking access? Affected upcoming appointments',
        ) +
        ' · ' +
        p.upcoming;
    if (!(await confirmBox(question, t('أكّد', 'Confirm'), { stop: !form }))) return;
    await busy(button, async () => {
      try {
        const change = form
          ? { ...Object.fromEntries(new FormData(form)), stamp: p.stamp }
          : { revoke: p.mandate };
        await api.publishEntry('booking/' + p.id, change);
        toast(t('تحدّث التفويض', 'Booking access updated'));
        await reload();
      } catch (e) {
        if ([422, 404, 409].includes(e.status))
          panel.querySelector('[data-error]').textContent = t(
            'راجع الصلاحية ومرجع الموافقة وتاريخها. حدّث الصفحة إذا تغيّر السجلّ.',
            'Check authority, reference and date. Reload if the listing changed.',
          );
        else fail(e);
      }
    });
  };
  if (p.mandate) button.onclick = submit;
  else if (button) panel.querySelector('form').onsubmit = submit;
}
