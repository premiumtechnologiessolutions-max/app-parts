import { createServer } from 'node:http';
import { randomUUID } from 'node:crypto';
import { pathToFileURL } from 'node:url';
const SLOW = 1000; // milliseconds after which an answer is worth a line in the log

/** `version` is what is running, so that anyone can see which release is live. */
export function createApi({
  logger = console,
  route = async _req => null,
  ready = null,
  site = null,
  version = null,
} = {}) {
  return createServer(async (req, res) => {
    const id = randomUUID();
    res.setHeader('X-Request-Id', id);
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    const send = (status, body) => {
      res.statusCode = status;
      res.end(JSON.stringify(body));
    };
    try {
      if (await site?.(req, res)) return;
      if (ready && req.url === '/health/ready' && req.method === 'GET') {
        try {
          await ready();
          return send(200, { status: 'ready' });
        } catch {
          return send(503, { status: 'unavailable' });
        }
      }
      if (version && req.url === '/health/version' && req.method === 'GET') return send(200, version);
      if (req.url === '/health/live') {
        if (req.method !== 'GET') {
          res.setHeader('Allow', 'GET');
          return send(405, { error: { code: 'METHOD_NOT_ALLOWED', requestId: id } });
        }
        return send(200, { status: 'alive' });
      }
      const began = performance.now(),
        result = await route(req),
        ms = Math.round(performance.now() - began);
      // The path without its question: that could hold what somebody typed.
      if (ms > SLOW)
        logger.warn?.({
          code: 'SLOW_ANSWER',
          ms,
          method: req.method,
          path: req.url
            .split('?')[0]
            .replace(/[0-9a-f-]{36}/g, ':id')
            .replace(/[\w-]{22,}/g, ':token'),
        });
      if (result) {
        for (const [key, value] of Object.entries(result.headers ?? {})) res.setHeader(key, value);
        if (result.text !== undefined) {
          res.statusCode = result.status;
          return res.end(result.text);
        }
        const body = result.body.error
          ? { ...result.body, error: { ...result.body.error, requestId: id } }
          : result.body;
        return send(result.status, body);
      }
      return send(404, { error: { code: 'NOT_FOUND', requestId: id } });
    } catch (e) {
      // SQLSTATE and error class only: messages can carry customer data.
      logger.error({ requestId: id, code: 'INTERNAL_ERROR', error: e?.name, sqlState: e?.code });
      if (!res.headersSent) send(500, { error: { code: 'INTERNAL_ERROR', requestId: id } });
      else res.destroy();
    }
  });
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const port = Number(process.env.PORT ?? 3000);
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('Invalid PORT');
  const server = createApi();
  server.requestTimeout = 10000;
  server.headersTimeout = 5000;
  server.listen(port, '127.0.0.1');
  for (const signal of ['SIGTERM', 'SIGINT']) process.once(signal, () => server.close(() => process.exit(0)));
}
