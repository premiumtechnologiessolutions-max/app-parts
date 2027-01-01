# Engineering acceptance review

27 December 2026 · Lebanon-first candidate · [Draft PR 16](https://github.com/premiumtechnologiessolutions-max/app-parts/pull/16) into codex/961-driver.

**Decision** · The demonstrated workflows are ready for internal engineering review with test data. The platform is not ready for a customer pilot, commercial launch or a country launch in any of the six markets. No global average is used. A single failed safety, financial, privacy or launch condition is sufficient to stop a release.

## Review method

Scores are engineering judgments, not adoption measurements or certificates. Each row considers completeness, correctness, usability, accessibility, security, reliability, performance, maintainability, data integrity, test coverage, operations and localization. A score of 5 indicates useful partial implementation. A 7 indicates tested workflows with material gaps. A 9 would require sustained operational and independent validation. A 10 requires complete evidence on all dimensions. A limited local test cannot meet the last two standards. This is a second-pass review of the implementation, not a third-party assurance engagement.

| Department | /10 | Executed checks and result | Material limitations and owner of next evidence |
| --- | ---: | --- | --- |
| Driver | 7 | Global journey passed four combinations, guest discovery, country preview, vehicle, search, order, history, appointment and emergency. Driver test passed local photo, quote drafts and ratings. | Driver team needs physical devices, supervised first-use testing and consent review for personalization. |
| Vehicle intelligence | 5 | Catalogue and image consistency tests passed. Vehicle years expose provenance and a separate sourced-specification collection. | Catalogue needs a licensed fleet census, trim, engine, VIN and market availability. Model-year candidates and 419 model labels represented by 418 photographs are not certified fleet coverage. |
| Parts and fitment | 7 | Catalogue passed 63 parts, 52 used offers, supplier-specific claims, source expiry and withdrawal, Arabic-digit OEM and side search and rejection after fitment changed. Admin test passed reviewer attribution and retraction. | Catalogue needs live reviewed source imports, supplier warranty evidence and real-world relevance sampling. A source table does not license the data. |
| Marketplace | 7 | Checkout replay, delivery approval, delivery, returns, concurrency and cancellation passed. Four available pieces produced four orders from twenty buyers in each of five trials. | Operations needs real seller accuracy, return transport, warranty fulfilment and reconciliation. One case per order and kind. No payment or refund is implied. |
| Supplier | 7 | Browser journey passed onboarding, stock, order handling, loss of access and suspension. Scoped 30-day metrics checked against membership and an unrelated account. | Partnerships needs real KYB, delivery zones and measured seller response. No profit estimate or confirmed settlement. |
| Garage | 8 | Maintenance entry, stale odometer, reminders, controlled sharing, account transfer, private dual-currency ledger, duplicate submission, CSV and access denial passed. | Privacy and vehicle teams need document lifecycle, shared-device recovery, real phone delivery and verification of manufacturer schedules. |
| Insurance | 5 | Published tariff eligibility and expiry tests, integer cents, legacy quote conversion, deductible zero, seven-digit limit, exclusions, status, rating update and removal passed. | Insurance operations needs refreshed products, approval for personalised quotes, trustworthy review sampling and consumer disclosures. No live insurer integration. |
| Service network | 6 | Directory correction, provider mandate, publish, request, accept, cancel and concurrent request collision passed. Revoked mandate and premature completion rejected. | Partnerships needs staffed workshops, verified control, realistic duration, schedule capacity, no-show and notification policies. One active booking per time and mandate. |
| Roadside and emergency | 4 | Three sourced LB contacts accessible with delayed configuration. Offline saved contact and request denial passed. No new coordinates accepted. | Safety needs authoritative local review, dispatcher, location consent and escalation. No operational rescue assignment. |
| Administration | 7 | Separate customer, seller and admin identities passed review, complaint handling, return resolution, role isolation, masking and audit checks. | Trust needs scoped internal teams, appeals, fraud investigation and audited market release approval. Support outcomes do not prove refunds. |
| Financial integrity | 5 | COD price/version and delivery approval, original currency, decimal validation, exact decimal price display beyond the safe integer range, integer expense totals and historical isolation passed. | Finance needs tax and invoice treatment, supplier settlement, commissions, refund ledger, signed webhooks and independently reconciled adapters. No automatic FX conversion. |
| Design and accessibility | 7 | Browser layout suite, axe checks, keyboard activation, form recovery, reduced motion and dark samples passed. A manual visual check exposed a squeezed maintenance field and prompted a regression assertion. | Design needs VoiceOver, TalkBack, zoom, hardware keyboard, physical foldable and phone checks. No WCAG conformance claim. |
| Localization | 6 | Arabic and English journeys and country previews passed. Corpus covers Lebanese Arabic, English, French terms, transliteration and Arabizi. | Content needs local dialect, legal and validation sign-off. Some legacy strings still rely on inline language choices. Other packs do not provide local commercial workflows. |
| Security and trust | 6 | Restricted-role DB, cross-market, cross-account, CSRF/session, privacy and audit tests passed. Production dependency audit and redacted tracked-source check found no flagged items. | Security needs independent assurance, retention controls, elevated account recovery, secure off-site backups and local counsel. No claim of complete security or compliance. |
| Performance and reliability | 7 | Local 64-way test, race suite, slow, malformed, failed response, offline, reconnect and restart checks passed. Initial resource size below. | SRE needs production-like data distribution, public mobile networks, sustained soak, alert recipients and recovery drill. |
| Delivery engineering | 7 | Local gates passed. CI runs code, SQL, browser, architecture-specific deployment and a single conclusion. CodeQL runs separately. | Release team needs independent approval and recurring restoration checks. See the PR's final check runs for each SHA. |

## Test record

| Procedure | Evidence |
| --- | --- |
| npm run lint, npm run typecheck | Passed. ESLint, formatting and strict TypeScript on the files in jsconfig.json. No claim of whole-tree static type coverage. |
| npm run test:all | 352 passed, 0 failed, 0 skipped. Includes regression tests of deferred code while runtime import tests continue to exclude it. |
| npm run test:markets | Two disposable LB/JO databases and restricted logins. Identity immutability, foreign market rejection, grants and repeated migration passed. API tests separately deny preview access for all five markets. |
| Migration and SQL | 62 files on fresh PostgreSQL 16, second pass applied 0. All 19 SQL fixtures completed. Restricted runtime started in production mode, fresh cookie checked Secure and demo off. |
| npm run test:race | Five twenty-buyer stock trials, an eight-click replay, price revisions, concurrent cancellation and product hiding passed. |
| npm run test:search | 240 distinct lookups with a restricted temporary login, including missing numbers and OEM fragments. See below. |
| npm run test:catalogue | Real PostgreSQL transaction, pagination, exact claim ownership, withdrawn provenance, number and side search, order replay and incompatible checkout passed. |
| npm run test:e2e, test:book, test:admin | Passed on a fresh synthetic database with separate limited login. Local ephemeral VAPID test and receiver only. Includes failed codes, supplier and admin actions, service history, public link revocation, appointment race and complaints. |
| npm run test:driver, test:resilience | Passed photo and insurance interactions, invalid ratings, delayed orders, keyboard and dialog behavior, direct checkout, retry and navigation races. |
| npm run test:global | Includes typed OEM references, reviewed-only filtering, evidence display, privacy and condition-specific confirmation text. Passed Arabic RTL and English LTR at 390×844 and 1360×900. Each run used its own synthetic seller and a real browser order, provider response, driver approval, delivery, return review, expense, booking and cancellation. No external communication. |
| FULL_LAYOUT=1 npm run test:look | 52 screen states. Both languages at 320, 390 and 1280 wide. Additional sweeps at 360, 430, 600, 768, 820, 844 landscape, 900, 1024, 1440 and 1920. Arabic dark samples at 390. Country preview separately exercised with axe and keyboard. |
| Relevance | 13 labelled part queries and 8 directional queries returned the expected kind and top suggestion. 25 symptom phrases routed to help without a parts suggestion. Six negative examples stayed outside those routes. This hand-labelled suite does not measure real traffic. |
| npm audit --omit=dev --audit-level=high | 0 reported production vulnerabilities at review time. No assurance about future advisories. |
| Gitleaks 8.30.1 | Local redacted working-tree scan found no leaks. CI verifies the pinned scanner digest and scans the committed archive. |
| deploy/test.sh | Both x64 and ARM64 jobs passed the install, backup, restore, update and rollback procedure on [bc00838](https://github.com/premiumtechnologiessolutions-max/app-parts/actions/runs/52072757762). [Security](https://github.com/premiumtechnologiessolutions-max/app-parts/actions/runs/52072757672) passed. Always verify the newest PR head too. |

## Local performance

Windows, Node 24.18.0, PostgreSQL 16, limited app role, synthetic catalogue, loopback. Release hfuOOvX-gg6H started with 44 distinct versioned shell references and 101,156 Brotli-encoded response bytes across them. This measures the resources in the HTML, not total page bytes, photographs, LCP or an entire cold install. Prior baseline was 90,401 bytes. The additional 10,755 bytes require follow-up if the shell grows further.

npm run test:load ran before the final copy-button layout adjustment for 10 seconds with 64 concurrent drivers. 3,014 visits generated 12,056 responses, all with HTTP 200. That is about 301 visits/second locally. The load harness checks status codes. Semantic and transactional correctness are tested separately. Another local run returned 2,189 complete visits with part p99 of 557 ms, demonstrating variability.

| Route group | Median ms | p99 ms |
| --- | ---: | ---: |
| Open | 5 | 59 |
| For sale | 50 | 101 |
| List | 54 | 141 |
| Part | 99 | 188 |

A separate attempt ran two browser suites simultaneously on this 8 GB workstation. PostgreSQL cancelled one supplier catalogue substring search at its configured statement timeout (SQLSTATE 57014). The checkout suite then timed out waiting for the next screen. The expanded layout run also logged responses of 2,083 and 1,046 ms. Both suites passed when run separately with the same thresholds. The load harness does not exercise that substring search. Reproduce and profile it under sustained contention before a pilot. A successful isolated rerun does not establish the cause or eliminate that risk.

A landscape Chromium session at 844 × 390 with simulated 40 px horizontal and 21 px bottom insets kept the navigation between x=40 and x=804 and above y=370. The purchase bar ended at the navigation boundary y=317. No physical device was tested.

Use zero bad responses, zero oversell, shell below 105,000 Brotli bytes and repeated local p99 below one second as investigation thresholds for this same harness. Establish device, throughput and availability targets on staged production-sized data. The public routes use bounded pagination and short-lived cache entries. Customer writes recheck live state. Review correlated fitment, OEM substring lookup and aggregate queries on realistic volumes before introducing another index or search engine.

### Concurrent number search

Run npm run test:search against a local test PostgreSQL installation with database and role creation rights. The script builds and removes its own disposable installation, uses the restricted web grants, and keeps the five-second statement timeout. It checks returned part numbers, offer prices and no-match responses. The fixture contains 20,000 synthetic parts, 20,000 offers and 20,000 current OEM references. Each group runs 60 distinct searches in batches of ten, half with a vehicle. The first group includes initial connections. This measures shop.parts at the service boundary including the PostgreSQL pool, without browser, HTTP or missed-search logging.

| Search | Prior median / p95 ms | Current median / p95 ms |
| --- | ---: | ---: |
| Part number | 198.0 / 389.9 | 29.6 / 228.2 |
| OEM reference | 129.6 / 248.0 | 29.0 / 38.8 |
| Reference fragment | 126.3 / 208.2 | 30.2 / 40.8 |
| Missing number | 64.2 / 158.5 | 28.9 / 42.2 |

Baseline used bc00838 and the same test workload before migration 0062. A sample EXPLAIN ANALYZE on the old single-number plan scanned all 20,000 offers and inventory rows. The revised plan looked up the candidate part and its available offer by index. These runs were on the same workstation in separate sessions. Timings include normal resource variation. Production catalogues with many suppliers, sparse data, broad queries, mixed writes and realistic traffic still need profiling. A passing service test does not prove that the earlier mixed-browser timeout can never recur.

An additional local HTTP run used the same synthetic catalogue plus the demo seed. The API ran with its restricted database login on loopback before the final header-only styling change. During a 15-second run of the existing 64-client browsing workload, ten additional search clients exercised the same 240 number, OEM, fragment and absent queries. All returned 200 and the expected results during the overlap. Search p95 times in that order were 162.5, 150.9, 131.7 and 297.1 ms. The slowest request was a miss at 432.6 ms. The batch took 3.738 seconds. The simultaneous browse run completed 3,776 visits with no non-200 responses. This was a separate local exercise, not a CI throughput requirement or public capacity assessment.

A visual review at 320 px with enlarged text found a split language label that page-width assertions did not detect. The header now adjusts spacing and the book journey checks the actual rendered text range, button dimensions and page width in both languages at 320, 360, 380, 381, 390 and 460 px.

## Buyer journey verification · 28 December 2026

On a new database with schema 0063 and the restricted web login, both languages at 390 and 1360 pixels passed a second order arriving while the first awaited delivery approval. The earlier decision remained visible with its original 1.6 L vehicle and USD 14.95 total. After delivery, adding another Corolla of the same year with a 1.8 L engine did not redirect the maintenance draft. A supplier, a different car and an order still awaiting delivery could not use the installation link.

Two concurrent writes for one delivered order produced a single USD 14.95 entry and one conflict. Deleting it permitted a corrected USD 19.95 installation. The order still showed USD 14.95 due, the supplier response excluded maintenance and vehicle keys, and a separate USD 45 expense brought the book to USD 64.95. Archival disabled the shortcut. These checks cover entries linked from the order. Independent manual entries remain the driver's responsibility.

The isolated directory test carried a USD 750,000 MEDGULF property limit through language changes, clipboard success and manual selection. Switching to ADIR removed the inapplicable limit. Moving the browser clock beyond the review window blocked copying the expired figure. The amounts used in tests are fixtures or published illustrations. The release blockers and department judgments above still apply.

## Release blockers

No actual supply, workshop contract, dispatch network, live insurer access, licensed fitment feed, professional legal sign-off, authorized payment provider, live device validation, staffed support, regional incident owner or protected off-site recovery evidence has been established here. See [country decisions](COUNTRY-READINESS.md) and [operations](GLOBAL-OPERATIONS.md).
