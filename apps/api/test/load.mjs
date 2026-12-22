// How many drivers one server can take. Each opens the app, looks at what is for sale for their own car, opens a list
// and a part. Usage: BASE_URL=… DATABASE_URL=… node apps/api/test/load.mjs [seconds] [people at once]
// The server must run with TRUST_PROXY=1, so that each driver counts as one address. Never aim it at a live site.
import { Agent, request } from 'node:http';
import pg from 'pg';

const [seconds = 10, people = 64] = process.argv.slice(2).map(Number),
  base = new URL(process.env.BASE_URL ?? 'http://127.0.0.1:3000');
if (!['127.0.0.1', 'localhost'].includes(base.hostname)) throw new Error('Only for a server on this machine');
const db = new pg.Client({ connectionString: process.env.DATABASE_URL });
await db.connect();
const list = async sql => (await db.query(sql)).rows.map(r => r.x);
const cars = await list('SELECT id AS x FROM vehicle_variants WHERE listed ORDER BY random() LIMIT 3000'),
  kinds = await list('SELECT DISTINCT kind AS x FROM parts WHERE kind IS NOT NULL'),
  parts = await list(
    "SELECT part_id AS x FROM supplier_offers WHERE status='active' ORDER BY random() LIMIT 3000",
  );
await db.end();

const agent = new Agent({ keepAlive: true, maxSockets: people }),
  any = from => from[Math.floor(Math.random() * from.length)],
  took = {};
const ask = (name, path, from) =>
  new Promise((done, fail) => {
    const began = performance.now();
    const req = request(
      { agent, host: base.hostname, port: base.port, path, headers: { 'X-Forwarded-For': from } },
      res => {
        res.resume();
        res.on('end', () => {
          const t = (took[name] ??= { ms: [], bad: 0 });
          t.ms.push(performance.now() - began);
          if (res.statusCode !== 200) t.bad++;
          done();
        });
      },
    );
    req.on('error', fail);
    req.end();
  });
const until = performance.now() + seconds * 1000;
let visits = 0;
async function driver() {
  while (performance.now() < until) {
    const car = any(cars),
      from = Array.from({ length: 4 }, () => 1 + Math.floor(Math.random() * 250)).join('.');
    await ask('open', '/v1/shop/config', from);
    await ask('for sale', '/v1/shop/stock?variant=' + car, from);
    await ask('list', `/v1/shop/parts?kind=${any(kinds)}&variant=${car}`, from);
    await ask('part', `/v1/shop/parts/${any(parts)}?variant=${car}`, from);
    visits++;
  }
}
await Promise.all(Array.from({ length: people }, driver));
agent.destroy();
const at = (ms, q) => Math.round(ms[Math.min(ms.length - 1, Math.floor(ms.length * q))]);
let bad = 0;
for (const [name, t] of Object.entries(took)) {
  t.ms.sort((a, b) => a - b);
  bad += t.bad;
  console.log(
    `${name.padEnd(9)} ${String(t.ms.length).padStart(6)} answers, half within ${at(t.ms, 0.5)} ms, 99% within ${at(t.ms, 0.99)} ms`,
  );
}
console.log(
  `${(visits / seconds).toFixed(0)} visits a second with ${people} people at once, ${bad} answers were not right`,
);
if (bad) process.exitCode = 1;
