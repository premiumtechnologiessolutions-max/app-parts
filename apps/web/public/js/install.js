import { store } from './store.js';
import { apple, installed } from './push.js';

// Putting the app on the home screen. Android and computers let the page ask once it is ready; an iPhone only does it
// by hand, from the share button. Nobody is asked before they have a car here, and "not now" is an answer that stays.
let ask = null;
addEventListener('beforeinstallprompt', e => {
  e.preventDefault(); // the app asks in its own place and words
  ask = e;
  dispatchEvent(new Event('installable'));
});
addEventListener('appinstalled', () => {
  ask = null;
  store.installAsked = true;
});

/** ready, iphone, or nothing when there is nothing to offer. */
export function installState() {
  if (!store.car || store.installAsked || installed()) return '';
  return ask ? 'ready' : apple ? 'iphone' : '';
}
/** Must be called from a tap. True once the driver said yes. */
export async function install() {
  const mine = ask;
  ask = null; // the browser lets it be used once
  await mine.prompt();
  store.installAsked = true;
  return (await mine.userChoice).outcome === 'accepted';
}
/** On the home screen the app's own picture says how many reminders are late, where the phone can show that. */
export async function countLate() {
  if (!navigator.setAppBadge || !installed() || store.suppliers.length) return;
  const { dueState, today } = await import('./domain/car-book.mjs'),
    day = today(),
    late = store.garage.flatMap(c => c.reminders.filter(r => dueState(r, c.odometer, day).state === 'late'));
  await navigator.setAppBadge(late.length);
}
