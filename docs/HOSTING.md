# Putting the site on a server
For an Ubuntu server such as Oracle Cloud's. The isolated Linux tests exercise installation, upgrade and recovery. They cannot verify a particular cloud account, public DNS or the production certificate.

The steps below use a dedicated host. On a shared host with an existing HTTPS proxy use the [private origin procedure](SHARED-HOST.md). Leave the existing proxy and firewall in place.

## 1. Before you start
- **An address.** Buy a domain and point its `A` record to the server's public IP. To try the demo on a phone you can do without: `setup.sh demo` then uses a free name that leads to your server, such as `1-2-3-4.sslip.io`.
- **A server** with 2 GB of memory or more and 20 GB of free disk. Oracle's Arm servers work too.

## 2. Open the doors at Oracle
Oracle keeps web ports closed until you open them. In the Oracle console: **Networking → Virtual cloud networks → your network → Security lists → Default**, then add three ingress rules with source `0.0.0.0/0`: TCP port `80`, TCP port `443`, UDP port `443`.

## 3. Install Docker, once
```sh
curl -fsSL https://get.docker.com | sudo sh
sudo usermod -aG docker $USER   # then sign out and in again
```

## 4. Get the code and start
Use the reviewed branch and verify the full commit against the passing checks before installation. Choose one setup command. The default branch may still contain an older release.

```sh
git clone --branch codex/961-lebanon-operations https://github.com/premiumtechnologiessolutions-max/app-parts 961 && cd 961
git rev-parse HEAD
test "$(git rev-parse HEAD)" = "${APPROVED_COMMIT:?set the approved full commit first}" || exit 1
deploy/setup.sh demo                     # invented parts and shops, to try it
deploy/setup.sh live 961autoparts.com    # the real one, with your own address
```
The demo and the live site have separate databases and one runs at a time: `MODE=demo deploy/stop.sh` stops the demo. The first start takes a few minutes. It ends with the address, or says what is still closed.

Before you update an existing live installation, follow [the staff access upgrade and enrollment guide](STAFF-ACCESS.md). Keep a trusted operator available. An active staff grant requires separate authenticator enrollment on live installations. See [encrypted backup and restore](OFFSITE-BACKUP.md) for a second recovery location.

To make yourself an admin, redeem the invitation once within an hour, then complete [staff enrollment](STAFF-ACCESS.md). Pricing controls additionally require the [owner permit](LEBANON-OPERATIONS.md).
```sh
deploy/admin-link.sh "Your name"
```

## Afterwards
| To | Run |
|---|---|
| Bring in a new version. Backs up first and goes back if the new one does not answer | `deploy/update.sh` |
| Go back to a backup | `deploy/restore.sh deploy/backups/961-live/<file>.dump` |
| Make a backup now | `docker compose --env-file deploy/.env.live -f deploy/compose.yaml exec backup sh /backup.sh now` |
| See what the app says | `docker compose --env-file deploy/.env.live -f deploy/compose.yaml logs --tail 100 app` |
| Turn on phone codes by WhatsApp | Fill in `deploy/.env.live`, then `deploy/update.sh`. See `CUSTOMER-APP.md` |

## Restoring a verified archive

Use only a trusted archive from this exact installation. A PostgreSQL dump can contain executable code. First put the site in maintenance mode, stop new writes and follow the [staff recovery procedure](STAFF-ACCESS.md) before allowing traffic. The restore script imports into a separate database and checks the Lebanon and live or demo markers before replacing the current database. An absent or incorrect marker leaves the original database in service. Matching markers alone cannot identify a particular installation.

For archives older than migration 0074, verify the installation, provenance and usage independently. Restore to an isolated, empty recovery instance with all external messaging disabled. Check the old records for demo data and confirm the intended market. Only after that check, apply the current migrations in that isolated instance with the appropriate environment and review the resulting market and mode. For a legacy demo the original seed clerk identifies its mode. Stop if uncertain. Verify the accounts, orders, stock, receipts, permissions and logs before making a new dump. Rehearse recovery from that dump in isolation before any live switch. Never edit the markers to force a restore.

## What it sets up
- **HTTPS** by Caddy, which gets and renews the certificates itself.
- **The database** is on a network without a way in from outside. Only the app and the backup reach it.
- **The app** has a database role that owns nothing. It cannot change or drop a table or rewrite the admins' record. `scripts/grant-app.mjs` lists what it may use, and a new table is closed to it until it is listed there.
- **A backup every night** at 03:30, Beirut time. The newest fourteen are kept, and each is read back before it counts.
- **Passwords and keys** are made on the server and stay in `deploy/.env.live`, which only you can read. Keep a copy somewhere safe: the notification keys cannot be made again without every device having to turn notifications on again.

## What it does not do
- **The backups are on the same server.** If the server is lost, so are they. Copy them away regularly, for example from your own computer: `scp -r ubuntu@SERVER:961/deploy/backups .` They hold customers' names, numbers and addresses, so keep them where only you can open them.
- Nobody is told when the site is down. A free monitor that asks for `https://your-address/health/ready` every few minutes closes that gap. `/health/version` says which version runs.
- An update stops the site for a few seconds.
