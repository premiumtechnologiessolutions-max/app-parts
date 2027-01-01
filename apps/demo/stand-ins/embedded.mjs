// Lets the ordinary scripts (migrate, cars, seed) fill the demo's database instead of a server's.
import { registerHooks } from 'node:module';

registerHooks({
  resolve: (name, context, next) =>
    name === 'pg'
      ? { url: new URL('./record.mjs', import.meta.url).href, shortCircuit: true }
      : next(name, context),
});
