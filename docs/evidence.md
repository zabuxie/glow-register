# What the evidence establishes

The [V5 image](../pack/glow.v5) contains nine short field notes and no atlas files. The [session](../evidence/session.json) records two Box exports, CLI image verification, MCP initialization and pin checks, the first hit of each search and five negative controls. Temporary build paths are omitted. Each bundle and its corresponding CLI verify and cite JSON are separate files.

## Follow one finding

1. Run `node src/cli.mjs fixtures/swapped --live`. It exits 1. The first finding concerns the port pose. Subtract trim [2,3] from source [5,7], then add crop origin [1,1]. The resulting atlas pixel [4,5] has alpha 0 instead of 240–255.
2. The CLI maps the finding to `wrong lamp sockets`. It uses the official `knolo mount add` command and starts `@knolo/mcp` with that config over stdio. It checks `knolo_verify`, requests one `knolo_search` result from image `glow` and calls `knolo_get` at that state root. It requires an all-term match, the intended source path and a full text match to the original note after removing the Knolo source header and trimming outer whitespace.
3. Run `npm run verify` for all saved bundles. Each `knolo receipt verify` result must show `record-and-replay`, `allow` and a redacted caller. Each `knolo receipt cite` result must refer to the actual bundle bytes and pack pin. The CLI JSON files below preserve those values. The caller and original record digest are removed by `receipt export --redact`. Fixed query text, terms and the policy principal stay visible.
4. Run `npm run witness`. It verifies the probe bundle, ignores the atlas manifest and checker, and reads the six known sample locations with the same PNG decoder. The [result](../evidence/witness.json) rejects the intentionally false statement that every sample matches. The browser viewer uses a separate decoder. Neither path establishes intent beyond the authored targets.

## Receipt index

| Source | Query | Bundle and outputs |
|---|---|---|
| [WINDOW](../rules/window.md) | atlas bounds clipped rectangles | [Bundle](../evidence/window.receipt.json) · [Verify](../evidence/window.verify.json) · [Cite](../evidence/window.cite.json) |
| [COLLISION](../rules/collision.md) | overlap sprite interiors | [Bundle](../evidence/collision.receipt.json) · [Verify](../evidence/collision.verify.json) · [Cite](../evidence/collision.cite.json) |
| [GUTTER](../rules/gutter.md) | padding budget independent borders | [Bundle](../evidence/gutter.receipt.json) · [Verify](../evidence/gutter.verify.json) · [Cite](../evidence/gutter.cite.json) |
| [EXTRUDE](../rules/extrude.md) | edge extrusion corner bytes | [Bundle](../evidence/extrude.receipt.json) · [Verify](../evidence/extrude.verify.json) · [Cite](../evidence/extrude.cite.json) |
| [REGISTRATION](../rules/registration.md) | shared slots shuffled masks | [Bundle](../evidence/registration.receipt.json) · [Verify](../evidence/registration.verify.json) · [Cite](../evidence/registration.cite.json) |
| [ORIGIN](../rules/origin.md) | pivot drift trimming | [Bundle](../evidence/origin.receipt.json) · [Verify](../evidence/origin.verify.json) · [Cite](../evidence/origin.cite.json) |
| [CLOCK](../rules/clock.md) | animation duration compensating holds | [Bundle](../evidence/clock.receipt.json) · [Verify](../evidence/clock.verify.json) · [Cite](../evidence/clock.cite.json) |
| [COVERAGE](../rules/coverage.md) | glow alpha outside silhouette | [Bundle](../evidence/coverage.receipt.json) · [Verify](../evidence/coverage.verify.json) · [Cite](../evidence/coverage.cite.json) |
| [PROBE](../rules/probe.md) | wrong lamp sockets | [Bundle](../evidence/probe.receipt.json) · [Verify](../evidence/probe.verify.json) · [Cite](../evidence/probe.cite.json) |

## Repeat or rebuild

| Command | Effect |
|---|---|
| `npm test` | Runs [the automated tests](../test/) including a live lookup, image generation, the independent measurement, malformed inputs, a 10,000-pair geometry cross-check and a fresh export. [Recorded output](../evidence/tests.txt). |
| `npm run demo` | Runs the checker on all fixtures and links findings to previously saved query IDs. [Machine-readable measurements](../evidence/measurements.json). |
| `npm run build` | Builds and exports twice in separate temporary homes and checks exact byte equality with the distributed image. |
| `npm run export-pack -- my-new-pack` | Writes an image, policy and pin to a **new** directory. Reuses the nine allowlisted filenames. Existing directories are refused. |
| `npm run smoke` | Replays all shipped bundles, rebuilds twice, runs nine live search/get pairs and exports, verifies and cites fresh redacted receipts. Tests edited copies. Temporary audit files and fresh receipts are discarded. |
| `npm run fixtures` and `npm run review` | Regenerate synthetic fixtures and the embedded browser view respectively. They overwrite generated project files. |
| `npm run capture` | Maintainer command. Replaces the saved bundles, CLI outputs, session and measurements after successful live checks. New receipt IDs, timestamps, timings and bundle digests can differ. Keep the pin, docs, logs and any published citations synchronized when making a new release. |

[The harness](../tools/knolo.mjs) constructs a restricted files-only Box config from the exact rule allowlist, with empty skills, memory and transcript roots. The build uses no private override. Box export checks the nine chunks and produces a 14,924-byte image. The policy permits query and read for `box:reader`. The receiver checks both digest and state root. Fresh audit files are created only under a temporary directory. The pinned [versions](../package.json) are those named in [challenge #294](https://github.com/HiveForensics-AI/knolo-core/issues/294), which may differ from the defaults on main.

Negative controls change one bit in a temporary V5 and, separately, replace the first result object ID in a copied query bundle. The server must reject the edited image under the original mount pin. CLI verify and cite must both fail with empty stdout on each modified input. The session records exit statuses and stderr. No deliberately invalid file is shipped.

## Scope and provenance

OpenAI Codex authored all project-specific text, source, tests and procedural art for this example. The license text is the standard Apache License 2.0. Knolo tools generated the image, policy and receipt artifacts. Dependencies are fetched via the [npm lockfile](../package-lock.json) under their own licenses. No third-party game art, proprietary exporter dumps, unrelated agent histories or credentials are included.

The harness follows the upstream [pack-share](https://github.com/HiveForensics-AI/knolo-core/blob/978831c6cb32f3da5c7cd81d7ba4c0d2cb44da7b/docs/guides/pack-share-mount.md), [receipt bundle](https://github.com/HiveForensics-AI/knolo-core/blob/978831c6cb32f3da5c7cd81d7ba4c0d2cb44da7b/docs/guides/receipt-bundle.md) and [citation](https://github.com/HiveForensics-AI/knolo-core/blob/978831c6cb32f3da5c7cd81d7ba4c0d2cb44da7b/docs/guides/verified-answer.md) workflows. The custom checker works on a [small interchange format](format.md). There is no engine import, GPU sampling model, mip simulation or guarantee of artistic correctness.

Local validation used Linux, Node 24.22.3 and npm 11.19.1. A separate Linux run under `strace -f -qq -e trace=network -o /tmp/glow.trace node tools/knolo.mjs smoke` completed without any IPv4 or IPv6 socket calls in the trace. This observation covers that run only. First-time installation normally requires the registry.
