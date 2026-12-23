# Customer app
`apps/web/public` is served by the API process from one origin. There is no build step and no client dependency: native ES modules, an auto-escaping template and four small stylesheets, under a CSP without `unsafe-inline`.

## Decisions
| Decision | Why | Revisit when |
|---|---|---|
| Browser modules, no framework | A few dozen small screens and a slow-network audience; nothing to build or patch | Several people work on the UI at once, or a native app starts |
| Scripts and styles live under `/r/<release>/` and a phone keeps them for good (`apps/api/src/static-site.mjs`) | A phone that has the app asks for one small page and one answer, not for forty files. Releases are still live on the next load, because the page itself is always asked for | Someone wants a bundler: this then has to go |
| The service worker waits 2.5 seconds for the page, then opens the one it kept | A weak signal is common here, and a blank screen is worse than yesterday's release | Two releases must never run side by side |
| Device session instead of sign-up | First order without a password. An `HttpOnly` cookie holds a random token; the database holds its SHA-256 | Drivers lose their only phone and want the garage back: let a proved number open it, once WhatsApp codes are on |
| A session lasts 400 days, the longest a browser keeps a cookie, and each visit starts it again | A reminder may be due in a year. A book that runs out before it is worse than none | Accounts get a real sign-in |
| Unfinished forms are kept in the tab (`js/memory.js`) | Back, a reload or a change of language must never cost the driver what they typed | Drafts need to follow a customer across devices |
| The delivery form's rules live in `packages/domain` and are copied to `js/domain` by `npm run share` | Instant answers on a slow network, with the server applying the very same rules | A build step exists and can bundle shared code |
| Web Push for new orders, through `web-push` | Free, works with the app closed on Android and computers, no store listing. The library does the encryption and signing | Suppliers miss orders on iPhones that never add the app to the home screen: add WhatsApp or SMS |
| The open page also asks the server every 15 seconds | Notifications can be refused, blocked or late. A shop with the page open must still hear of the order | Hundreds of shops are open at once: use a stream |
| The customer agrees to the total before the part is sent | The delivery fee is known only after the supplier reads the address. Nobody should meet a new price at the door | Fees become fixed by area and are known at checkout |
| The phone number is proved after the order, and never holds it up | A code that does not arrive must not cost a sale. The supplier sees whether the number is confirmed and decides | Too many orders come from numbers nobody answers |
| Cash on delivery first | Works without a payment provider | A provider is signed; the capture and ledger code waits in `packages/later` |
| One supplier offer per order | Stock settlement supports single-line orders | Baskets are needed: extend `settle_cod_reservation` first |

How the server, the database and the releases are built is in `ARCHITECTURE.md`.

## The car's book
`/garage/:id` is the driver's own book about one car, and `/` shows what comes next in it. The rules are in `packages/domain/src/car-book.mjs`, shared by the browser and the server; the changes are functions in `0053_car_book.sql`.

- **One line.** "غيرت زيت مبارح 84000 ب 45$", "ghayaret zeit 84000" and "changed oil today $45" are read as they are typed, in any order (`readLine`). What was understood shows at once and fills the form, so a wrong guess is corrected before it is saved. Pounds are left out: we do not know the rate of that day. The lines it is tested with are ours; add the ones real drivers type.
- **Reminders are the driver's choice.** The form offers usual intervals and asks; nothing is chosen for them, and it says that the right number is in the handbook. The answer is remembered for next time. A reminder waits for a day, for kilometres, or for whichever comes first.
- **Kilometres become a day** through the car's own pace, from two readings at least two weeks apart. Without a pace no day is given. An estimate always says "about".
- An odometer that goes backwards is refused and the reading in its way is named.
- Papers (registration, inspection, insurance) have the day the driver copied from them. We know no official dates and state none.
- **Being told.** With notifications on, one notice for each car when something is near (14 days, or 500 km) and one when it is due, between 9 and 20 in Beirut (`due-reminders.mjs`). It names the car's model and the work, never a nickname. Every phone can also put the days in its calendar: `reminders.ics`.
- **Selling.** The owner can make a link, `/car/<token>`, that shows a buyer the work, the days and the kilometres. No name, nickname, cost, note or paper is in it. It says that the owner wrote it and nobody checked it, and marks what was written down more than a month later. It stops when they stop it or remove the car.
- **Another phone** opens the same garage with a code from the first, good once, for 15 minutes. Devices of a shop or an admin give no such code. A phone that is lost before that takes the garage with it.

