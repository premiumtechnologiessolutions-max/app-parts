# Encrypted off-site PostgreSQL backups

The backup container publishes a custom-format archive by renaming a completed file to .dump. The host can send each completed archive to a separately administered restic repository. Provision storage and scheduling separately. Local dumps and recovered files contain plaintext. Keep their directories on encrypted volumes restricted to the backup operator.

## Prepare one repository per market and installation

Install an organization-approved restic release and Node.js on the backup host and recovery workstation. Verify the release using publisher-signed checksums or a trusted package manager. Provision a remote backend in a separate failure domain with an independent administrator. For example, use a restic append-only REST server behind authenticated HTTPS. Restrict the writing identity to appending in the designated repository. Keep maintenance credentials off the application host. Test the selected backend's permissions and retention settings.

Inject the repository address as RESTIC_REPOSITORY and the path to a private, high-entropy password file as RESTIC_PASSWORD_FILE. Supply backend credentials through the backend's supported secret mechanism. Keep secrets out of command arguments, source control, logs and backup directories. Escrow the repository password and recovery credentials separately. Confirm a second operator can retrieve them. Initialize the designated empty repository once with `restic init`.

## Upload and monitor

Run the following after each successful backup using the exact published filename. Record the source completion time and snapshot ID. Retry failed uploads while the local archive remains available. Alert on failure and on the age of the last uploaded archive exceeding the agreed recovery point objective.

```sh
node scripts/offsite-backup.mjs backup "$completed_dump"
```

The wrapper checks the archive signature and streams the file into restic. PostgreSQL validation requires a database restore. Have the independent administrator monitor capacity, set approved retention and periodically run `restic check --read-data`. Coordinate this check with backup writers. Schedule pruning only under the separate maintenance identity.

## Recover and rehearse

On an isolated recovery host, obtain read access, the repository password and a private parent directory with enough space. Resolve the full snapshot ID from the protected backup log and compare repository, installation and timestamp with the snapshot listing. Specify a fresh child directory. On Windows restrict its parent ACL to the operator before recovery.

```sh
restic snapshots --tag fleet-postgres --json
node scripts/offsite-backup.mjs restore "$full_snapshot_id" "$new_directory"
pg_restore --list "$new_directory/fleet.dump"
```

Provision a disposable PostgreSQL instance matching the deployed major version. Independently verify its identity and that its database is empty. Supply the isolated connection through the normal PostgreSQL service or password file. Run the import below, then compare the installation marker, schema version, inventory, orders, COD balances and audit records with the saved checkpoint. Reapply and verify runtime grants. Record recovery duration and the gap since the source checkpoint, reconcile later writes and obtain cutover approval. Remove recovered plaintext under the installation's retention policy.

```sh
pg_restore --exit-on-error --single-transaction --no-owner --dbname="$isolated_database" "$new_directory/fleet.dump"
```

## Repeat the disposable database drill

From the repository root, run `node scripts/verify-offsite-backup.mjs` as an unprivileged user with restic and the PostgreSQL server and client tools on PATH. The drill uses a temporary PostgreSQL cluster on loopback, fresh credentials, two databases and a local restic repository. It removes its artifacts after stopping the cluster.

PostgreSQL 16.16 and restic 0.18.1 passed the drill on Windows. It created a real custom-format dump, uploaded it, checked every repository data pack, recovered the exact archive bytes, refused overwriting the recovery directory and imported the archive into a separate empty database. Both synthetic order IDs and their amounts matched, totaling 49.75. Remote storage, deployment scheduling, access controls and production recovery objectives still require an operator rehearsal.
