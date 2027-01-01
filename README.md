# 961 Auto Parts

**Lebanon · 1.0.0-rc.1** · [Release checklist](docs/RELEASE.md) · [Contributing](CONTRIBUTING.md) · [Private hosting](docs/SHARED-HOST.md)

The driver can keep a photo per car in the current browser. Photos stay out of supplier
requests, insurance messages and public history. The [standalone demo](apps/demo/README.md)
keeps all customer data in memory and resets on reload.

> [Run the local driver, supplier and insurance demo](docs/DEMO-STUDIO.md) with a disposable catalogue and separate role sessions.
>
> **961 global platform review** · [Architecture and changes](docs/GLOBAL-PLATFORM.md) · [Market decisions](docs/COUNTRY-READINESS.md) · [API, security and recovery](docs/GLOBAL-OPERATIONS.md) · [Measured results](docs/ENGINEERING-ACCEPTANCE.md)
>
> Number search now supports compact OEM references, Arabic digits and reviewed-only vehicle matches. See [the search benchmark](docs/ENGINEERING-ACCEPTANCE.md#concurrent-number-search).
>
> Lebanon is the only transactional engineering market. The other countries are isolated previews. No commercial market has been approved. Use test data only. Unattended roadside dispatch is disabled.

Lebanon-first automotive commerce and service platform under development.
The goal is a consistent customer journey from vehicle identification and part
fitment through offer comparison, checkout, maintenance and roadside assistance.

## Run it
With Docker:
```sh
docker compose up --build
```
Or with Node.js 22+ and PostgreSQL 16:
```sh
npm ci
export DATABASE_URL=postgres://user:password@127.0.0.1/app_parts
npm run migrate && npm run seed:demo && npm run dev
```
Open <http://localhost:3000>. Try the supplier side with
`npm run invite -- "مورّد تجريبي، الدورة"` and open the printed link in another browser.

For the admin's side, run `npm run invite:admin -- "Your name"` and open its link in a third browser.

Seeded makers, part numbers, prices and suppliers are fictional.

## Test
```sh
npm run verify     # lint, formatting, both type checks, then the unit and HTTP tests
npm run test:all   # units and HTTP boundary
npm run test:load  # how many drivers one local server can take
npm run test:race  # many buyers at once on one offer (needs PostgreSQL)
npm run test:admin # an admin confirms parts and looks after orders and shops
npm run test:e2e   # customer orders, supplier delivers (needs a running, seeded app)
```

## Repository map
- `apps/web` — the customer app and supplier screen, see `docs/CUSTOMER-APP.md`.
- `apps/api` — the server: the API, the app's files and what a shared link says. See `docs/ARCHITECTURE.md`.
- `packages/domain` — business invariants and domain tests.
- `database/migrations` — incremental PostgreSQL schema and transactions.
- `database/tests` — rollback-only synthetic integration fixtures.
- `packages/design-tokens` — semantic design foundation.
- `packages/assets` — original visual candidates, model source, versioned GLB,
  rendered previews and integrity manifest.
- `prototypes` — the earlier static prototype, superseded by `apps/web`.
- `packages/later`, `docs/later` — payments, the roadside engine and older proposals. Tested, not running.
- `docs` — what runs today: the product, its design, its architecture and its server.

## Status
The customer journey runs end to end with demo data: add a car, find a part, order
cash on delivery, supplier confirms and delivers. It is not live: `docs/CUSTOMER-APP.md`
lists what must be true before real customers use it.

Pull requests run the [engineering checks](.github/workflows/checks.yml) and
[CodeQL](.github/workflows/security.yml). The server jobs exercise installation,
updates and recovery on x86-64 and ARM64. A merge updates the source tree.
Hosting and commercial release have separate approval steps.

Catalogue photos are illustrative. No affiliation with vehicle manufacturers is implied.
