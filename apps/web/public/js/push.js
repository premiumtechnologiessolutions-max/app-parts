import { api } from './api.js';
import { store } from './store.js';

// Notifications for this device. The server encrypts each one; the browser's own push service only carries it.
export const apple =
  typeof navigator !== 'undefined' &&
  (/iP(hone|ad|od)/.test(navigator.userAgent) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1));
export const installed = () =>
  matchMedia('(display-mode: standalone)').matches ||
  ('standalone' in navigator && navigator.standalone === true);
const plain = buffer =>
  btoa(String.fromCharCode(...new Uint8Array(buffer)))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
const bytes = key => Uint8Array.from(atob(key.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
const worker = async () =>
  (await navigator.serviceWorker.getRegistration()) ? navigator.serviceWorker.ready : null;

/** on, off, denied, install (iPhone, not on the home screen yet), unsupported, or unavailable on this site. */
export async function pushState() {
  if (!store.pushKey) return 'unavailable';
  if (apple && !installed()) return 'install';
  if (!('serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window))
    return 'unsupported';
  if (Notification.permission === 'denied') return 'denied';
  const w = await worker();
  if (!w) return 'unsupported';
  return Notification.permission === 'granted' && (await w.pushManager.getSubscription()) ? 'on' : 'off';
}
async function subscribe() {
  const { pushManager } = await worker();
  let s = await pushManager.getSubscription();
  // The site's key changed, so this subscription can no longer be reached.
  if (
    s?.options?.applicationServerKey &&
    plain(s.options.applicationServerKey) !== store.pushKey.replace(/=+$/, '')
  ) {
    await s.unsubscribe();
    s = null;
  }
  s ??= await pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: bytes(store.pushKey) });
  await api.pushOn({
    endpoint: s.endpoint,
    p256dh: plain(s.getKey('p256dh')),
    auth: plain(s.getKey('auth')),
    lang: store.lang,
  });
}
/** Must be called from a tap: browsers only ask for permission then. Returns the new state. */
export async function pushOn() {
  if ((await Notification.requestPermission()) === 'granted') await subscribe();
  return pushState();
}
export async function pushOff() {
  const s = await (await worker()).pushManager.getSubscription();
  if (s) {
    await api.pushOff(s.endpoint);
    await s.unsubscribe();
  }
  return pushState();
}
/** Browsers replace subscriptions now and then; the server is told the current one and the current language. */
export async function pushSync() {
  if ((await pushState()) === 'on') await subscribe();
}
