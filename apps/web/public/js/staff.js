import { api, ApiError } from './api.js';
import { a } from './admin-words.js';
import { notice } from './components.js';
import { readCode } from './domain/phone.mjs';
import { html } from './html.js';
import { errorText, t } from './i18n.js';
import { store } from './store.js';
import { busy } from './ui.js';

const sections = {
  catalogue: ['home', 'parts', 'searches'],
  orders: ['home', 'orders'],
  network: ['home', 'suppliers', 'places'],
};
let scope = 'full';
export const staffSections = () => sections[scope] ?? null;

const words = {
  ar: {
    setup: 'إعداد تطبيق المصادقة',
    setupHint: 'تواصل مع مسؤول الموقع لتفعيل تطبيق المصادقة لحسابك. بعد التفعيل جرّب مرّة تانية.',
    title: 'تأكيد الدخول إلى الإدارة',
    hint: 'افتح تطبيق المصادقة وأدخل الرمز الحالي من ٦ أرقام.',
    code: 'رمز المصادقة',
    verify: 'تأكيد الدخول',
    invalid: 'أدخل رمز المصادقة من ٦ أرقام.',
    incorrect: 'الرمز غير صالح أو انتهت صلاحيته. جرّب الرمز الجديد من التطبيق.',
    limited: 'محاولات كثيرة. انتظر قليلاً ثم جرّب الرمز الجديد من التطبيق.',
    denied: 'حسابك ما عنده صلاحية لهالقسم.',
    back: 'العودة إلى الإدارة',
  },
  en: {
    setup: 'Set up your authenticator',
    setupHint: 'Contact the site operator to enroll your authenticator. Try again once it’s set up.',
    title: 'Verify staff access',
    hint: 'Open your authenticator app and enter the current 6-digit code.',
    code: 'Authenticator code',
    verify: 'Verify access',
    invalid: 'Enter a 6-digit authenticator code.',
    incorrect: 'The code is incorrect or expired. Try the new code from your app.',
    limited: 'Too many attempts. Wait a little, then try the new code from your app.',
    denied: 'Your account doesn’t have access to this section.',
    back: 'Back to admin',
  },
};

let redeeming;
export async function redeemStaffInvite(token, refresh) {
  if (!token) return (await redeeming) ?? '';
  history.replaceState(history.state, '', location.pathname + location.search);
  redeeming = (async () => {
    try {
      const { name } = await api.adminIn(token);
      await refresh();
      return notice('good', a.joined(name));
    } catch (e) {
      if (e.code !== 'INVITE_UNAVAILABLE') throw e;
      return notice('bad', t.inviteDead);
    }
  })();
  const pending = redeeming;
  try {
    return await pending;
  } finally {
    if (redeeming === pending) redeeming = null;
  }
}

export function checkStaffSession(session, path, note, retry) {
  if (
    !['open', 'enroll', 'code'].includes(session?.status) ||
    (session.status !== 'enroll' && session.scope !== 'full' && !Object.hasOwn(sections, session.scope))
  )
    throw new ApiError('INVALID_RESPONSE', 200);
  const w = words[store.lang];
  if (session.status === 'enroll')
    return {
      title: w.setup,
      body: html`<div class="wrap narrow stack">
        ${note}
        <section class="panel stack">
          <h1>${w.setup}</h1>
          <p>${w.setupHint}</p>
          <button class="btn plain" type="button" data-retry>${t.retry}</button>
        </section>
      </div>`,
    };
  if (session.status === 'code') return staffCode(w, note, retry);
  scope = session.scope;
  const allowed = staffSections(),
    section = path.split('/')[2] || 'home';
  if (allowed && !allowed.includes(section))
    return {
      title: t.admin,
      body: html`<div class="wrap narrow stack">
        <h1>${t.admin}</h1>
        <p>${w.denied}</p>
        <a class="btn plain" href="/admin">${w.back}</a>
      </div>`,
    };
}

function staffCode(w, note, retry) {
  return {
    title: w.title,
    body: html`<div class="wrap narrow stack">
      ${note}
      <form class="panel stack" data-staff-code data-no-draft method="post" novalidate>
        <h1>${w.title}</h1>
        <p id="staff-code-hint">${w.hint}</p>
        <div>
          <label for="staff-code">${w.code}</label>
          <input
            class="input code"
            id="staff-code"
            name="code"
            dir="ltr"
            inputmode="numeric"
            autocomplete="one-time-code"
            maxlength="24"
            aria-describedby="staff-code-hint staff-code-error"
            required
          />
          <p id="staff-code-error" role="alert"></p>
        </div>
        <div class="actions">
          <button class="btn" type="submit">${w.verify}</button>
          <button class="btn plain" type="button" data-retry>${t.retry}</button>
        </div>
      </form>
    </div>`,
    mount(root) {
      const form = root.querySelector('[data-staff-code]'),
        input = root.querySelector('#staff-code'),
        error = root.querySelector('#staff-code-error'),
        submit = form.querySelector('[type=submit]');
      const showError = (message, invalid = false) => {
        input.setAttribute('aria-invalid', String(invalid));
        error.textContent = message;
        input.focus();
      };
      input.oninput = () => {
        input.removeAttribute('aria-invalid');
        error.textContent = '';
      };
      form.onsubmit = async event => {
        event.preventDefault();
        if (submit.disabled) return;
        const value = input.value.replace(/[۰-۹]/g, digit => '۰۱۲۳۴۵۶۷۸۹'.indexOf(digit));
        const code = readCode(value);
        if (!code) return showError(w.invalid, true);
        input.value = '';
        await busy(submit, async () => {
          try {
            await api.staffVerify(code);
          } catch (e) {
            if (!form.isConnected) return;
            if (e.status === 422) showError(w.incorrect, true);
            else if (e.status === 429) showError(w.limited);
            else showError(errorText(e));
            return;
          }
          await retry();
        });
      };
    },
  };
}
