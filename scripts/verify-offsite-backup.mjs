import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import net from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = mkdtempSync(join(tmpdir(), 'fleet-private-drill-'));
const data = join(root, 'cluster');
const archive = join(root, 'source.dump');
const dbPassword = join(root, 'pg-password');
const repoPassword = join(root, 'repo-password');
const script = fileURLToPath(new URL('./offsite-backup.mjs', import.meta.url));
const probe = net.createServer();
await new Promise((resolve, reject) => probe.once('error', reject).listen(0, '127.0.0.1', resolve));
const port = String(probe.address().port);
await new Promise(resolve => probe.close(resolve));

const env = {
  PATH: process.env.PATH,
  SystemRoot: process.env.SystemRoot,
  TMP: root,
  TEMP: root,
  TMPDIR: root,
  HOME: root,
  USERPROFILE: root,
  LC_ALL: 'C',
  PGHOST: '127.0.0.1',
  PGPORT: port,
  PGUSER: 'drill_owner',
  PGPASSWORD: randomBytes(32).toString('hex'),
  RESTIC_REPOSITORY: join(root, 'repository'),
  RESTIC_PASSWORD_FILE: repoPassword,
};

function run(program, args) {
  const result = spawnSync(program, args, {
    env,
    encoding: 'utf8',
    stdio: program === 'pg_ctl' ? 'inherit' : ['ignore', 'pipe', 'pipe'],
  });
  if (result.error) throw result.error;
  if (result.status !== 0) throw new Error(program + ' failed: ' + result.stderr + result.stdout);
  return (result.stdout || '').trim().replaceAll('\r\n', '\n');
}

function sql(database, statement) {
  return run('psql', ['-X', '-v', 'ON_ERROR_STOP=1', '-At', '-d', database, '-c', statement]);
}

let started = false;
try {
  writeFileSync(dbPassword, env.PGPASSWORD, { mode: 0o600 });
  writeFileSync(repoPassword, randomBytes(32).toString('hex'), { mode: 0o600 });
  run('initdb', [
    '-D',
    data,
    '-U',
    env.PGUSER,
    '-A',
    'scram-sha-256',
    '--pwfile',
    dbPassword,
    '--encoding=UTF8',
    '--no-locale',
  ]);
  run('pg_ctl', [
    '-D',
    data,
    '-l',
    join(root, 'postgres.log'),
    '-o',
    '-h 127.0.0.1 -p ' + port,
    '-w',
    'start',
  ]);
  started = true;
  sql('postgres', 'CREATE DATABASE drill_source');
  sql('postgres', 'CREATE DATABASE drill_restored');
  sql(
    'drill_source',
    'CREATE TABLE orders (id integer PRIMARY KEY, amount numeric(10,2) NOT NULL); INSERT INTO orders VALUES (101, 12.50), (202, 37.25)',
  );
  run('pg_dump', ['-Fc', '-f', archive, 'drill_source']);
  run('restic', ['init']);
  run(process.execPath, [script, 'backup', archive]);
  const [snapshot] = JSON.parse(run('restic', ['snapshots', '--tag', 'fleet-postgres', '--json']));
  run('restic', ['check', '--read-data']);
  const destination = join(root, 'recovered');
  run(process.execPath, [script, 'restore', snapshot.id, destination]);
  const restored = join(destination, 'fleet.dump');
  assert.deepEqual(readFileSync(restored), readFileSync(archive));
  assert.throws(() => run(process.execPath, [script, 'restore', snapshot.id, destination]), /EEXIST/);
  run('pg_restore', [
    '--exit-on-error',
    '--single-transaction',
    '--no-owner',
    '-d',
    'drill_restored',
    restored,
  ]);
  assert.equal(
    sql('drill_restored', 'SELECT id, amount FROM orders ORDER BY id'),
    ['101|12.50', '202|37.25'].join('\n'),
  );
  assert.equal(sql('drill_restored', 'SELECT sum(amount) FROM orders'), '49.75');
  console.log('Encrypted archive restored to a fresh database. Two expected rows and total 49.75 verified.');
} finally {
  if (started) run('pg_ctl', ['-D', data, '-m', 'fast', '-w', 'stop']);
  rmSync(root, { recursive: true, force: true });
}
