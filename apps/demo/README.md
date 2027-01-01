# 961 Auto Parts on Vercel

This public demo runs the LB catalogue, sample orders and supplier transitions in a temporary PostgreSQL database inside one browser tab. The guided tour and driver share a synthetic customer. The shop controls three sample warehouses. The admin view controls only this tab. Reloading the outer page discards the session. Use synthetic information only.

## Demo links

- [Arabic tour](https://961-auto-parts.vercel.app/) and [English tour](https://961-auto-parts.vercel.app/?lang=en)
- [Insurance](https://961-auto-parts.vercel.app/insurance)
- [Driver](https://961-auto-parts.vercel.app/?view=driver), [supplier](https://961-auto-parts.vercel.app/?view=shop) and [admin](https://961-auto-parts.vercel.app/?view=admin)

Use the buttons across the top to switch roles without losing the order. Separate links open fresh sessions. The insurance reference expires automatically on the configured date. A quote draft is never submitted. The country pages outside Lebanon are informational previews.

## Build and test

Use Node 24 and a local checkout. Install a compatible Chromium browser for Playwright, or set CHROMIUM_PATH to its executable. Run from the repository root in a development environment without live database or messaging credentials.

```sh
npm ci --ignore-scripts
npm run demo:build
npm run test:demo
npm run demo:stage
npm run demo:pack
npm run test:offline
```

The build runs the migrations, vehicle import and fictional catalogue seed against an embedded, disposable database. It excludes the service worker, legacy vehicle illustrations and the local studio server. The full database requires WebAssembly and DecompressionStream. See docs/DEMO-STUDIO.md for the separate loopback-only presentation.

The tour opens with 12 photographed model references, three part categories and a choice of nine Lebanese delivery governorates. The insurer comparison lists only product categories documented for the selected type. Only eligible, unexpired price examples appear. Quote requests stay in the browser.

During the build, the shop reads all 36 car and part combinations from the same embedded database. The tour uses those public listing fields while the rest of the database loads. The full shop takes over as soon as it is ready. Before placing an order, the demo reads fit, stock, condition, price, supplier and version again. A changed offer requires a new selection. The database enforces stock and version constraints on the write. Returning to the tour during loading cancels the pending action.

The local browser test holds the database download, compares all 36 opening results to the loaded shop, then pauses an offer to confirm that a stale selection cannot place an order. Browser tests also check both languages, vehicle and quote changes, expiry, role switching, inventory, cancellation and delivery.

### Startup and isolation

A dedicated worker runs the same PostgreSQL migrations, vehicle import, demonstration seed and guided fitment statements recorded by the isolated build. Only the successful statements and synthetic parameters are packaged. Runtime and setup downloads have a combined 7.3 MB build ceiling. The worker checks each content-addressed 384 KiB piece against its expected length and SHA-256 digest and retries a failed piece twice. A manual retry preserves the selection. The visitor can go back without submitting an order. Failed writes after an established session are never replayed on a new database.

On browsers with Cache Storage, an optional clean database snapshot is created before any customer session, invitation or order can exist. It is scoped to the asset manifest and never updated by user actions. A new tab starts with fresh sessions. The cache is best effort. Downloaded code and the public fixtures are the only data needed for startup. The recovery test damages a downloaded chunk, checks cancellation and retry, submits one order and verifies that reloading clears it. The demo CI job tests both delivery formats and participates in the final check.

### Insurance

The tour and driver directory use the same quote key for one garage vehicle and one cover type. Compare only quotes entered by the user. Empty terms remain unknown. Entering zero for the deductible means no deductible. A validity date includes the entire local day in Lebanon. Expired records are explicitly labelled. No example price is prefilled. Vercel uses temporary in-tab storage, including for personal quotes. The standalone app uses local device storage.

## Publish an approved release

Use a clean directory outside Git. Link that directory to the existing 961-auto-parts Vercel project and verify the project and team before uploading. Keep any CLI credentials and project metadata outside the static files. Copy only dist/vercel/.vercel/output to the linked directory's .vercel/output. Never upload a local database, .env file or workstation folder.

From the linked directory record the current production deployment ID. Create a staged production build and review it while signed into Vercel. Check the tour, photos, both languages, pricing and order progression. Promote the exact deployment you tested.

```sh
vercel inspect 961-auto-parts.vercel.app
vercel deploy --prebuilt --prod --skip-domain --archive=tgz
vercel inspect <new-deployment-id>
vercel promote <new-deployment-id>
```

Verify the public alias without authentication. From the repository root set BASE_URL to https://961-auto-parts.vercel.app and run npm run test:demo. The test exercises only simulated activity, including stock reservations and order status changes. Confirm no external API requests were made. Verify noindex and the security policy on the HTML pages.

For rollback, run `vercel rollback <recorded-production-id>` from the linked directory. Confirm the previous deployment is serving the production domain with `vercel inspect 961-auto-parts.vercel.app` and repeat the checks applicable to that version.

## Present without a network

After running `npm run demo:stage`, run `npm run demo:pack`. The portable directory under `dist/961-Offline` contains the same app and engine, the static routing configuration and a dependency-free Node.js launcher. To speed up first use the portable build replaces the online setup statements with a clean prebuilt snapshot from that exact build. Always run build, stage and pack together. Keep the whole directory together. On Windows open `Start 961.cmd`. Elsewhere run `node offline.mjs` inside that directory. Use Node 22 or later. The launcher listens only on loopback and reads files from an in-memory list. It has no write or API routes. Closing the terminal stops the server. External attribution and insurer reference links require a connection.
