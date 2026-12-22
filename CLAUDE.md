# 961 Auto Parts
The name people see is "961 Auto Parts", from `js/brand.js`. It was App Parts before, and technical names such as the repository, the packages and the `X-App-Parts` header still say so: leave them.

Car parts marketplace for Lebanon. A driver adds a car, finds a part that fits, and orders it cash on delivery; a supplier confirms and delivers; an admin confirms fit and looks after what stands still.

## Read first
- `docs/CUSTOMER-APP.md`: what runs today, why, and what is missing before real customers.
- `docs/DESIGN-SYSTEM.md`: the current visual direction. The owner rejected an earlier one as unclear and unattractive.
- `docs/ARCHITECTURE.md`: layers, borders held by tests, measured speed, releases and limits.
- `docs/HOSTING.md`: the server, its backups and how to update it. `deploy/test.sh` runs all of it in CI.
- `docs/later` and `packages/later`: payments, the roadside engine and older proposals. Nothing that runs may import them.

## Layout
- `apps/web/public`: the app. Native ES modules, no build step, no client dependencies.
- `apps/api/src`: Node HTTP API that also serves the app. New routes go in `app-routes.mjs`, SQL in a service, and what a shared link says in `page-heads.mjs`.
- `apps/demo`: the app as plain files, with its server and PostgreSQL (PGlite) inside the page, for a link anyone can try. `vercel.json` says how it is served.
- `packages/domain/src`: shared rules, including `taxonomy.mjs` for part kinds and search words, and `guide.mjs` for what each kind does.
- `packages/catalog/cars.json`: the cars, each with a recorded source. Real data, unlike the demo parts.
- `database/migrations`: PostgreSQL. Stock, order and money rules live here as functions.
- `prototypes`: superseded by `apps/web`.

## Commands
```sh
npm ci
export DATABASE_URL=postgres://user:password@127.0.0.1/app_parts
npm run migrate && npm run seed:demo && npm run dev
npm run cars       # puts packages/catalog/cars.json into the database; safe to repeat
npm run test:all
npm run lint       # ESLint and Prettier; npm run format fixes layout
npm run test:race  # many buyers and a supplier on one offer at once; makes and drops its own database
npm run test:load  # how many drivers one local server can take; docs/ARCHITECTURE.md has the last figures
npm run test:e2e   # needs DATABASE_URL, the seeded app running and Playwright's Chromium
npm run test:admin # the admin's side in a browser; same needs
npm run demo:build # makes dist/demo; npm run test:demo tries it, or BASE_URL=https://… one that is online
npm run invite:admin -- "Name" https://site  # single-use link that makes one device an admin
npm run test:book  # the car's book, services and warning lights in a browser; same needs
npm run test:look  # same needs; accessibility and layout rules on every main screen
npm run push:keys  # prints new notification keys as environment variables; never commit them
npm run whatsapp:template  # creates the phone-code message in the owner's WhatsApp account; needs its key
```

## Rules
- Never edit an applied migration; the runner checks checksums. Add a new one.
- A new table is closed to the running app until `scripts/grant-app.mjs` lists it. CI runs the app with that role.
- Lock a `supplier_offers` row `FOR NO KEY UPDATE`, never `FOR UPDATE`: every order holds a foreign key on it, and `FOR UPDATE` makes buyers wait for each other for ever.
- Every string exists in Arabic (Lebanese dialect, default) and English. Tests enforce it.
- Change colours, sizes and spacing in `packages/design-tokens/tokens.json`, then run `npm run tokens`. Stylesheets hold no raw values. A new colour needs its dark twin under `dark`.
- `apps/web/public/js/domain` is a copy of rules from `packages/domain`. Edit the original, then run `npm run share`.
- `/v1/shop` answers are kept for 15 seconds (`memo.mjs`). A route that changes stock, price or fit must be covered by `changesStock` in `app-routes.mjs`.
- A phone may still run yesterday's screens: an API answer may gain a field, never lose one in the same release.
- A part kind or car photo that is new needs its picture for shared links: `build_share_images.py`.
- Reusable markup goes in `js/components.js`, `js/supplier-components.js` for the supplier's side or `js/admin-components.js` for the admin's, and is shown, in every state, at `/library`.
- The CSP forbids inline styles and scripts. Set dynamic positions through the CSSOM.
- Build markup with the `html` template so values are escaped.
- A supplier's word on fit shows as "حسب المورّد", never green and never as confirmed. Only reviewed evidence is.
- Never claim fit, stock, arrival time or a diagnosis the data does not support.
- A car, a year or a statement about a part needs a recorded source. `reviewedBy` in `guide.mjs` stays empty until a named mechanic has read it.
- Seeded makers, prices and suppliers are fictional. Never present them as real.
- Check screens at 320px, 390px and desktop, in both languages.
- `PHONE_CODES=test` shows phone codes on the screen. It is for the demo only and never means a number was proved.
- A car or maker that sounds like a part goes in `notParts` in `taxonomy.mjs`. The catalogue test names the ones that are missing.
- The admin's side never shows who an order is for: customers are promised that only their supplier sees their name, number, address and car. A test reads `admin.mjs` for it.
- Every change an admin makes goes through a function in the database that calls `admin_name` first and `log_admin` last.
- The words of the admin's side are in `js/admin-words.js`, so that customers never download them.
- The car's book is the driver's word. Offer choices for a reminder, never pick one; an estimate says "about"; a page a buyer sees says nobody checked it and never holds a name, cost, note or paper.
- Nobody is in the services directory before an admin has called. No ratings and no opinions about people.
- Words of the car's book are in `js/book-words.js`, those of services and warning lights in `js/service-words.js`: they are downloaded with their screens. Commas between words come from `t.comma`.
- `/roadside` and `/lights` must open without a signal. Routes marked `alone` in `app.js` do not wait for the server.
- The repository is public: no secrets, customer data or supplier data.
