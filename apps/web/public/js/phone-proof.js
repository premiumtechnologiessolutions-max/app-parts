import { api } from './api.js';
import { store } from './store.js';
import { t, errorText } from './i18n.js';
import { $, busy, toast, fail } from './ui.js';
import { proofPanel, againButton } from './components.js';
import { readCode, normalizeLebanesePhone } from './domain/phone.mjs';

const say = (input, code) => {
  const line = $(`#${input.id}-e`);
  line.textContent = code ? errorText({ code }) : '';
  line.hidden = !code;
  code ? input.setAttribute('aria-invalid', 'true') : input.removeAttribute('aria-invalid');
};

/**
 * Walks one order's number from "send me a code" to proved. The order is already with the supplier, so every way
 * out of here is fine and nothing on the screen waits for it. Returns the clean-up.
 */
export function mountPhoneProof(root, order, { second, reload }) {
  let timer, at; // at: when another code may be asked for
  const box = () => $('[data-proof]', root);
  const left = () => Math.max(0, Math.ceil((at - Date.now()) / 1000));
  const wait = seconds => {
    at = Date.now() + seconds * 1000;
    clearInterval(timer);
    timer = setInterval(() => {
      const b = box() && $('[data-send]', box());
      if (b?.matches('.textlink') && !b.hasAttribute('aria-busy')) b.outerHTML = againButton(left()).s;
      if (!left()) clearInterval(timer);
    }, 1000);
  };
  const show = (state, more, focus) => {
    box().outerHTML = proofPanel(state, { phone: order.phone, again: left(), second, ...more }).s;
    box().classList.add('fresh');
    $(focus, box())?.focus();
  };
  const check = async form => {
    const input = form.code,
      code = readCode(input.value);
    if (!code) {
      say(input, 'INVALID_CODE');
      return input.focus();
    }
    await busy($('.btn', form), async () => {
      try {
        await api.checkCode(order.id, code);
        await reload();
        toast(t.proof.done);
      } catch (e) {
        if (!['WRONG_CODE', 'CODE_GONE'].includes(e.code)) return fail(e);
        say(input, e.code);
        input.focus();
        input.select();
      }
    });
  };
  const change = form =>
    busy($('.btn', form), async () => {
      const input = form.newPhone,
        phone = normalizeLebanesePhone(input.value);
      if (!phone) {
        say(input, 'INVALID_PHONE');
        return input.focus();
      }
      try {
        await api.changePhone(order.id, phone, order.version);
        if (store.contact.phone) store.contact = { ...store.contact, phone };
        toast(t.proof.saved);
      } catch (e) {
        fail(e);
        if (e.status !== 409) return;
      }
      await reload();
    });

  const click = e => {
    const b = e.target.closest('[data-proof] button');
    if (!b) return;
    if (b.matches('[data-change]')) show('change', {}, '#newPhone');
    if (b.matches('[data-back]')) show(order.proof, {}, '.btn, .textlink');
    if (b.matches('[data-send]'))
      busy(b, async () => {
        try {
          const sent = await api.askCode(order.id, store.lang);
          order.proof = 'sent';
          wait(sent.again);
          show('sent', { shown: sent.shown }, '#code');
        } catch (x) {
          fail(x);
          if (x.status === 409) await reload(); // proved, changed or sent from another tab
        }
      });
  };
  const submit = e => {
    if (!e.target.closest('[data-proof]')) return;
    e.preventDefault();
    e.target.matches('[data-code]') ? check(e.target) : change(e.target);
  };
  const input = e => {
    if (!e.target.closest('[data-proof]')) return;
    say(e.target, null);
    // The phone fills the code in by itself, or the sixth digit is typed: nothing is left to press.
    if (e.target.name === 'code' && readCode(e.target.value)) check(e.target.form);
  };
  if (order.proof === 'sent') wait(order.codeAgain);
  const on = { click, submit, input };
  for (const [name, f] of Object.entries(on)) root.addEventListener(name, f);
  return () => {
    clearInterval(timer);
    for (const [name, f] of Object.entries(on)) root.removeEventListener(name, f);
  };
}
