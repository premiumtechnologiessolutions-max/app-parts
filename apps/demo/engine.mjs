// The app's own server and its own PostgreSQL, inside the visitor's tab. These are the routes, services and database
// functions of the real thing; only the socket, the disk and WhatsApp are missing. Nothing leaves the phone.
import { PGlite } from '@electric-sql/pglite';
import { clientOf } from './stand-ins/pg.mjs';
import { createAppRoutes } from '../api/src/app-routes.mjs';
import { createTestCodes } from '../api/src/phone-codes.mjs';
import { createSessions, hashToken, newToken, requireSameOriginWrite } from '../api/src/session.mjs';

const text = new TextEncoder();
globalThis.Buffer ??= {
  byteLength: s => text.encode(s).length,
  from: (s, how) => (how === 'hex' ? Uint8Array.from(s.match(/../g), x => parseInt(x, 16)) : text.encode(s)),
};

// Each part has a release-independent URL. Check it before unpacking it and retry only the missing part.
// Limit parallel requests to leave room for photos and keep the progress counter monotonic.
async function bring(pieces, tell) {
  const total = pieces.reduce((n, p) => n + p.size, 0);
  const todo = pieces.flatMap(p => p.chunks);
  const results = new Map();
  let loaded = 0;
  async function download({ path, size }) {
    if (!/^engine\/assets\/(?:postgres|initdb|system|trgm|snapshot|demo)-[a-f0-9]{64}\.bin$/.test(path))
      throw Error('Invalid demo asset');
    const url = new URL('/' + path, self.location.origin);
    for (let attempt = 0; ; attempt++) {
      try {
        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), 30000);
        try {
          const response = await fetch(url, {
            mode: 'same-origin',
            redirect: 'error',
            cache: attempt ? 'reload' : 'default',
            signal: controller.signal,
          });
          if (!response.ok) throw Error(path + ' ' + response.status);
          const bytes = await response.arrayBuffer();
          const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));
          const hex = Array.from(digest, n => n.toString(16).padStart(2, '0')).join('');
          if (bytes.byteLength !== size || !path.endsWith('-' + hex + '.bin'))
            throw Error('Incomplete demo asset');
          results.set(path, bytes);
          loaded += size;
          tell(loaded / total, 'download');
          return;
        } finally {
          clearTimeout(timeout);
        }
      } catch (error) {
        if (attempt >= 2) throw error;
        await new Promise(resolve => setTimeout(resolve, 400 * 2 ** attempt));
      }
    }
  }
  await Promise.all(
    Array.from({ length: 5 }, async () => {
      while (todo.length) await download(todo.shift());
    }),
  );
  tell(0, 'install');
  return Promise.all(
    pieces.map(({ chunks, packed }) => {
      const blob = new Blob(chunks.map(c => results.get(c.path)));
      return packed ? new Response(blob.stream().pipeThrough(new DecompressionStream('gzip'))).blob() : blob;
    }),
  );
}
const compiled = async blob => WebAssembly.compile(await blob.arrayBuffer());

// Only the public seed is cacheable. This runs to completion before sessions or request handlers exist.
async function openShop(options, pieces, data, tell) {
  const restore = async blob =>
    clientOf(
      await PGlite.create({
        ...options,
        loadDataDir: new File([blob], 'demo.tar.gz', { type: 'application/x-gzip' }),
      }),
    );
  if (pieces.snapshot) return restore(data);
  const fingerprint = await crypto.subtle.digest('SHA-256', text.encode(JSON.stringify(pieces)));
  const key = new URL(
    '/engine/seed-' + Array.from(new Uint8Array(fingerprint), n => n.toString(16).padStart(2, '0')).join(''),
    self.location.origin,
  );
  let cache;
  try {
    cache = await caches.open('961-public-seed-v1');
    const entry = await cache.match(key);
    if (entry) {
      const snapshot = await entry.blob();
      if (snapshot.size > 0 && snapshot.size < 24000000) return await restore(snapshot);
    }
  } catch {
    // Private browsing, storage limits or a damaged cache must not prevent the demo from opening.
    await cache?.delete(key).catch(() => {});
  }
  const db = await PGlite.create(options);
  const client = clientOf(db);
  const setup = JSON.parse(await data.text());
  for (const [index, [sql, values]] of setup.entries()) {
    if (index % 20 === 0 || index >= setup.length - 28) tell(index / setup.length, 'catalogue');
    await client.query(sql, values);
  }
  await client.query('ANALYZE');
  if (cache) {
    try {
      const snapshot = await db.dumpDataDir('gzip');
      await cache.put(key, new Response(snapshot));
      for (const old of await cache.keys()) if (old.url !== key.href) await cache.delete(old);
    } catch {
      // No dependency on persistent storage.
    }
  }
  return client;
}

