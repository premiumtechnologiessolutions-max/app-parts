import { api } from './api.js';
import { store } from './store.js';
import { t } from './i18n.js';
import { $, toast } from './ui.js';
import { ordersTab } from './supplier-components.js';

// Keeps an open app in step with the shop: the count in the menu and the tab's title, and a sound for a new order.
let audio,
  last = null,
  timer;
/** Two short rising notes, made here so there is no file to load. Browsers allow sound only after a first tap. */
export function chime() {
  if (!store.sound) return;
  audio ??= new AudioContext();
  if (audio.state !== 'running') return void audio.resume();
  [660, 880, 660, 880].forEach((hz, i) => {
    const at = audio.currentTime + i * 0.22,
      tone = audio.createOscillator(),
      volume = audio.createGain();
    tone.frequency.value = hz;
    volume.gain.setValueAtTime(0.0001, at);
    volume.gain.exponentialRampToValueAtTime(0.35, at + 0.02);
    volume.gain.exponentialRampToValueAtTime(0.0001, at + 0.2);
    tone.connect(volume).connect(audio.destination);
    tone.start(at);
    tone.stop(at + 0.21);
  });
}
export async function look() {
  const now = await api.waiting().catch(() => null);
  if (!now) return;
  const news = last && now.newest && (!last.newest || now.newest > last.newest),
    changed = last && now.stamp !== last.stamp;
  last = now;
  store.waiting = now.count;
  const tab = $('.desktabs a[href="/supplier"]');
  if (tab) tab.innerHTML = ordersTab(now.count).s;
  navigator.setAppBadge?.(now.count).catch(() => {});
  dispatchEvent(new CustomEvent('shop', { detail: { changed } }));
  if (news) {
    chime();
    toast(t.desk.newOrder);
  }
}
/** Runs while this device belongs to a supplier. A hidden tab keeps asking, because it may be the shop's PC. */
export function startWatch() {
  if (timer) return;
  timer = setInterval(look, 15000);
  addEventListener(
    'pointerdown',
    () => {
      audio ??= new AudioContext();
      audio.resume();
    },
    { once: true },
  );
  document.addEventListener('visibilitychange', () => document.hidden || look());
  look();
}
