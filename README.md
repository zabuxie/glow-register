# Glow Register

A [Knolo Lane 3](https://github.com/HiveForensics-AI/knolo-core/issues/294) pack for game artists and build engineers who export **one color atlas and one glow mask with shared UVs**.

Both masks in the opening example light 16 pixels. Both fit the paint silhouette. Their rectangles, pivots, playback and paint are identical. Yet the first pose lights the wrong socket. The exporter swapped two masks inside equally valid slots.

**[Open the offline comparison](review.html)** from an extracted copy, or inspect the [six sampled pixels](evidence/witness.json). Switch to the middle pose to see why a single correct frame can mislead a reviewer.

| Alpha on row 5 | Port L / R | Both L / R | Starboard L / R | Wrong samples |
|---|---|---|---|---|
| Swapped | 0 / 255 | 255 / 255 | 255 / 0 | 4 of 6 |
| Fixed | 255 / 0 | 255 / 255 | 0 / 255 | 0 of 6 |

The repair uses the paint layout as the single slot table and stamps glow art by stable pose ID. The checker never edits files. It returns coordinates, skipped tests and a fixed question for each applicable [rule](rules/).

## Reproduce

Use Node 24 with npm. Installation needs npm access or a populated cache. All commands after installation run locally without an account, model, network service or globally installed Knolo.

```sh
npm ci --ignore-scripts --no-audit --no-fund
npm test
npm run demo
npm run witness
npm run smoke
```

The demo runs five fixtures. The witness checks a saved receipt and reads the six PNG samples independently. Smoke replays every shipped receipt, compares two fresh Box builds to the shipped bytes, mounts the pin on the published stdio server, retrieves all nine original rules, exports redacted receipts and checks both verification and citation. It also requires five refusals on edited copies. See [the recorded run](docs/evidence.md).

To check a directory and fetch matching guidance through MCP, run the command below. Exit **1** is expected for this deliberately broken fixture. Exit **0** means the declared checks passed. Exit **2** indicates invalid input or an operational error.

```sh
node src/cli.mjs fixtures/swapped --live
node src/cli.mjs fixtures/fixed
```

[Adapt your exporter](docs/format.md) to the narrow JSON and RGBA8 format. Omit `--live` for a plain JSON preflight. Only fixed rule queries go to MCP. No project names, pixels or paths enter the pack.

## V5 pin and receipt

[Image](pack/glow.v5) · [Policy](pack/policy.json) · [Pin](pack/pin.json) · [Probe receipt](evidence/probe.receipt.json) · [Verify](evidence/probe.verify.json) · [Cite](evidence/probe.cite.json)

```text
sha256     8604be4c49562ff97f69ffa42b18a75c1b293348db723f1e96f31add36f26954
stateRoot  sha256-6e770a7176a81ee8ed92377b9c828058a217d8e68c05bffeb55c2d598f95beb8
```

```sh
node node_modules/@knolo/cli/bin/knolo.mjs receipt verify evidence/probe.receipt.json --pack pack/glow.v5
node node_modules/@knolo/cli/bin/knolo.mjs receipt cite evidence/probe.receipt.json --pack pack/glow.v5
```

A receipt checks the lookup and authorization against the image. It cannot establish what is drawn, whether the brief is right or how an engine renders it. The test suite includes a changed pixel between probes that deliberately passes.

## Provenance

[Apache-2.0](LICENSE). OpenAI Codex, an AI agent, designed, wrote, built and tested this candidate, including the nine notes, checker, synthetic artwork, fixtures and documentation. No human implementation or independent human review is claimed. [Sources and limitations](docs/evidence.md#scope-and-provenance).
