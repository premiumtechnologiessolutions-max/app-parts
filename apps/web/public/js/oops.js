// An error on somebody's phone is otherwise heard by nobody. What is sent: which error, on which kind of screen, of which
// release. Never who, never an address with an id in it, and nothing that was typed. The server strips it once more.
const release = /\/r\/([\w-]+)\//.exec(import.meta.url)?.[1] ?? 'dev';
const told = new Set();
export function watchErrors(place) {
  const tell = error => {
    const message = String(error?.message ?? error ?? '').slice(0, 1000);
    // An answer the screens have words for is not a fault of the app. Neither is a script that is not ours.
    if (!message || error?.code || told.has(message) || told.size >= 5) return;
    if (error?.stack && !error.stack.includes(location.origin)) return;
    told.add(message);
    fetch('/v1/errors', {
      method: 'POST',
      headers: { 'X-App-Parts': '1', 'Content-Type': 'application/json' },
      body: JSON.stringify({ message, place: place(), release }),
      keepalive: true,
    }).catch(() => {});
  };
  addEventListener('error', e => tell(e.error));
  addEventListener('unhandledrejection', e => tell(e.reason));
  return tell;
}
