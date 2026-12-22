// Behaviour shared by every screen. Markup lives in components.js.
import { html } from './html.js';
import { t, errorText } from './i18n.js';
export const $ = (s, r = document) => r.querySelector(s);
let timer;
export function toast(message, bad = false) {
  const live = $('.live');
  live.innerHTML = html`<div class="toast ${bad ? 'bad' : ''}">${message}</div>`.s;
  clearTimeout(timer);
  timer = setTimeout(
    () => {
      const box = live.firstElementChild;
      box?.classList.add('gone');
      // Without motion there is no animation to wait for.
      Promise.allSettled(box?.getAnimations().map(a => a.finished) ?? []).then(() => box?.remove());
    },
    bad ? 7000 : 4000,
  );
}
/** `stop` marks a step that takes something away. */
export function confirmBox(question, yes, { stop = true, no = t.back } = {}) {
  return new Promise(done => {
    const d = document.createElement('dialog');
    d.innerHTML =
      html`<form method="dialog"><p id="ask">${question}</p><div class="actions"><button class="btn ${stop ? 'stop' : ''}" value="yes">${yes}</button><button class="btn plain" value="no" autofocus>${no}</button></div></form>`.s;
    d.setAttribute('aria-labelledby', 'ask');
    document.body.append(d);
    d.addEventListener('close', () => {
      d.remove();
      done(d.returnValue === 'yes');
    });
    d.showModal();
  });
}
/** Runs an action once per press: the button shows that it is waiting and stays locked until the answer comes. */
export async function busy(button, work, label) {
  if (button.disabled) return;
  const before = button.innerHTML,
    focused = document.activeElement === button;
  $('.live .bad')?.remove(); // the last failure is no longer news once it is tried again
  button.disabled = true;
  button.setAttribute('aria-busy', 'true');
  if (label) button.textContent = label;
  try {
    return await work();
  } finally {
    button.disabled = false;
    button.removeAttribute('aria-busy');
    if (label) button.innerHTML = before;
    // A locked button drops the keyboard; give it back unless the action moved on.
    if (focused && button.isConnected && document.activeElement === document.body)
      button.focus({ preventScroll: true });
  }
}
export const fail = e => toast(errorText(e), true);
