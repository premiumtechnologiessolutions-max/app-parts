# Later
Code that nothing runs yet, kept apart so that everything under `apps/` and `packages/domain` is what customers use.

| What | Waits for |
|---|---|
| `capture-*`, `payment-*`, `checkout-service`, `ledger`, `expiry-worker` | A payment provider |
| `roadside-*`, `dispatch`, `service-quote`, `change-order` | Tow trucks and technicians who take requests in the app |
| `inventory`, `orders` | Rules the database now enforces itself; kept as the reference their tests describe |

Its database tables and functions exist and are tested (`database/tests`), and the app's own database role has no right to use them. The papers that describe it are in `docs/later`. Moving something back means moving its file into `apps/api/src`, a route in `app-routes.mjs`, and its tables into `scripts/grant-app.mjs`. A test fails if anything that runs imports from here.
