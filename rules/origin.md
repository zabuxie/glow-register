# ORIGIN • Pivot drift after trimming

Treat the pivot as an offset from the cropped top-left in pixel-edge coordinates. Add the source trim vector to that local pivot. Compare the result against the declared anchor of the untrimmed canvas for each pose in both exports. Keep atlas x and y out of this sum.

With anchor [8,12] and trim [2,3], local [6,9] is correct. Reusing [6,9] at trim [3,3] moves the source anchor right by one. Derive the new local pivot by subtraction. A pivot can legitimately lie outside tightly cropped content. This rule applies to a fixed anchor. Root motion and intentional per-pose origins need authored targets. Metadata disagreement can break a layer imported independently even when a single shared quad hides it.
