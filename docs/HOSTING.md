# Putting the site on a server
To show the app to somebody there is no need for one: `npm run demo:build` makes `dist/demo`, plain files that any host can serve, with the server and the database inside the visitor's own tab. Everything in it is invented, each visitor has it alone, and it forgets all when the page closes. It is for looking and trying, never for selling. A real site is what follows.

For an Ubuntu server such as Oracle Cloud's, by hand the first time and with one command after that. Everything below is run by `deploy/test.sh` on every change, except step 2, which only exists at Oracle.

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
```sh
git clone https://github.com/premiumtechnologiessolutions-max/app-parts 961 && cd 961
deploy/setup.sh demo                     # invented parts and shops, to try it
deploy/setup.sh live 961autoparts.com    # the real one, with your own address
```
The demo and the live site have separate databases and one runs at a time: `MODE=demo deploy/stop.sh` stops the demo. The first start takes a few minutes. It ends with the address, or says what is still closed.

Then make yourself an admin. The link works once, within an hour:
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