## Links and the home screen
A part, a kind or a car's history is mostly shared in WhatsApp, so each address says what it leads to before the app runs: a name, the lowest price and a photograph (`page-heads.mjs`, `img/share`). Search engines read the same, with the price as product data, and find every part on sale in `/sitemap.xml`. A car's history, an order, a garage and the shop's and admin's sides ask not to be found. With demo data, `robots.txt` turns every search engine away: invented prices must not appear in Google.

The app offers to go on the home screen once the driver has a car, on the home page only, and a "not now" is final. An iPhone keeps that copy apart from Safari, so the steps say how to bring the garage along with a code. A long press on the icon opens the car's book, the roadside page, the warning lights or the services. Where the phone supports it, the icon counts late reminders.

## Services
`/services` is a directory of mechanics, tow trucks and others, by kind and governorate. **Nobody is in it until an admin has called them**: customers suggest, `/admin/places` saves, and saving records the day the number was checked. There are no ratings: we cannot check an opinion about a person. A customer can report a wrong number or a place that closed, which puts it back on the admin's list.

A driver also keeps their own people there. Those are also stored on the phone, and `/roadside` and `/lights` open without a signal, because that is where they are needed.

`/lights` says what the ten usual warning lights mean and what to do, from the two sources named in `packages/domain/src/warning-lights.mjs`. No mechanic has read it yet, and the screen says so.

## Catalogue
What a customer reads comes from three files. All seeded offers, prices and suppliers stay invented.

| File | Holds | Source |
|---|---|---|
| `packages/catalog/cars.json` | 54 makes and 419 models, in both languages | Each model has a Wikidata item, and most a Wikipedia article for their years. Those seen for sale in Lebanon also name where |
| `packages/domain/src/taxonomy.mjs` | 68 kinds of part in 13 sections, the words people use for them and nine symptoms | Written by us |
| `packages/domain/src/guide.mjs` | What each kind does, when to have it checked, what must match | Written by us. No mechanic has reviewed it, and the screen says so |

- `npm run cars` puts the cars in the database. It is safe to repeat and right for production, and the Docker image does it each time it starts. A car's id is made from its make, model and year, so a garage never loses its car. A model that leaves the file is hidden, not deleted.
- 349 models carry their first and last year of production from the Wikipedia article named on each. A driver may pick one year past the last, because a car can be registered late. The other 70 were already made in 1990, or have no clear source; they offer every year from 1990 to next year. When a source covers only part of a name's life, leave the years open: a missing year locks a driver out.
- The driver may state the engine size. It is their word: it is shown to the supplier and never used to claim a fit.
- A section leads to its kinds, a kind to its parts. A search that means one kind goes straight to it.
- Parts are offered while someone types, from the third letter or earlier, and one tap goes to them (`suggest` in `taxonomy.mjs`, `js/suggest.js`).
- A word nobody listed is read as the one it sounds like: `fren`, `frein`, `فران` and `فرام` all mean brakes, and `2shat` is `قشاط`. A guess counts for less than a word typed as we know it. Part numbers, makers and car names are left alone. The words it is tested with are ours: add the ones real drivers type and do not find.
- A used part may be sold without a number. The customer is told so before ordering.

## Order lifecycle
`place_cod_order` reserves stock, stores the address and opens the order in one transaction. Replaying a `requestId` returns the same order.

When more people want an offer than there are pieces, each piece sells once and the others are told that the offer changed. `npm run test:race` holds this to twenty buyers on four pieces, and to a supplier changing the offer meanwhile.

The browser keeps that `requestId` for the same offer and quantity until it gets an answer, so pressing again after a lost connection cannot order twice.

Every wrong field comes back in one 422 answer under `error.fields`.

placed → confirmed (the supplier sets the delivery fee) → agreed (the customer accepts the total) → shipped → delivered and paid. Until it ships an admin can close it.

- Free delivery leaves nothing to accept, so the order is agreed as soon as it is confirmed.
- The supplier can change the fee until the customer agrees. Agreeing names the version that was on screen, so nobody agrees to a total they did not see.
- The customer can cancel until they agree. The supplier can decline until delivery. Both release the stock; delivery consumes it.
- The supplier's phone reaches the customer only after confirmation, and a shop without a phone cannot confirm.
- Every step checks the order version and writes `cod_order_events` and `outbox`.

A buyer or a phone number can hold at most five unconfirmed orders.

## Proving a phone number
Once an order is sent, its page offers to confirm the number: one code, once for each number on each device. The order is already with the supplier, who sees "number confirmed" or "number not confirmed" on it. A landline cannot receive a code and says so. Until the part is sent the customer can correct a mistyped number; the new one starts unconfirmed.

