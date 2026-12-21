# Customer app
`apps/web/public` is served by the API process from one origin. There is no build step and no client dependency: native ES modules, an auto-escaping template and one stylesheet, under a CSP without `unsafe-inline`.

## Decisions
| Decision | Why | Revisit when |
|---|---|---|
| Browser modules, no framework | Ten screens and a slow-network audience; nothing to build or patch | Several people work on the UI at once, or a native app starts |
| Device session instead of sign-up | First order without a password. An `HttpOnly` cookie holds a random token; the database holds its SHA-256 | Customers need their garage on a second device: add phone verification and attach it to the same account |
| Cash on delivery first | Works without a payment provider | A provider is signed; the capture and ledger code is already there |
| One supplier offer per order | Stock settlement supports single-line orders | Baskets are needed: extend `settle_cod_reservation` first |

`ENGINEERING.md` described Next.js, React Native and NestJS as a proposal. This document describes what runs.

## Order lifecycle
`place_cod_order` reserves stock, stores the address and opens the order in one transaction. Replaying a `requestId` returns the same order.

placed → confirmed → shipped → delivered. The customer can cancel until the supplier confirms. The supplier can decline until delivery. Declining or cancelling releases stock; delivery consumes it. Every step checks the order version and writes `cod_order_events` and `outbox`.

A buyer or a phone number can hold at most five unconfirmed orders.

## Suppliers
`npm run invite -- "Supplier name" https://your-site` prints a single-use link valid for seven days. The token travels in the URL fragment, so it stays out of server logs. Access lasts as long as that browser keeps its session; send a new link for a new device.

## Before real customers
- Real catalogue, reviewed fitment evidence and real suppliers. All seeded data is invented.
- HTTPS, `NODE_ENV=production`, `TRUST_PROXY=1` behind exactly one proxy, and database backups.
- A database role limited to what the app needs. The app currently connects as the schema owner.
- Something that reads `outbox` and tells suppliers about new orders. Today they must have the page open.
- Phone numbers are checked for shape, not ownership.
- Orders a supplier never answers hold stock until someone declines or cancels.
- A privacy notice and a retention period for addresses and roadside locations.
- Roadside requests are recorded, but no provider is connected. The screen says so; keep that text until it stops being true.
