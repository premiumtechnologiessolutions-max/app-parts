# App Parts design system
Implemented in `apps/web/public/app.css` and `js/visuals.js`. The first version (flat drawings, heavy display type) was rejected by the owner as unclear and unattractive. This one is not yet tested with real drivers.

## The idea
Clear first. White space, one typeface, and real-looking photographs of the driver's own car and the exact kind of part. The car photo is also the way in: tap the bonnet, lamp or wheel to reach that section.

## Colour
White page, mist `#F2F4F7` behind photographs, ink `#14181F` for text. Red `#E0261B` is the brand and the next action: one filled red button per screen area. Green is verified fit only. Amber text is unconfirmed fit. Never signal with colour alone.

## Type
Alexandria (OFL, self-hosted) for everything, 400 to 700. Titles 27px, body 15.5px, nothing under 12.5px. Latin digits in both languages.

## Photographs
- Every image is a transparent cutout on mist or white. No room backgrounds, no text inside images.
- A car photo is shown only for the generation it depicts. Other cars get an unbranded one of the same body shape, and the garage says photos are illustrative.
- `packages/assets/source/build_shop_parts.py` renders parts in Blender; `build_shop_images.py` crops, neutralises, adds the contact shadow and writes `photos.js` with the tap positions.
- Car photos and five part photos derive from the generated images in `packages/assets/images`. Replace them with licensed or own photography before launch; keep the file names.

## Voice
Lebanese dialect, as a mechanic you trust would say it. Buttons say what happens. Errors say how to fix it. Never claim fit, stock, arrival time or a diagnosis that the data does not support.

## Rules
- Works from 320px, both directions, by keyboard, 44px targets.
- Motion only answers an action and stops under reduced motion.
- A new part kind needs an entry in `taxonomy.mjs` and a photo named after it. The tests enforce it.
