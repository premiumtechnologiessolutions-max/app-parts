# 961 Auto Parts design system
Implemented in `apps/web/public/css`, `js/components.js` and `js/visuals.js`. The first version (flat drawings, heavy display type) was rejected by the owner as unclear and unattractive. This one is not yet tested with real drivers.

## The idea
Clear first. White space, one typeface, and real-looking photographs of the driver's own car and the exact kind of part. The car photo is also the way in: tap the bonnet, lamp or wheel to reach that section.

## The library
- `packages/design-tokens/tokens.json` is the only place a colour, size, space, radius, shadow or duration is defined. `npm run tokens` writes `css/tokens.css` from it; a test fails if they drift or if a stylesheet uses a raw value.
- `css/base.css` holds the page frame, `css/components.css` the reusable pieces, `css/screens.css` what belongs to one screen.
- `js/components.js` holds the markup of every reusable piece, `js/supplier-components.js` those of the supplier's side, `js/admin-components.js` those of the admin's, `js/book-components.js` those of the car's book, `js/service-components.js` and `js/light-components.js` those of the services and warning lights, and `js/form.js` the way every form checks what is typed. Screens compose these and do not invent their own.
- `/library` shows every piece in every state. It opens only when the app runs with demo data. Add a new piece there in the same change.
- `npm run test:look` opens the main screens at 320, 390 and 1280px in both languages and fails on: WCAG A/AA problems found by axe, text under 12.5px, targets under 44px, sideways scroll, stretched photographs, and car labels that touch or leave their frame on any car photograph.

## Colour
White page, mist `#F2F4F7` behind photographs, ink `#14181F` for text. Red `#E0261B` is the brand and the next action: one filled red button per screen area. Green is verified fit only. Amber text is unconfirmed fit. A confirmed phone number is ink too, and one that is not is amber. A supplier's own word on fit is ink with a speech bubble, no tick and no green. Never signal with colour alone.

### In the dark
The app follows the phone. `dark` in `tokens.json` gives every colour its night value, so no stylesheet has a dark rule of its own, except the arrow of a select, which is a picture. A few tokens exist for this alone: `on-fill` is what is written on red, `raise` is a surface above the page, `photo` stands behind photographs and `fit` is the green ring. The red stays the brand's; text in red is lighter at night. `test:look` judges the dark screens by the same rules.

## Type
Alexandria (OFL, self-hosted) for everything, 400 to 700. Seven sizes from 13 to 32px (48px on desktop); body is 16px. Latin digits in both languages.

## Photographs
- Every image is a transparent cutout on mist or white. No room backgrounds, no text inside images.
- A car photo is shown only for the generation it depicts. Other cars get an unbranded one of the same body shape, and the garage says photos are illustrative.
- `packages/assets/source/build_shop_parts.py` and `build_catalogue_parts.py` render parts in Blender with the light and materials of `studio.py`. A rendered part shows the kind, not the exact item; `build_shop_images.py` crops, neutralises, adds the contact shadow and writes `photos.js` with the tap positions.
- Car photos and five part photos derive from the generated images in `packages/assets/images`. Replace them with licensed or own photography before launch; keep the file names.

- `build_share_images.py` puts each photograph on a light stage with the mark, 800 by 420, for links sent in a chat. No words are inside: the chat writes them.

## From one screen to the next
A tapped photograph grows into the one on the next screen while the rest fades; the bar and the tabs stay where they are. It is the browser's own View Transition, so nothing waits for it: where the phone cannot, where motion is reduced or where the page took longer than its outline, the new screen simply arrives.

## The catalogue
- A section or kind is always a photograph with its name under it, three across on a phone. A list with a line of explanation is used once the driver has chosen a section.
- "from $" on a kind is the lowest real offer. A kind nobody sells says so and stays visible.
- What we say about a part sits in one card under the offers, with who wrote it and whether a mechanic has read it.

## Voice
Lebanese dialect, as a mechanic you trust would say it. Buttons say what happens. Errors say how to fix it. Never claim fit, stock, arrival time or a diagnosis that the data does not support.

## The car's book
It begins with one line to write in, because a form is what makes people give up. Each thing that comes next is a road: the car is where you are now, the flag is when it is due, and it turns amber when near and red when late. The words beside it say the same, so colour is never alone. Warning lights sit on a dark square, as on a dashboard, in their own red and amber (`lamp-red`, `lamp-amber`), used nowhere else.

## The supplier's side
A shop counter is busy, so every open order shows one filled button: the next step. Orders are grouped by whom they wait for, with the supplier's own first. Money is confirmed with its amount before an order closes. The count of unanswered orders sits on the shop tab and in the page title.

## The admin's side
It opens on what waits, as four large numbers, and a number of zero is said quietly. Each kind of work is a list with the most urgent first, and one card or page holds everything needed to decide. The two answers about fit are two buttons side by side, and the question that follows names the cars, because a customer will see the result in green.

## Rules
- Works from 320px, both directions, by keyboard, 44px targets.
- Motion only answers an action or fills a wait, and stops under reduced motion. A pressed button carries a moving bar until the answer comes. When an order moves on while its page is open, the line runs to the new step.
- A wait longer than 180ms shows the outline of the page that is coming, never the old page. Each route in `app.js` names its outline; `outlines` in `components.js` builds them on the grids of the real screens.
- An error page says what happened and what to do, and opens by itself when the connection returns. A refresh that fails leaves the page as it was and says so.
- An empty screen shows a picture, what is missing and the way on.
- A new part kind needs an entry in `taxonomy.mjs` and a photo named after it. The tests enforce it.

## Returning driver and expenses

Lead with the selected car and one next action. Keep the photo secondary to the driver's chosen name and the model year. Use the existing car illustration for orientation, not as evidence of a trim. Bring the actual last odometer reading above the search fold. Preserve the active order and existing interactive diagram. Show other reminders and the service editor below. A garage without an active car still opens on search and help. “Larger text” is a local preference for primary content, independent of browser zoom. Test the compact header and fixed navigation at 320px with text enlargement and verify real assistive devices separately.

Use the existing ink surface for original-currency totals. Always write USD or LBP with isolated left-to-right numbers. Use Arabic or English month names, never a fee estimate. Distinguish a booked payment, an owner-entered reminder and a shop quote by text. Explain where the expense came from and where it can be corrected. Every deletion needs confirmation. Each configuration must retain direct roadside access, focus order and reduced motion.

The symptom flow uses a small set of reviewed-by-engineering patterns with bilingual copy. It is pending external mechanic review. Use a direct call path in a possible emergency. Only a service request such as an oil change can offer related products within these help panels. Colour is never the sole signal. French automotive keywords are accepted in search. No full French interface is offered yet.