export async function start(pieces, tell) {
  const { postgres, initdb, system, trgm, demo, snapshot } = pieces,
    [wasm, first, files, words, data] = await bring([postgres, initdb, system, trgm, snapshot ?? demo], tell),
    // It looks at the end of the address to know what the file is.
    bundlePath = new URL(URL.createObjectURL(words) + '#pg_trgm.tar.gz');
  const options = {
    pgliteWasmModule: await compiled(wasm),
    initdbWasmModule: await compiled(first),
    fsBundle: files,
    extensions: {
      pg_trgm: { name: 'pg_trgm', setup: async (_, emscriptenOpts) => ({ emscriptenOpts, bundlePath }) },
    },
  };
  const client = await openShop(options, pieces, data, tell);
  URL.revokeObjectURL(bundlePath.href.split('#')[0]);
  const sessions = createSessions(client),
    cookies = { driver: '', shop: '', admin: '' }; // three people share this tab
  const route = createAppRoutes({
    client,
    sessions,
    authenticate: async req => {
      const ctx = await sessions.resolve(req.headers.cookie);
      if (ctx) requireSameOriginWrite(req);
      return ctx;
    },
    limit: () => true, // there is nobody else here to protect
    demo: true,
    codes: createTestCodes(),
    logger: console,
  });
  async function ask(who, url, { method = 'GET', headers = {}, body } = {}) {
    if (url === '/health/live') return { status: 200, text: '{"status":"alive"}' };
    const low = Object.fromEntries(Object.entries(headers).map(([k, v]) => [k.toLowerCase(), v]));
    try {
      const r = await route({ method, url, text: body, headers: { ...low, cookie: cookies[who] } });
      if (!r) return { status: 404, text: '{"error":{"code":"NOT_FOUND"}}' };
      if (r.headers?.['Set-Cookie']) cookies[who] = r.headers['Set-Cookie'].split(';')[0];
      return { status: r.status, text: r.text ?? JSON.stringify(r.body) };
    } catch (e) {
      console.error(method, url.split('?')[0], e.code ?? '', e.message);
      return { status: 500, text: '{"error":{"code":"INTERNAL_ERROR"}}' };
    }
  }

  // Lets the shop's side into all three invented shops, so that every order finds somebody, and the admin's side in.
  const post = async (who, url, body = {}) => {
    const headers = { 'X-App-Parts': '1', 'Content-Type': 'application/json' },
      r = await ask(who, url, { method: 'POST', headers, body: JSON.stringify(body) });
    if (r.status >= 300) throw new Error(`${url}: ${r.status}`);
  };
  await post('shop', '/v1/session');
  await post('admin', '/v1/session');
  for (const { id } of (await client.query("SELECT id FROM organizations WHERE status='active'")).rows) {
    const token = newToken();
    await client.query('UPDATE organizations SET phone=$2 WHERE id=$1 AND phone IS NULL', [
      id,
      '+9611000000',
    ]);
    await client.query(
      "INSERT INTO supplier_invites(token_hash,organization_id,expires_at) VALUES($1,$2,now()+interval '1 hour')",
      [hashToken(token), id],
    );
    await post('shop', '/v1/supplier/invites/redeem', { token });
  }
  const token = newToken();
  await client.query(
    "INSERT INTO admin_invites(token_hash,name,expires_at) VALUES($1,$2,now()+interval '30 minutes')",
    [hashToken(token), 'تجربة'],
  );
  await post('admin', '/v1/admin/redeem', { token });
  // The rehearsal can advance only the current driver's order, through the regular supplier API.
  async function tourAction({ method, body, headers }) {
    const fail = status => ({ status, text: '{}' });
    if (method !== 'POST' || headers?.['X-App-Parts'] !== '1') return fail(403);
    if (typeof body !== 'string' || body.length > 500) return fail(400);
    let input;
    try {
      input = JSON.parse(body);
    } catch {
      return fail(400);
    }
    const { id, step, version, delivery } = input ?? {};
    if (
      typeof id !== 'string' ||
      !/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/.test(id) ||
      !Number.isSafeInteger(version) ||
      !['stock', 'confirm', 'shipped', 'delivered', 'declined'].includes(step) ||
      (step === 'confirm' && !['0', '2.50', '5.00'].includes(delivery))
    )
      return fail(400);
    const result = await ask('driver', '/v1/me/orders/' + id);
    if (result.status !== 200) return result;
    const order = JSON.parse(result.text).data;
    if (order.id !== id || order.version !== version) return fail(409);
    if (step === 'stock') {
      // The inbox spans three shops and the general list stops at 500. Read the exact reservation.
      const { rows: matches } = await client.query(
        `SELECT i.on_hand::int AS "onHand",i.reserved::int AS reserved
          FROM order_lines l
          JOIN inventory_reservations r ON r.id=l.reservation_id
          JOIN inventory i ON i.offer_id=r.offer_id WHERE l.order_id=$1`,
        [id],
      );
      if (matches.length !== 1) return fail(409);
      const { onHand, reserved } = matches[0];
      return { status: 200, text: JSON.stringify({ onHand, reserved }) };
    }
    const confirm = step === 'confirm';
    return ask('shop', '/v1/supplier/orders/' + id + (confirm ? '/confirm' : '/advance'), {
      method,
      headers: { 'X-App-Parts': '1', 'Content-Type': 'application/json', 'X-Market': 'LB' },
      body: JSON.stringify(confirm ? { version, delivery } : { version, step }),
    });
  }
  // One physical DB connection. Keep transactions from different frames from interleaving.
  let queue = Promise.resolve();
  return {
    ask(side, path, options) {
      const run = () =>
        side === 'tour' && path === '/demo-action'
          ? tourAction(options)
          : ask(side === 'tour' ? 'driver' : side, path, options);
      const response = queue.then(run, run);
      queue = response.then(
        () => {},
        () => {},
      );
      return response;
    },
  };
}
