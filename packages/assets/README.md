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
