import { spawnSync } from 'node:child_process';
import { closeSync, fstatSync, mkdirSync, openSync, readSync, renameSync, rmSync } from 'node:fs';
import { join } from 'node:path';

function restic(args, input = 'ignore', output = 'inherit') {
  const result = spawnSync('restic', ['--no-cache', ...args], {
    stdio: [input, output, 'inherit'],
  });
  if (result.error) throw result.error;
  if (result.status !== 0) throw new Error('restic failed');
}

function backup(path) {
  if (!path.endsWith('.dump')) throw new Error('Select a completed .dump file');
  const fd = openSync(path, 'r');
  try {
    const header = Buffer.alloc(5);
    if (!fstatSync(fd).isFile() || readSync(fd, header, 0, 5, 0) !== 5 || header.toString() !== 'PGDMP') {
      throw new Error('Expected a PostgreSQL custom-format dump');
    }
    restic(['backup', '--stdin', '--stdin-filename', 'fleet.dump', '--tag', 'fleet-postgres'], fd);
  } finally {
    closeSync(fd);
  }
}

function restore(snapshot, directory) {
  if (!/^[a-f0-9]{64}$/.test(snapshot)) throw new Error('Supply the full snapshot ID');
  mkdirSync(directory, { mode: 0o700 });
  const path = join(directory, 'fleet.dump');
  const partial = join(directory, 'fleet.dump.part');
  const fd = openSync(partial, 'wx', 0o600);
  try {
    restic(['dump', snapshot, 'fleet.dump'], 'ignore', fd);
  } catch (error) {
    closeSync(fd);
    rmSync(partial);
    throw error;
  }
  closeSync(fd);
  renameSync(partial, path);
}

try {
  const [command, ...args] = process.argv.slice(2);
  if (!process.env.RESTIC_REPOSITORY || !process.env.RESTIC_PASSWORD_FILE) {
    throw new Error('Set RESTIC_REPOSITORY and RESTIC_PASSWORD_FILE');
  }
  if (command === 'backup' && args.length === 1) backup(args[0]);
  else if (command === 'restore' && args.length === 2) restore(...args);
  else throw new Error('Use backup <completed.dump> or restore <full-snapshot-id> <new-directory>');
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
