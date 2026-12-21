# App Parts

Lebanon-first automotive commerce and service platform under development.
The goal is a consistent customer journey from vehicle identification and part
fitment through offer comparison, checkout, maintenance and roadside assistance.

## Repository map
- `apps/api` — Node.js API foundation, internal service boundaries and adapters.
- `packages/domain` — business invariants and domain tests.
- `database/migrations` — incremental PostgreSQL schema and transactions.
- `database/tests` — rollback-only synthetic integration fixtures.
- `packages/design-tokens` — semantic design foundation.
- `packages/assets` — original visual candidates, model source, versioned GLB,
  rendered previews and integrity manifest.
- `prototypes` — customer UX prototype using the project assets.
- `docs` — engineering, product operations and release contracts.

## Review locally
With Node.js 22+ from the repository root:
```sh
node --test packages/domain/test/*.test.mjs apps/api/test/*.test.mjs packages/assets/test/*.test.mjs prototypes/test/copy.test.mjs
python3 -m http.server 8080 --bind 127.0.0.1
```
Open `http://127.0.0.1:8080/prototypes/customer-mobile.html`. The interface is a bilingual English/Arabic RTL
interactive prototype; it does not send requests, verify fitment, create real
orders, access geolocation or charge money. Review the Lebanon-focused visual
asset gallery at `http://127.0.0.1:8080/prototypes/visual-library.html`.
Configure production services,
authorization, integration, deployment and security gates before any release.

GitHub Actions runs domain, API, PostgreSQL and visual checks. See
`docs/ENGINEERING.md` and `docs/DESIGN-PRODUCTION-CONTRACT.md` for quality
requirements. All visual candidates are illustrative and require review; no
affiliation with vehicle manufacturers is implied.
