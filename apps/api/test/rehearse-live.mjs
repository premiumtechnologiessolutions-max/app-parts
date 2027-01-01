// Called only on the disposable, loopback-only database and role created by markets.mjs.
import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { once } from 'node:events';
import { readFileSync } from 'node:fs';
import { createServer } from 'node:net';
import { setTimeout as delay } from 'node:timers/promises';
import { verifyInstallation } from '../src/installation.mjs';
import { bindInstallation } from '../../../scripts/bind-installation.mjs';
import { enrollStaff } from '../../../scripts/staff.mjs';

export async function rehearseLive(db, app, uri, login) {
  assert.ok(['localhost', '127.0.0.1'].includes(uri.hostname));
  assert.ok(!uri.search && !uri.hash && !login.search && !login.hash);
  assert.match(uri.pathname, /^\/iso_[a-f0-9]{32}$/);
  assert.equal(login.pathname, uri.pathname);
  assert.equal(login.host, uri.host);
  const key = randomBytes(32).toString('hex');
  const env = {
    PATH: process.env.PATH,
    SystemRoot: process.env.SystemRoot,
    DATABASE_URL: uri.href,
    STAFF_AUTH_KEY: key,
    NODE_ENV: 'production',
  };
  const run = (script, args = [], extra = {}) =>
    execFileSync(process.execPath, ['scripts/' + script + '.mjs', ...args], {
      env: { ...env, ...extra },
      stdio: 'pipe',
      encoding: 'utf8',
      timeout: 30000,
    });
  const live = { production: true };
  await assert.rejects(verifyInstallation(app, 'LB', live), /mode mismatch/);
  // Replay the upgrade in isolated schemas with each historical seed marker on its own.
  const upgrade = readFileSync('database/migrations/0074_installation_mode.sql', 'utf8')
    .replace(/^BEGIN;/, '')
    .replace(/COMMIT;\s*$/, '');
  for (const marker of [
    "INSERT INTO accounts VALUES ('fa507cd8-29c9-4d54-8cdb-9cd619b9e38e')",
    "INSERT INTO fitment_evidence VALUES ('demo')",
  ]) {
    await db.query('BEGIN');
    try {
      await db.query('CREATE SCHEMA legacy_demo; SET LOCAL search_path TO legacy_demo');
      await db.query('CREATE TABLE accounts(id uuid); CREATE TABLE fitment_evidence(source text)');
      await db.query(marker);
      await db.query(upgrade);
      assert.equal((await db.query('SELECT mode FROM installation_mode')).rows[0].mode, 'demo');
    } finally {
      await db.query('ROLLBACK');
    }
  }
  await db.query('BEGIN');
  try {
    await bindInstallation(db, 'demo');
    await verifyInstallation(db, 'LB', { demo: true });
    await assert.rejects(verifyInstallation(db, 'LB', live), /mode mismatch/);
    await assert.rejects(verifyInstallation(db, 'LB', {}), /mode mismatch/);
    await assert.rejects(bindInstallation(db, 'live'), /mode mismatch/);
  } finally {
    await db.query('ROLLBACK');
  }
  run('migrate');
  run('migrate');
  await verifyInstallation(app, 'LB', live);
  await assert.rejects(verifyInstallation(app, 'LB', { demo: true }), /mode mismatch/);
  await assert.rejects(verifyInstallation(app, 'LB', {}), /mode mismatch/);
  await assert.rejects(app.query('DELETE FROM installation_mode'), { code: '42501' });
  for (const sql of [
    'DELETE FROM installation_mode',
    'TRUNCATE installation_mode',
    "UPDATE installation_mode SET mode='demo'",
  ])
    await assert.rejects(db.query(sql), { code: '23514' });
  assert.throws(() => run('seed-demo', [], { NODE_ENV: 'development' }), /mode mismatch/);
  assert.equal((await db.query('SELECT 1 FROM organizations')).rowCount, 0);
  console.log('PASS demo/live database separation, including seed with an incorrect environment');

  const reserve = createServer().listen(0, '127.0.0.1');
  await once(reserve, 'listening');
  const port = String(reserve.address().port);
  await new Promise(resolve => reserve.close(resolve));
  const base = 'http://127.0.0.1:' + port;
  let child;
  async function start() {
    child = spawn(process.execPath, ['apps/api/src/bootstrap.mjs'], {
      env: { ...env, DATABASE_URL: login.href, PORT: port, HOST: '127.0.0.1' },
      stdio: ['ignore', 'ignore', 'inherit'],
    });
    for (let i = 0; i < 100 && child.exitCode === null; i++) {
      await delay(100);
      if ((await fetch(base + '/health/ready', { signal: AbortSignal.timeout(1000) }).catch(() => null))?.ok)
        return;
    }
    throw Error('Disposable production service did not start');
  }
  async function stop() {
    if (child && child.exitCode === null && child.signalCode === null) {
      const exited = once(child, 'exit');
      child.kill();
      await exited;
    }
  }
  const device = async () => {
    const res = await fetch(base + '/v1/session', { method: 'POST', headers: { 'X-App-Parts': '1' } });
    assert.equal(res.status, 201);
    const session = res.headers.get('set-cookie');
    assert.ok(session.includes('Secure') && session.includes('HttpOnly'));
    return async (path, body, status = 200) => {
      const response = await fetch(base + '/v1/' + path, {
        method: body ? 'POST' : 'GET',
        body: JSON.stringify(body),
        headers: { cookie: session.split(';')[0], 'X-App-Parts': '1', 'Content-Type': 'application/json' },
        signal: AbortSignal.timeout(5000),
      });
      assert.equal(response.status, status, path);
      return (await response.json()).data;
    };
  };
  try {
    await start();
    const owner = await device(),
      driver = await device();
    assert.equal((await driver('shop/config')).demo, false);
    const token = run('invite-admin', ['Test owner']).trim().split('#invite=')[1];
    await owner('admin/redeem', { token });
    const account = (await db.query('SELECT account_id FROM admins')).rows[0].account_id;
    const factor = await enrollStaff(db, key, account, 'full');
    const rates = 'admin/operations/terms';
    await owner(rates, undefined, 403);
    await owner('admin/staff-session', { code: factor.generate() });
    await owner(rates, undefined, 404);
    run('owner', ['grant', account]);
    const term = {
      company: 'adir',
      cover: 'b',
      premium: 125,
      ceiling: 550000,
      reviewed: '2025-01-01',
      until: '2099-12-31',
      source: 'https://example.org/test',
      active: true,
      revision: -1,
    };
    await driver(rates, term, 404);
    const saved = await owner(rates, term);
    assert.equal((await driver('shop/terms'))[0].premium, 125);
    await stop();
    await start();
    const fresh = await device();
    assert.equal((await fresh('shop/terms'))[0].premium, 125);
    const edit = { ...term, ...saved, premium: 135 };
    await owner(rates, edit);
    await owner(rates, edit, 409);
    assert.equal((await driver('shop/terms'))[0].premium, 135);
    run('owner', ['revoke', account]);
    await owner(rates, undefined, 404);
    console.log(
      'PASS production bootstrap, staff and owner grants, public rate persisted across restart, stale edit refused',
    );
  } finally {
    await stop();
  }
}
