// The database belongs to this tab alone. Route calls never go to an HTTP server.
// Compiling WebAssembly, installing the schema and seeding inventory must not block the tour.
import { start } from './engine.mjs';

let engine;
self.onmessage = async ({ data }) => {
  const { id, args, pieces } = data;
  try {
    if (pieces) {
      engine = await start(pieces, (fraction, stage) => self.postMessage({ fraction, stage }));
      self.postMessage({ ready: true });
    } else {
      const answer = await engine.ask(...args);
      self.postMessage({ id, answer });
    }
  } catch (error) {
    console.error('961 demo', error.message);
    if (!engine) self.postMessage({ failed: true });
    else self.postMessage({ id, answer: { status: 500, text: '{"error":{"code":"INTERNAL_ERROR"}}' } });
  }
};
