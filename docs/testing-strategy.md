# 961 Auto • Release evidence and acceptance tests

Record each new run in the implementation progress log with its commit, environment, date, data source, failures and exclusions. The results below belong to one specific baseline. A change to the application needs a fresh run.

## Verified baseline

On 23 December 2026 the [PR 14 code](https://github.com/premiumtechnologiessolutions-max/app-parts/tree/e446683) and [GitHub Actions run 51380644268](https://github.com/premiumtechnologiessolutions-max/app-parts/actions/runs/51380644268) were reviewed against [checks.yml](../.github/workflows/checks.yml). All eight jobs succeeded, including the final aggregation. The review used the recorded job logs. It did not reproduce a production deployment.

| Check | Evidence | What it establishes |
| --- | --- | --- |
| Code | [328 passed, 0 failed, 0 skipped](https://github.com/premiumtechnologiessolutions-max/app-parts/actions/runs/51380644268/job/158749202741) | Node tests, including tests for deferred code and prototypes, alongside lint and dependency checks. A passing test of a deferred engine does not enable it. |
| PostgreSQL 16 | [Database job](https://github.com/premiumtechnologiessolutions-max/app-parts/actions/runs/51380644268/job/158749202728) | Migrations twice, SQL fixtures, race and HTTP load. In five rounds 20 buyers competed for four units, yielding four orders and 16 other responses each round. |
| Cash order and supplier | [Order journey](https://github.com/premiumtechnologiessolutions-max/app-parts/actions/runs/51380644268/job/158749202127) | Chromium used synthetic catalogue data and the limited database role. Search, order, delivery fee, buyer approval, fulfilment and supplier controls ran against the application. |
| Admin and garage | [Admin and car book journeys](https://github.com/premiumtechnologiessolutions-max/app-parts/actions/runs/51380644268/job/158749202664) | Admin moderation and privacy projections, delayed order, record entry, reminders, link revocation, account transfer, service directory and offline contacts. Phone codes were in test mode and push used a local receiver. |
| Layout | [46 screens reported](https://github.com/premiumtechnologiessolutions-max/app-parts/actions/runs/51380644268/job/158749202850) | Chromium checked Arabic and English at 320, 390 and 1280 CSS pixels, plus selected dark and no-car cases. Screenshots and DOM rules do not constitute a pixel-difference baseline or human accessibility review. |
| Deploy and recover | [Ubuntu x86-64](https://github.com/premiumtechnologiessolutions-max/app-parts/actions/runs/51380644268/job/158749203050) and [Ubuntu ARM64](https://github.com/premiumtechnologiessolutions-max/app-parts/actions/runs/51380644268/job/158749202904) | [Disposable server exercise](../deploy/test.sh) includes install, limited grants, restore, update, failed start and rollback. External backup and actual hosting recovery still need a rehearsal. |

### Reading the performance figures

The seeded [load test](../apps/api/test/load.mjs) ran on the CI machine with 64 concurrent loops over ten seconds. The measured rate was 145 synthetic visits/s. Each visit made four sequential GET requests. The test received 1,448 responses per endpoint and zero non-200 responses. It discards response bodies. It does not measure mobile rendering, check response content, or model a checkout.

| Request | Median | 99th percentile |
| --- | ---: | ---: |
| Configuration | 1 ms | 30 ms |
| Available stock | 44 ms | 185 ms |
| Parts list | 241 ms | 389 ms |
| Part details | 133 ms | 306 ms |

Keep the [large-catalogue measurements](ARCHITECTURE.md) separate. Fixture size, hardware and network differ. Re-run the same dataset and runner class at least three times before attributing a change to code. Investigate a repeatable p99 increase above 20% for any endpoint. Treat this as a proposed engineering threshold.

## How to repeat checks

1. Use only disposable, synthetic environments. Follow [checks.yml](../.github/workflows/checks.yml) for tool versions, installation, PostgreSQL and the limited app role. Set up a separate database for each journey group. Keep fixture credentials out of production.
2. Run `npm run lint` and `npm run test:all`. Run migrations twice on an empty database and the SQL fixtures with stop-on-error enabled. For migration changes also rehearse the upgrade on a previous-release fixture and read it with both app versions. Verify totals, record counts and revocation state.
3. Run `npm run test:race` and `npm run test:load` as configured in the database job. The race script creates a temporary database. The load script is local-only. Verify response semantics separately through API tests and journeys.
4. Use the seeded limited-role server for `npm run test:e2e`, `npm run test:admin`, `npm run test:book` and `npm run test:look`. Use `SCREENSHOT_DIR` for synthetic evidence. Record when notifications are omitted locally. In CI the screenshot artifacts expire after seven days.
5. Review [Security](../.github/workflows/security.yml) separately from the final Checks job. Run the server matrix on ephemeral runners only. An unapproved merge or production deployment is outside this procedure.

## Gates for the next milestones

These criteria describe expected outcomes. Each new feature should add tests to the closest existing suite and document any untested or blocked gate.

| Area | Acceptance criterion and evidence |
| --- | --- |
| Vehicle context | Use two vehicles and two independent accounts. Switch car, refresh, change language, go back and remove the selected car. No stale fit labels, costs, draft entries or reminders may transfer across cars or accounts. Search suggestions remain editable until confirmation. |
| Maintenance | Cases include mileage first, date first, exact threshold, missing readings, conflicting readings, a stale reading, leap days, month end and Beirut date boundaries. Compare to fixed expected dates independent of the implementation. Show the source and flag estimates. Completion should create one record and at most one intended successor reminder even after a retry. No unsupported safety claim. |
| Expenses and renewals | Preserve the entered currency, date and amount. Reconcile monthly, annual and per-car totals to known fixture sums independently in USD and LBP. Zero unlabelled conversions. Hide cost/km for incomplete readings. Changes to reminders never imply an official payment. |
| Search and help | Maintain a table of driver phrases across Arabic, English, French and Arabizi, covering positions, model names and ambiguous symptoms. A symptom alone must not claim a diagnosis or confirmed fit. Review critical help wording with a qualified practitioner. With a warm cache and no signal, reach direct calls and saved contacts. With no coverage, zero dispatch promises or new location submissions. |
| Orders and roles | Assert single effects on retried orders, correct stock after concurrent cancellation and sale, explicit buyer approval of changed totals, and correct overdue messaging at the threshold. Exercise owner, buyer link, two separate suppliers and admin against their allowed actions using synthetic fixtures. Require zero private fields outside their approved projections. See [privacy gates](security-and-privacy.md). |
| Notifications | Exercise local time before, at and after 09:00 and 20:00 Beirut for the existing [maintenance worker](../apps/api/src/due-reminders.mjs). Also cover more than 200 cars, multiple devices, retry, interruption between check and queue, renewal, stale jobs and opt-out. Require one intended notice per transition and subscriber without repeated delivery after success. Verify lock-screen copy, background delivery and consent on real devices before release. |
| Recovery | Compare restored data and role scope to the synthetic source, exercise a bad update and verify the old release is healthy. For a real pilot, operations must agree recovery time and allowable data loss, restore from a separate location and record measured results. |

## Human and device tests

- **Accessibility.** Target [WCAG 2.2 AA](https://www.w3.org/TR/WCAG22/). The [current visual suite](../apps/web/test/look.mjs) selects axe WCAG 2.0 and 2.1 A/AA tags. It checks selected target heights near 44 px and flags text below 12.5 px. Add applicable 2.2 checks and complement them with [human evaluation](https://www.w3.org/WAI/test-evaluate/). Require no blocked keyboard path, hidden focus, clipped errors, unreadable currency or unintended horizontal scroll. Test at 200% text size, 320 CSS px reflow, reduced motion, VoiceOver and TalkBack. Aim for 44 × 44 CSS px for primary actions as a product target.
- **Visual regression.** Capture before and after with the same synthetic records, time, theme, viewport and locale. Include Arabic RTL, English, empty and populated garages, incorrect input and a delayed network. Review differences in text wrapping, icon direction, fixed navigation and overlays on a viewport image as well as long-page screenshots. Add a distinct French run when the interface is translated. Vocabulary tests alone cannot establish French UI support.
- **Mobile performance.** For phone and desktop separately, aim at p75 LCP ≤ 2.5 s, INP ≤ 200 ms and CLS ≤ 0.1 under the [Core Web Vitals definitions](https://web.dev/articles/vitals). Collect only consented aggregate field data with no IDs or query strings. Before field data exists, report lab results separately. Use cold and warm runs on a budget Android and an older supported iPhone, recording browser, device, signal and data transferred. Add a repeatable throttled profile at 1.6 Mbps down, 750 kbps up and 150 ms latency. Cut the connection mid-save and reconnect. Require a visible failure or confirmation and no duplicate writes.
- **Usability pilot.** Recruit at least 12 consenting drivers including six aged 65+ and six with limited mechanical knowledge, with overlapping groups allowed. Include different Lebanese regions and language preferences. Give neutral tasks with synthetic data, including identifying a due service, adding a cost, finding an uncertain fit, reading a total and locating roadside help without placing a call. Log unassisted completion, mistakes, confidence and help requests by group. Proposed pilot gate is at least 10 of 12 succeeding on each routine task, at least 5 of 6 in each priority subgroup, and no participant believing a truck was dispatched. Correct failures and repeat. A small pilot cannot establish suitability for the whole population.