- A code has six digits, lasts ten minutes and allows five tries. The newest one is the only one that works. Limits: one a minute and five a day for a number, eight a day for a device. It can only go to the number on one of the device's own open orders, so the site cannot be used to message strangers at will.
- The database holds a digest of the code, for two days. Six digits can be guessed from a digest, so what protects a code is its short life. Neither the code nor the number is ever logged.
- `PHONE_CODES=whatsapp` sends the code by WhatsApp, straight through Meta (`apps/api/src/whatsapp.mjs`). There is no SMS: a customer without WhatsApp on that number stays "not confirmed" and the order goes on.
- `PHONE_CODES=test`, which `npm run dev` sets, shows the code on the screen instead of sending it. It proves nothing, so the server refuses to start with it in production or without demo data.
- Without `PHONE_CODES` nobody is asked for a code and suppliers are told nothing about it.
- Meta accepts a message before it knows whether it can be delivered. A number without WhatsApp fails later, and so does every message once the account cannot pay. The app does not hear about either (that needs Meta's webhook), so no screen says that a code arrived. Watch the delivery figures in WhatsApp Manager.
- A code Meta refuses at once is logged as `PHONE_CODE_NOT_SENT` with Meta's error number in `reason`.

### Turning WhatsApp on
0. To try it first, create an app with the WhatsApp use case at developers.facebook.com. Meta gives it a test number and a key that lasts less than a day. Steps 3 to 5 work the same with those, if Meta allows this message on a test account.
1. In WhatsApp Manager, add the number that will send the codes, verify it, and add a way to pay. A number that is already on WhatsApp has to be deleted there first, which loses its chats, so use a new one. Then register it once: `POST /<number id>/register` with `messaging_product: whatsapp` and a six-digit `pin` of your choice, which must be kept. Verifying it in WhatsApp Manager does not register it.
2. In Business Settings, create a system user with access to the app and the WhatsApp account, and a token for it with `whatsapp_business_messaging` and `whatsapp_business_management`. The token is a secret: it lives in the server's environment and nowhere else.
3. With `WHATSAPP_TOKEN` and `WHATSAPP_ACCOUNT_ID` set, run `npm run whatsapp:template`. It creates the message in Arabic and English; Meta writes the words. Wait until both are approved.
4. Start the server with `PHONE_CODES=whatsapp`, `WHATSAPP_TOKEN` and `WHATSAPP_PHONE_ID` (Meta's id for the number, not the number). `WHATSAPP_TEMPLATE` is needed only for a template with another name.
5. Prove a real number before opening to customers. A new business may write to 250 people a day until Meta raises the limit.

## Limits
Signed-in requests are counted per account, because Lebanese mobile networks put many customers behind one address. New devices (30 a minute), orders whose form is right (20), phone codes (20), invites and roadside requests (10) are counted per address. A wrong form never uses up an order. The counts live in one process; use a shared limiter before running several.

## Prices
A part card shows the lowest price for each condition, new first, and the part page opens on the same numbers. Totals always say that delivery is extra until a supplier has set the fee.

## Suppliers
`npm run invite -- "Supplier name" https://your-site` prints a single-use link valid for seven days. The token travels in the URL fragment, so it stays out of server logs. Access lasts as long as that browser keeps its session. A supplier adds another phone or computer from `/supplier/shop` with an eight-character code that works once, within 15 minutes.

| Address | What it is for |
|---|---|
| `/supplier` | Orders by what they wait for, one next step on each |
| `/supplier/parts` | Parts on sale: add, change price, stock and cars, pause, remove |
| `/supplier/shop` | Notifications, sound, shop phone, another device |

- Adding a part starts with a search, so two shops selling one filter meet on one page. A part the catalogue lacks can be added; it stays "not confirmed" for every car the supplier did not name.
- What a supplier says about fit is stored in `supplier_fitment`, apart from reviewed `fitment_evidence`. It shows as "fits, says the supplier" on that supplier's offer only. Reviewed evidence always wins: a car it rules out never sees the claim.
- An edit carries the version and stock it was based on. If an order came in meanwhile, the save is refused and the page shows the new numbers. Stock cannot go below what orders hold.

## Admins
`npm run invite:admin -- "Your name" https://your-site` prints a single-use link, valid for one hour. The device it is opened on is an admin for 30 days. There is no other way in and no screen that makes one, so whoever can run that command decides who runs the site.

| Address | What it is for |
|---|---|
| `/admin` | What waits, counted, and the last seven days |
| `/admin/orders` | Orders that stand still, with the shop's number to call. An order can be closed until it ships |
| `/admin/parts` | Parts whose fit only a supplier vouches for, and parts suppliers typed in. A part somebody has ordered comes first |
| `/admin/suppliers` | Add a shop, make its link, take a lost phone out, suspend it |
| `/admin/places` | Services customers suggested or reported, and the whole directory. Call first, then save |
| `/admin/searches` | Words people looked for and did not find |
| `/admin/errors` | What broke on somebody's phone, counted by kind of screen. Nothing about the person |
| `/admin/log` | Who did what, and which devices are admins |

- Confirming that a part fits, or does not, needs a source. That is what turns the driver's screen green. The newest decision stands and older ones are kept but no longer count. Taking a decision back returns the part to "not confirmed".
- A hidden part stops at every supplier, and none of them can put it back until it is shown again. Orders already placed for it carry on.
- An order stands still after 4 hours without an answer from the supplier, 24 without one from the customer, 48 agreed but not sent, 96 on the road, or as soon as its shop is suspended. The limits are `patience` in `packages/domain/src/admin.mjs`.
- Closing an order returns the stock and tells both sides.
- Customers are promised that only their supplier sees their name, number, address and car. The admin's side keeps that promise: it returns none of the four, and tests check it.
- Every change is made and recorded in one transaction. `admin_actions` refuses updates and deletes.
- A search that finds nothing is counted by its words alone, for 90 days. Phone numbers and email addresses are never kept.
- To everyone else each `/v1/admin` address answers 404.

## Notifications
1. `npm run push:keys` prints `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY` and `VAPID_SUBJECT`. Set them on the server, with the site's own address as the subject. Without them the feature is off and the screen says so.
2. The site must be on HTTPS. On an iPhone the app must first be added to the home screen; the shop page explains how. That app may not share Safari's session, so it may need a device code.

`outbox` rows become `push_deliveries`, one for each device, exactly once. The worker in the API process sends them every 3 seconds and retries after 30 seconds, 2, 8 and 32 minutes, then hourly for a day. A notice about something already dealt with is dropped, and so is a device the push service no longer knows. Several processes can run at once.

A lock screen is public, so a notice carries the part, quantity and total and never the customer's name, phone or address. The server posts only to the push services browsers use. Keep the keys: new ones cut off every device until it opens the app again.

## Searching with a car or side
A single model name and year can suggest a car. The driver explicitly saves or selects it before the fit labels change. Make and model come from the listed catalogue. If the requested year is missing the driver must choose an available year. The search resumes after saving. Side filters apply to mirrors and front/rear lamps. They match words in supplier descriptions, before pagination. A mention of a side is not proof of compatibility. All sides removes this restriction.

Use `LOOK_WORKERS=2 npm run test:look` on a small machine. It checks the same screens with less concurrency.

## Before real customers
- Reviewed fitment evidence and real suppliers. The cars are real; every seeded part, price and supplier is invented.
- A mechanic who reads `guide.mjs` and `warning-lights.mjs` and puts their name in `reviewedBy`.
- Real services. The directory starts empty on a live site; the five in the demo are invented.
- A server set up as `HOSTING.md` says. It brings HTTPS, a database role that owns nothing, nightly backups and notification keys. Copy the backups to another place.
- A trial of notifications on real Android and iPhone devices. So far delivery is proven only against a test push service and Chromium.
- Someone who goes through `/admin` every day: suppliers' parts, fit claims and suggested services wait there, and so do orders nobody answers.
- A new part needs a part number and one of the kinds in `taxonomy.mjs`.
- The owner's WhatsApp Business account, to send phone codes. The code is written and tested against a stand-in for Meta, never against Meta itself. Until it is on, numbers are checked for shape, not ownership.
- Orders a supplier never answers hold stock until someone declines, cancels or closes them. They are listed under `/admin/orders`, and after four hours the buyer sees an overdue notice and can cancel. The admin overview counts unanswered late orders placed in the last seven days and reports median and p90 time to confirmation for orders confirmed in that cohort. The late queue covers older orders too. Staff must still monitor it, contact the shop and close unresolved orders. No automatic expiry or outbound escalation.
- A privacy notice and a retention period for addresses, roadside locations, car books and the numbers drivers keep.
- Dispatch is unavailable. The app opens direct calls before configuration or directory responses. Saved contacts and previous requests load independently. New roadside submissions return 503 without storing location. Keep dispatch off until a provider, coverage, escalation and consent flow have been verified.
