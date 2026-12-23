# How it is built
What runs, where the borders are, and what holds them. Why each choice was made is in `CUSTOMER-APP.md`.

```
phone ── Caddy (HTTPS) ── one Node process ── PostgreSQL
                          │ static-site   the app's files, for good, under /r/<release>/
                          │ page-heads    what a link says in WhatsApp and Google
                          │ app-routes    every address of the API, in one table
                          │ services      shop, customer, car-book, supplier-desk, admin, places
                          │ workers       notifications and reminders
                          └ packages/domain   rules shared with the browser
```

There is one server, one route table and one database. Nothing is split into services, because nothing yet needs to be deployed or scaled alone.

## Layers
| Layer | May | May not |
|---|---|---|
| `packages/domain` | Decide: what a word means, when something is due, what a form accepts | Know of a server, a database, a clock it was not given, or a screen |
| `database/migrations` | Move stock, orders, money and rights, in functions that finish or do nothing | Be edited once applied |
| Services in `apps/api/src` | Ask the database, shape an answer | Read a request |
| `app-routes.mjs`, `http-routes.mjs` | Check who asks, how often and in what shape | Speak SQL |
| `apps/web/public/js` | Draw and ask | Reach into the server; it gets copies of domain rules through `npm run share` |
| `packages/later` | Wait: payments and the roadside engine, tested, not running | Be imported by anything that runs |

`apps/api/test/architecture.test.mjs` fails when one of these borders is crossed, and when a module exists that nothing opens.

## Who may do what
- The app's database role, `app_web`, owns nothing. `scripts/grant-app.mjs` lists what it may do with each table; one that is missing there is closed. Every browser test runs with that role, because that is how a forgotten right is found.
- A device is known by a random cookie, kept in the database as a digest. A write also needs the `X-App-Parts` header, which another site cannot send.
- Whose something is gets decided in the query itself, so a wrong id answers 404 and never "not yours".

## Speed
Answers that are the same for everybody (what is for sale, a list, a part) are kept in memory for 15 seconds and dropped at once when a supplier, an admin or an order changes stock (`memo.mjs`). When many ask for the same thing at the same moment, the database is asked once. Prices and stock are always read again when an order is placed, so a kept answer can never sell a piece twice.

`npm run test:load` measures it: people who each open the app, see what is for sale for their own car, open a list and a part.

Measured on 22 December 2026 with 40,000 parts, 120,000 offers and 64 people at once, with the server, the database and the test itself sharing two processor cores:

| | Before this work | Now |
|---|---|---|
| Whole visits a second | 11 | 58 to 64 |
| Wrong answers | 36 | 0 |
| "What is for sale for my car", half within | 4,700 ms | about 0.1 to 0.15 s |
| A list of parts, half within | – | about 0.65 s |

This is one machine asking itself. It says nothing about Lebanese mobile networks or about the Oracle server; measure again there.

## A release
1. The server names the release after the content of its files. Everything lives under `/r/<release>/` and a phone keeps it for good; only the page itself is asked for again.
2. A phone with a weak signal opens the release it has. So an answer of the API may gain a field but must not lose or rename one within a release: the screens of yesterday still ask.
3. Migrations run before the new version starts, so they must leave the old one working. Remove a column one release after the last code that reads it.
4. `/health/version` says which release and which commit is running and since when. `deploy/update.sh` backs up first, waits for a healthy answer and goes back by itself without one.

## When something breaks
- `/health/live` says the process runs, `/health/ready` that it reaches the database.
- An error on a phone is counted under `/admin/errors` with the kind of screen and the place in the code (`js/oops.js`, `phone-errors.mjs`). Ids, numbers, addresses and typed words are left out before it is sent and again before it is stored.
- An answer that takes more than a second is logged as `SLOW_ANSWER`, with ids, tokens and the question after the `?` left out.

## The pipeline
`checks.yml` runs on every pull request: rules and unit tests, migrations on an empty database, a race for the last piece, a load that must bring no wrong answer, every browser journey with the limited role, and a whole server that is installed, backed up, restored, updated and rolled back, on Intel and on ARM like the Oracle machine. `Everything passed` is the one check to require before a merge. `security.yml` reads the code for known weaknesses each week and on each change. Every action is pinned to a commit, and Dependabot proposes updates once a week.

## Limits to know
- **One process.** Rate limits and kept answers live in its memory. Before a second one: move the limits to the database, and accept that the other process may be up to 15 seconds behind.
- **One machine.** If it is lost, the last nightly backup is what remains, and only if it was copied elsewhere. An update stops the site for a few seconds.
- **Ten connections to the database** (`bootstrap.mjs`). More people wait their turn; the load test shows for how long.
- **No staging site.** The demo is one, once it is on a server of its own.

## Vehicle ownership milestone

The owner garage read includes this month's recorded totals. The existing owner-only vehicle query supplies the scope. No wallet is returned on a shared car link, supplier order or admin record. The new route /garage/:id/expenses is lazy-loaded, and /v1/me/cars/:id/expenses is authenticated through the existing personal route middleware. API and browser share expense validation in packages/domain/src/expenses.mjs.

- GET accepts month YYYY-MM and a zero-based page. It selects a single year in Beirut local dates. One statement produces totals grouped by month, category, source and currency plus 25 payments for the selected month. LIMIT applies only to payment rows. A second page may shift if the owner changes the records concurrently. Scope is active, owned vehicles only.
- POST accepts a UUID id, on, category, currency and amount as a decimal string. Validate dates against Beirut today. USD uses integer cents and LBP uses whole pounds. No quotes, rates or conversions. Retrying the same payload with the same id while it exists returns the existing row. A reused id with different data never overwrites it. Keep the draft and ID in memory during language switches. Reloading starts a new draft, so check the ledger before re-entering a payment after a lost response. Never enqueue a payment offline.
- DELETE /:expense requires an explicit user action, confirmation and owner match. It affects only the standalone expense. Source book events must be changed in the book. There is no automatic matching between a separately entered receipt and a book expense. Warn users against double entry.
- The CSV export is an annual aggregate, generated in the browser from the selected year's summary. No vehicle ID, names, attached receipts or free-form descriptions. Existing historical expenses remain in maintenance_records and are counted by service day. The monthly summary is the sum of both sources, not a second copy. SQL emits totals as strings and JavaScript sums with BigInt.

### Migration and recovery

Apply 0056_vehicle_expenses.sql using scripts/migrate.mjs then rerun scripts/grant-app.mjs before starting the new build. Only the new table and index are created. No existing columns are changed. The web role receives SELECT, INSERT and DELETE there. Back up before rollout. To roll back, revert application code to e446683 and leave the additive table intact. Its rows will be invisible in the older application. Reapply the current grants on upgrade and reconcile by vehicle, month and currency. Do not drop owner data. Benchmark monthly aggregation with representative multi-vehicle histories before expansion.
