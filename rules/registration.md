# REGISTRATION • Shared UV slots and shuffled masks

When one set of texture coordinates feeds two samplers, join the tables by pose ID. Require equal decoded dimensions, identical [x,y,w,h] content windows and the same top-left trim offset in source space. An equal list length or a matching silhouette is insufficient. JSON array order has no bearing on sampling.

For a 42-wide pair, a pose at x=1 in paint and x=15 in glow would still read x=1 from glow at its left edge. Stop paired pixel interpretation for that pose. Lock the color layout and use its crop table to stamp the mask from the same source canvases. Do not just rename entries in an independently packed table. Separate UV transforms or rotated packing require a different contract.
