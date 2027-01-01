// A dedicated worker loads the release's own immutable build manifest. Incoming
// messages can request a local API operation, never select files or restart it.
import { start } from './engine.mjs';
import pieces from './pieces.js';

start(pieces, (fraction, stage) => self.postMessage({ fraction, stage }))
  .then(engine => {
    self.onmessage = async event => {
      // Dedicated worker events normally have an empty origin.
      if (event.origin !== '' && event.origin !== self.location.origin) return;
      if (!event.isTrusted || !event.data) return;
      const { id, args } = event.data;
      if (!Number.isSafeInteger(id) || id < 1 || !Array.isArray(args) || args.length !== 3) return;
      try {
        const answer = await engine.ask(...args);
        self.postMessage({ id, answer });
      } catch (error) {
        console.error('961 demo', error.message);
        self.postMessage({ id, answer: { status: 500, text: '{"error":{"code":"INTERNAL_ERROR"}}' } });
      }
    };
    self.postMessage({ ready: true });
  })
  .catch(error => {
    console.error('961 demo', error.message);
    self.postMessage({ failed: true });
  });
