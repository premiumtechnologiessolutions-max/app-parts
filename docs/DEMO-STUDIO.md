# Live rehearsal for Lebanon

This is a local presentation using disposable records. No real provider, payment, customer, insurance quote or dispatch is involved. Use only synthetic data, including when opening the full app from this session.

## Run it

From the repository root use Node 22 or 24, npm ci, PostgreSQL 16 and the same local DATABASE_URL used for the isolated database tests. This development login needs permission to create a temporary database and role. Use a local development cluster only. Do not use production credentials, a proxy or a tunnel.

- Set DEMO_DATA to 1 and run npm run demo:studio. Wait for the ready line.
- Open http://127.0.0.2:35870/demo on the same computer. The alternative loopback address separates the browser cookie from a normal local installation on 127.0.0.1. STUDIO_PORT overrides the port. Use one interactive installation per browser profile.
- Toggle Arabic and English at any time. The full app and its order history open separately on this same installation.
- Use Ctrl+C once to stop. The script closes the web pool and drops only the generated rehearsal database and role. An abrupt process termination may leave a rehearsal database and role for the operator to identify. Never bulk-delete databases by prefix.

## Present the workflow

1. Choose one of three reference cars and a part. The catalogue photos link to the author and licence. Year and trim are illustrative.
2. Compare offers for one part number. The page chooses a line with the most offers and preselects a new item when available. Condition, price and available quantity come from the shop API. The installation adds fictional fit records for the three sample cars.
3. Place a test order for one item. The app uses an invented Beirut delivery address and a demonstration phone number. Inventory is reserved using the same checkout and request key as the full application.
4. Act as the supplier. Check the available and reserved counts, choose free delivery, USD 2.50 or USD 5 and confirm. These are preset exercise inputs. The driver can cancel before supplier confirmation.
5. With a delivery charge, return to the driver to approve the exact amount or decline it and cancel. Alternatively try cancellation by the supplier. Free delivery keeps the original total and skips the extra approval. Record shipment and receipt for an agreed order. The stock display reflects the actual database reservation. Open order history or start another round. Refreshing the tab reads the latest order.
6. In Insurance choose the type of cover and select a company logo. The list reflects documented products only. For an eligible current MEDGULF third-party illustration compare the property limits and extra annual premium. Other companies do not inherit these figures. Changing coverage removes providers that do not list that product.
7. Preview the request for this car, company and cover. The draft lists questions and, where available, the requested limit. It does not copy an illustrated premium or transmit anything. You can edit your choices and print the draft. If starting here without an order, save the example vehicle to the demonstration garage to enable the full directory link. Open the directory to inspect terms or store a personal record locally. There is no provider-side inbox, binding policy, verified review or live insurance integration here. The illustration disappears outside its review window.

8. In the full directory, the public type, company and limit survive a language switch and reload. Choose a different insurer to check that an inapplicable limit disappears. The copy button uses the current draft and selects the text for manual copy if clipboard access is unavailable. Personal quotes, contact information and vehicle identifiers never enter these links.
9. From a delivered order in the regular app, review the exact vehicle and record installation only after fitting the part. Confirm the installation date and adjust the amount for labour if necessary. The order will then show the private maintenance date and cost. Removing the book entry allows the owner to correct it.

## Boundaries and tests

The normal server entry point never imports the studio or its seller adapter. Studio files sit outside the public directory. Demo startup creates an empty database and a random application login with the standard restricted grants. Each fictitious shop redeems a one-time invitation in its own server-side session. On the local listener a seller action requires the expected host, origin, write header and a driver session. The ordinary customer API checks ownership and order version. The seller cookie stays on the server. The adapter requests only stock for that order or one approved transition through normal supplier routes. There is no browser-accessible general role switch. Rehearsal mode allows a driver to act out both sides of their own order and must never be exposed to customers.

Use npm run test:studio with Playwright Chromium installed. This test forks a fresh rehearsal on port 35879. It checks the two languages, four viewport and theme combinations, keyboard selection, axe rules and tap sizes, another session being denied, stale requests, stock before and after delivery, cancellations, refresh, and the ordinary insurance screen. The browser clock is fixed to 27 December 2026 in the test only, inside the reference window. Separate unit tests check expiry. The live demo uses the current browser date. The browser checks cannot establish hardware usability, real supply or commercial readiness.
