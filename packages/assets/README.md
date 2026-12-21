# App Parts original visual library

The first production-candidate collection is deliberately small and versioned:
an original generated vehicle studio image, original generated roadside scene,
five original navigation SVG icons, and editable source for a simplified brake assembly, with a genuine glTF 2.0
binary and lightweight rendered fallback. These assets are not photographs of
real providers, actual vehicles offered for sale, nor engineering/fitment data.

The manifest is the contract. A release must verify path, format, byte budget,
SHA-256, image dimensions, semantic component IDs, and usage/alt text. Asset IDs
and versioned paths are stable; never overwrite published versions when the
visual changes. Images are original generated content for this project; a
formal rights and technical review is still pending. The GitHub repository is
public, so these bytes are publicly accessible; no exclusivity is asserted.

## Rebuild the model and preview

From the repository root (Blender 4.3+ and ImageMagick):
```sh
blender -b --factory-startup -t 4 -P packages/assets/source/build_brake_assembly.py
magick packages/assets/images/brake-assembly-v1.png -strip -resize 800x600 -quality 82 packages/assets/images/brake-assembly-v1.webp
```

The PNG is intermediate and not committed. The GLB includes meters-scale
illustrative geometry, PBR materials and semantic node extras. It has no
external resources. It is not certified for manufacture, repair or selection.
The customer prototype shows the actual rendered model and provides its GLB
download. A production viewer, draco/meshopt LOD policy, technical translation review and
representative-device profiling remain future release work.

Run validation from root: `node --test packages/assets/test/*.test.mjs`.

## Lebanon visual collection

The second collection expands the local model-reference, generic body-style,
parts and brand candidates. See `source/lebanon-market.md` for selection
evidence and limitations. Run the local static server in the repository README
and open `prototypes/visual-library.html` to search/filter the bilingual
collection and download lightweight images and editable GLBs. Model references
are illustrative, not exact OEM photos or fitment data.

Build the two additional procedural models:
```sh
blender -b --factory-startup -t 4 -P packages/assets/source/build_component_collection.py
for stem in battery-assembly coilover-assembly; do
  magick "packages/assets/images/$stem-v1.png" -strip -quality 84 "packages/assets/images/$stem-v1.webp"
done
```

### Personalized garage and coverage

The customer prototype resolves the Lebanon visual manifest by normalized make,
model and exact reference year. Suggestions come from the same manifest; the
driver can still enter any missing vehicle. Unknown years, ambiguous references
or unavailable assets use a clearly labelled generic visual. Candidate images
are not exact trim/color/condition or fitment evidence. All local model images
remain pending accuracy and rights review.

Coverage is currently a count of model/year references, not a percentage of
the Lebanese registered fleet. To reach broad coverage, ingest a licensed
vehicle catalog with regional make/model/generation/body/market-year variants,
record verified Lebanon presence, acquire individual reference images, review
each one and maintain missing/reference/approved states per variant. Do not
infer year ranges from a single image or use a visual to resolve parts.

Run `node scripts/vehicle-visual-coverage.mjs` for current coverage counts, or
pass a JSON array of known make/model/year requests to produce a missing-image
worklist. This is deliberately not a claim of full-fleet coverage.
