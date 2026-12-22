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
      live.textContent = '';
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
// Runs an action once per press: the button stays locked until the server answers.
export async function busy(button, label, work) {
  if (button.disabled) return;
  const before = button.textContent;
  button.disabled = true;
  if (label) button.textContent = label;
  try {
    return await work();
  } finally {
    button.disabled = false;
    button.textContent = before;
  }
}
export const fail = e => toast(errorText(e), true);
