# Local portrait renderer

This is a local, deterministic reconstruction of the droid variant materials. It uses our extracted game portrait, mask, normal and crystal textures. It does **not** download portraits, call an image service or embed reference pixels in the generated images.

It is not the original Unreal shader: cooked material exports retain texture/parameter information but strip the authoring graphs. The material response was calibrated against the user-supplied portrait pack. It is closer to that reference, not a claim of pixel-perfect in-game reproduction. Gold, Diamond, Rainbow, Beskar, Galactic and Stellar use a shared normal-response calibration plus the extracted game material textures. This replaces the older Gonk Army colour-ramp renderer.

## Rebuild

Run from the repository root:

```powershell
npm.cmd ci --prefix tools
node tools/portrait-renderer/generate.cjs --manifest research/uefn/october31/portrait-renderer/manifest.json --out assets/droids/variants-v2
```

The manifest is an array of `{name, files}` rows. The first three files are the local base portrait, mask and object-space normal PNGs. Paths are relative to the workspace (an initial `/` is allowed). Add a new droid's three extracted textures to the manifest to render it with the same materials.

Use the current portrait masks from `research/uefn/october31/portrait-masks`. Their blue channel marks Scourge's white emissive eyes. The older October 10 masks lack this information for some droids; guessing from bright base pixels creates false white reflections and misses eyes. The renderer reads the blue channel directly.

To rebuild only Scourge while preserving the approved Kyber portraits:

```powershell
node tools/portrait-renderer/generate.cjs --variants SCOURGE --out assets/droids/variants-v2
```

Optional arguments: `--name "R3"`, `--variants SCOURGE,KYBER_GREEN`, `--crystal <local PNG>`, `--report <JSON>`. Default output is a private research preview directory. Set `CHROME_PATH` if Edge/Chrome is not installed at a usual Windows path.

Generation uses only local HTTP requests. External requests are blocked. The report records manifest/shader hashes and hashes of the output PNGs. The image output is 512x512 RGBA with the extracted silhouette's transparency.

## Reference comparison

With the normal local server running, open `/tools/portrait-renderer/review.html`. It compares the supplied reference, the previous renderer and the live local reconstruction. References and comparison snapshots remain in ignored `research/uefn/october31/portrait-review`; they are not production assets.

The two calibration JSON files contain one global normal/material response each. They are not keyed by droid name. Scourge uses a cubic normal-response boundary and a directional silhouette rim. Kyber combines a normal-response polynomial with the game's crystal texture and a calibrated display palette. Its inactive grey state has no corresponding reference in the supplied pack and remains a reconstruction.

The optional `calibrate-scourge.py` and `calibrate-kyber.py` tools require NumPy/Pillow and local references. They output coefficients, not images. Normal builds need neither Python nor the downloaded reference pack. Pass `--references`, `--manifest` (rows also need `referenceId`, such as `d018`) and, for Kyber, `--crystal`.

Scourge was fitted on five droids, with R3 excluded from training. Kyber excludes every fifth reference ID from training. Holdout checks help catch a material which looks correct on only one droid. They do not establish exact in-game accuracy.

## Checks

```powershell
node --test tests/variant-portraits.test.cjs
node tests/variant-portraits-ui.cjs
```

Review the rendered comparison on both dark and light backgrounds as well. File validity alone is not an appearance test.

## Gonk Army materials

The seven new Gonk Army droids use this same renderer for Gold through Stellar. Generate with `--variants GOLD,DIAMOND,RAINBOW,BESKAR,GALACTIC,STELLAR` and a manifest containing ECG, EG-58, EGL, KT, MPH, JO9-4MN and PLNK. Output goes to `assets/droids/gonk-army-v2`. Ordinary variants retain the green-channel material mask and the original unpainted details. Kyber and Scourge continue to cover the whole droid.

`classic-calibration.json` contains shared RGB response coefficients from five established droids, excluding the new Gonk Army models. The downloaded reference pack is needed only to rerun `calibrate-classic.py`, never to generate portraits. Rainbow uses the local spectrum texture; other materials combine the shared normal response with local surface textures. Animation remains a fixed snapshot and these are reconstructions, not exact Unreal shader outputs. The generator hashes all textures actually used.

## Full catalogue rebuild

`--variants DEFAULT,GOLD,DIAMOND,RAINBOW,BESKAR,GALACTIC,STELLAR,KYBER,KYBER_GREEN,KYBER_BLUE,KYBER_PURPLE,SCOURGE` rebuilds every supported material, including the original base portrait with edge despill. A manifest row can specify `variants` to restrict its outputs. Iconic rows must specify `["DEFAULT"]`; their legacy catalogue stat rows are not alternative portrait forms. Default-only rows may repeat the base file in all three texture entries since the default shader does not read a mask or normal.

The complete local input manifest is `research/uefn/october31/portrait-renderer/all-droids.json`. Generate to `assets/droids/rendered-v3` and retain the generation report privately. The catalogue now points to 1,091 images: twelve forms for each of 90 regular droids and one default for each of 11 Iconics. Source textures and comparison packs remain private. No images are downloaded during a rebuild.

## Cosmetic snow sprites

`SNOW` (material 12) is a custom matte white material, not an in-game variant. It uses exported portrait normals for broad lighting, desaturated base luminance for subtle creases, and masks for darker eyes. Existing game materials are unchanged.

```powershell
node tools/portrait-renderer/generate.cjs --manifest research/uefn/october31/snow-renderer/manifest.json --variants SNOW --out research/uefn/october31/snow-renderer/generated --report research/uefn/october31/snow-renderer/report.json
node tools/portrait-renderer/pack-snow.cjs
```

The packer crops transparent margins and creates small WebP sprites in `assets/snow-droids`. The seasonal animation uses these sprites, not WebGL. All eight snow droids, including R7 and BB, use the same rendered material.

## Fusion portraits (December 2026)

Set `material: "fusion"` on manifest rows for named fusion droids. Their Kyber
surfaces use a bounded normal/crystal response: the older high-order calibration
extrapolated to almost black on large faces in this family. Scourge uses broad
normal shading and the same eye mask. Gold through Stellar also use bounded directional lighting for this family,
with the original green-channel paint mask and material textures. Other droid
families keep their existing material response. This is a visual reconstruction,
not an exact reproduction of the animated game shader.

Current inputs: `research/uefn/december04/fusion-portrait-manifest.json`.
Use `--variants KYBER,KYBER_GREEN,KYBER_BLUE,KYBER_PURPLE,KYBER_YELLOW,SCOURGE`
and `--out assets/droids/fusion-2026-12` to reproduce the 168 Kyber/Scourge portraits. Run the same command with
`--variants GOLD,DIAMOND,RAINBOW,BESKAR,GALACTIC,STELLAR` for the other 168
portraits. Default portraits retain their original colours.
