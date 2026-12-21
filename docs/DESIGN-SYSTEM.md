# App Parts design system
Implemented in `apps/web/public/app.css` and `js/drawings.js`. Not yet tested with real drivers.

## The idea
A driver knows where it hurts, not what the part is called. So the way in is the car itself: a cutaway you tap, not a category grid. Everything else stays quiet around it.

## Four devices
1. **Car map.** Four silhouettes (sedan, hatch, SUV, pickup) on one wheelbase, so parts never move. The nose points left: forward, in Arabic. Never mirrored.
2. **Number plate.** The logo and anything the driver owns sit on a plate. An empty, dashed plate means "add your car". Do not use plates for ordinary content.
3. **The road.** An order is a drive with four stops. The car only moves when the supplier confirms a step.
4. **Flat-cut part drawings.** Petrol body, grey secondary, amber on the surface that wears. No outlines, gradients, photos of invented products or generated images.

## Colour carries meaning
Petrol `#0D4A50` is the workshop. Zinc `#E3E9E8` is the page. Amber `#FFAE2B` means "act here" or "selected"; never put white text on it. Red `#C22A1C` is danger and roadside only. Green `#12663F` is verified fit only.

## Type
Lalezar for names, headings and prices: one weight, never bolded, never for sentences. Vazirmatn for everything read or typed. Both are OFL and self-hosted; licences sit beside the files. Latin digits in both languages.

## Voice
Lebanese dialect, as a mechanic you trust would say it. Buttons say what happens. Errors say how to fix it. Never claim fit, stock, arrival time or a diagnosis that the data does not support.

## Rules
- Lists are ruled rows. Boxes are for things you choose, fill in or keep.
- Every screen works from 320px, in both directions, by keyboard, with 44px targets.
- Motion only answers an action, and stops under reduced motion.
- A new part kind needs: an entry in `taxonomy.mjs`, a drawing, and both names. The tests enforce it.
