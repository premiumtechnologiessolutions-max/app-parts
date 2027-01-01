// Usage: node scripts/share-domain.mjs
// Copies the rules the browser also needs. There is no build step, so the copies are committed and a test compares them.
import { copyFileSync, mkdirSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

export const shared = [
  'market.mjs',
  'plans.mjs',
  'phone.mjs',
  'contact.mjs',
  'money.mjs',
  'offer.mjs',
  'request.mjs',
  'taxonomy.mjs',
  'guide.mjs',
  'engine.mjs',
  'admin.mjs',
  'car-book.mjs',
  'expenses.mjs',

  'services.mjs',
  'warning-lights.mjs',
].map(f => [
  new URL('../packages/domain/src/' + f, import.meta.url),
  new URL('../apps/web/public/js/domain/' + f, import.meta.url),
]);
if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  mkdirSync(new URL('./', shared[0][1]), { recursive: true });
  for (const [from, to] of shared) copyFileSync(from, to);
}
