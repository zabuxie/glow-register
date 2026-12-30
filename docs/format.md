# Export contract · glow-register/1

Use this for a pair of unrotated, straight-alpha sheets sampled with the same UV rectangle. Each layer carries an importable animation timeline. The art director sets the cue list, fixed source anchor and socket checks **before** export. Preserve that information separately from any packer output. Filling both sides of a comparison from the same suspect export defeats it.

Start with [the complete clean example](../fixtures/fixed/manifest.json). Place `manifest.json`, `paint.png` and `glow.png` together. Run `node src/cli.mjs path/to/directory` from the project root. It only reads these names. Use trusted local files.

## Convert an export

1. Normalize positions to top-left pixels, x right and y down. Convert units once at export. Reject rotation, mirroring and multipage input. Keep an untrimmed source canvas shared by all poses.
2. Write each distinct pose exactly once in each layer. Join by a stable ID assigned before sorting or packing. A repeated visit belongs in the timeline. Coalescing crops that look the same on one sheet can destroy the other layer.
3. Write a content rectangle excluding padding. Specify source trim and the local pivot after cropping. The pivot is in pixel-edge units, so a bottom-center anchor may use the full height. For integer anchor [8,12] and trim [2,3], write [6,9]. Fractional pivots require another format.
4. Keep each layer’s exported clip. Compare both against independently authored cues. Include every visit, duration and intended repeat. A 300 ms total cannot distinguish holds of 80/120/100 from 100/100/100.
5. Add probe ranges from a known brief or approved source artwork. At least one per pose is required. For a two-lamp signal, include both the lit and the dark socket. A sampled point addresses one pixel, without interpolation.

## Fields

Use JSON objects with exactly the listed keys, unique property names and integer numeric values. The loader uses ordinary `JSON.parse` semantics. It cannot flag repeated object keys in raw JSON. Do not supply duplicate keys.

| Key | Meaning |
|---|---|
| `format` | Literal `glow-register/1` |
| `canvas` | [width, height] of the untrimmed source, each 1–8192 |
| `anchor` | [x, y] intended source pivot, each −8192 to 8192 |
| `border` | Integer 0–16. Each crop owns this many outside pixels on every side. Zero disables extrusion checks. |
| `cues` | Timeline of [ID, ms] pairs, 1–2048 visits, 1–3,600,000 ms per visit. Zero-based step numbers. |
| `probes` | 1–4096 rows [ID, sourceX, sourceY, minAlpha, maxAlpha]. Source pixel inside canvas, inclusive byte range. |
| `paint`, `glow` | Each has `frames` and `clip`. The latter has the same shape as cues and references known IDs. |
| `frames[]` | Each object has `id`, `rect`, `trim` and `pivot`. Same set of 1–256 cue IDs per layer, any table order. |
| `id` | ASCII letter followed by up to 47 ASCII letters, numbers, underscores or hyphens |
| `rect` | [x, y, width, height]. Origins −8192 to 8192, dimensions 1–8192. Negative origins produce a WINDOW finding. Right and bottom limits are exclusive. |
| `trim` | [left, top] nonnegative source offset. Crop must fit the source canvas. |
| `pivot` | [x, y] relative to crop origin, each −16384 to 16384. Can be outside the crop. |

PNG files must be noninterlaced, 8 bits per RGBA channel, at most 2048 × 2048 and 20 MiB each. Maximum JSON size is 1 MiB. Use lossless exports. No animated PNGs, palette conversion, color-key transparency, alias slots or external references. Glow strength is in alpha. The material forbids glow alpha greater than paint alpha. If your shader allows a halo outside the body or uses the red channel for glow, this is the wrong contract.

## Read the report

`findings` contains localized observations. `skipped` records dependent tests that cannot use unsafe slots. `counts` tracks paired content pixels, sampled probes and probes outside the crop. `lookups` lists one fixed search per finding type. `--live` adds the exact source guides retrieved via the pinned server. Its temporary audit records are discarded on exit. The shipped receipts are for the documented fixed searches.

| Fixture | Diagnosis | Corrective action |
|---|---|---|
| [swapped](../fixtures/swapped) | Four probe mismatches despite valid slots, timing and silhouettes | Stamp by pose ID using one placement plan |
| [layout](../fixtures/layout) | A 10-pixel collision, one out-of-bounds crop, insufficient border room and mismatched slots | Re-export disjoint interiors and reserve both rings before sampling |
| [drift](../fixtures/drift) | Shuffled slots, source pivot [9,12] and a 20 ms first-hold error | Lock slots, subtract trim from anchor and restore the authored holds |
| [ink](../fixtures/ink) | Wrong corner at [41,11] and glow alpha 96 over paint 0 at [20,2] | Repair coverage and duplicate the nearest edge including diagonals |
| [fixed](../fixtures/fixed) | All 360 paired pixels and six probes checked, no findings | Use as a control |

Content collisions suppress affected reads. Out-of-bounds slots are excluded from pairwise layout comparisons. Gutter failures block only extrusion on the affected slots. Unequal sheet sizes, differing crop geometry or trims block affected cross-layer pixel checks. Timing reports the first difference per layer. Border and coverage errors report a count and first witness per crop. Review the changed export again after correcting layout.
