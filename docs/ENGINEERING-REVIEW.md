# 961 Auto Parts engineering review

## Audit and acceptance plan

Baseline fbf946f. Keep the native module client, shared domain package, PostgreSQL rules, narrow application role, CSP and immutable releases. Preserve API fields for installed clients. Tests use fictional supply on loopback.

| Priority | Observed on inspection | Release check |
| --- | --- | --- |
| High | Catalogue stops at 60 and offer details at 50. Claims can come from other conditions or a different seller from the price. | Exercise >60 parts and >50 offers, duplicates and equal prices, condition and car filters, direct checkout, order snapshot and reviewed exclusions against PostgreSQL. |
| High | Repeated form names mix insurers. Cached values can replace saved ones. Checkout retry identity ignores vehicle. | Change language, company, cover and history. Reject invalid values, preserve drafts and persisted choices separately. Keep retries idempotent for the same vehicle. |
| High | Network and parse failures can remove an entire dashboard. Emergency content depends on boot in some paths. | Simulate stalled and malformed answers, offline reload, navigation races and recovery. Keep urgent actions usable. |
| Medium | Full refresh after rating closes the form. Fixed controls can obscure focus. Some tablet widths switch to desktop navigation too early. | Preserve context, prevent concurrent sends, test keyboard, dialog, motion, dark mode, RTL/LTR, phone landscape and 320–1920 CSS pixels. |
| Medium | Insurance reference data mixed with rendering, no type gate, no general production build command. | Validate boundaries, isolate sourced data, check typed JS contracts, boot production configuration and verify versioned assets. |

## Scope

- Driver routes cover search, catalogue, detail, checkout, orders, garage, ownership history, photos, policy comparison, services, warning lights and roadside assistance.
- Shop and administration cover invitations, offers, delivery, review, moderation, directory, audit and error queues. Shared shell, controls and recovery changes apply here too.
- Verify design library and generated domain and token files. Historical prototypes and deferred business modules stay outside the release.
- No change to order expiry, payment policy, tariff validity, consent, or market activation. No customer or insurer contacted. Automated accessibility checks complement keyboard and visual review and do not certify WCAG conformance.

## Implementation and review

### Catalogue and orders

The API accepts an optional positive, decimal `page`. Cards keep category or search, fit and condition in the URL. The catalogue uses deterministic price and ID ordering after the fit and availability ranking. Its 60-item window exposes whether another page exists. An empty later page links back to the first page. Only an empty first search can register a missed search.

Supplier claims now join the live selling organization before price aggregation. A claimed card links to the specific seller and shows that condition and price. Other unreviewed offers can remain visible on an unrestricted search. The car filter prices only the offers supporting a match, unless the part itself has been verified. Reviewed incompatibility excludes the part. Product pages segment 50 offers per condition and include total counts and minima for the entire group. Checkout can retrieve a selected offer after it moves pages. Inventory and compatibility are rechecked at order time.

Page numbers refer to current stock. Concurrent catalogue edits may move a card between pages. A frozen result set would need a different contract. The retry key is scoped to offer, quantity and selected vehicle, and remains usable within a loaded tab when storage is unavailable. Existing server-side request replay and transactional stock reservation stay in force.

### Personal data and insurance

Quote edits and disclosure state are isolated by vehicle, policy and provider. Unchanged forms never override saved values on return. The tariff is an expiring, sourced comparison for private passenger cars with one annual premium per coverage limit. Ratings stay per account and insurer. A zero removes the vote. Rating changes update that provider in place and keep keyboard focus. Personal quotes and custom photos are device-local. Do not infer a verified policy or insurance entitlement from a rating.

Delivery consent is retained through editing and is separate from temporary form state. Pairing to another garage clears delivery details, session form drafts and local emergency contacts. The worker stores the public home shell and the dependencies needed for emergency guidance. It does not use a shared car history head as its fallback or store API responses.

### Test entry points

The normal checks are `npm run lint`, `npm run test:all`, `npm run typecheck` and `npm audit --omit=dev`. Strict TypeScript checks cover the JS contracts named in `jsconfig.json`. There is no runtime TypeScript or bundler. The server constructs the production release at startup using `loadSite`.

Use an isolated test database, owner connection for fixtures, and a separate app connection with grants. Run `npm run test:catalogue` and `npm run test:race`. The first rolls back its own fixture and the second uses a disposable database. With the local demo running, run the existing e2e, book, admin and look journeys plus `npm run test:driver` and `npm run test:resilience`. Set `FULL_LAYOUT=1` for the additional viewport sweep. Widths are 320, 360, 390, 430, 600, 768, 820, 844, 900, 1024, 1280, 1440 and 1920. The 844 × 390 pass covers landscape. Dark mode is a separate Arabic 390px sample.

An axe target partially hidden near a sticky bar is checked again after normal focus. The check requires focus on the control, an unobstructed centre and a passing axe remeasurement. Keyboard traversal also runs separately at three sizes. Browser tests simulate dropped and malformed responses, late results, offline navigation, focus return and closing a modal with Escape.

### Before commercial traffic

Verify inventory and response times with actual suppliers. Resolve unanswered order handling as an explicit business policy. Verify insurer sources and brand rights and decide how to moderate community ratings. Validate production HTTPS, backup restoration, real notification delivery and mobile assistive technologies on target devices. Staging and a supervised pilot are the next release gates. Only LB is enabled.

## Local verification on 26 December 2026

- 333 automated tests passed. Lint, formatting, strict checks of the listed modules and production dependency audit passed.
- 56 migrations applied once and skipped on repeat. All 19 SQL fixture files, catalogue integration and concurrency exercises passed.
- Chrome passed 49 screen states across 13 widths in Arabic and English with an additional dark sample. Verified horizontal safe insets of 40px and bottom inset of 21px on an emulated 844 × 390 viewport.
- Buyer, seller, admin, car book, driver and failure journeys passed. Notifications used a local test receiver. No public provider or phone delivery was tested.
- Production startup with a fresh database and app_web produced release `w29_BZpTLlyY`. The 43 initial versioned JS and CSS resources totalled 90,401 bytes with Brotli, excluding fonts, images and deferred modules. Secure session cookie and demo-off configuration checked.
- A five-second loopback load sample with 16 concurrent drivers returned 7,144 correct responses across 1,786 simulated visits. The 99th percentiles were 13 ms for config, 33 ms for stock, 24 ms for the catalogue and 34 ms for a part. This short local run is not a production capacity estimate. During separate overlapping test runs one catalogue response took 1,735 ms.
- The Linux deployment, browser and hardware matrix beyond local Chrome, real insurer pricing and live suppliers remain unverified. No deployment or merge.
