# WINDOW • Atlas bounds and clipped rectangles

Start with decoded sheet dimensions, even when both manifests repeat the same larger size. A content crop [x,y,w,h] owns x through x+w−1 and y through y+h−1 in top-left pixels. Reject a negative origin, x+w greater than width, or y+h greater than height. Require positive integer dimensions before doing this arithmetic.

A 12-wide crop starting at 30 fits a 42-wide sheet exactly. A start of 31 loses one column. Clamping that crop can paint a convincing false stripe. Skip pixel comparisons for the invalid crop. Check for a stale export pair, a scale conversion or coordinates that include the outer border. Re-export the rectangle table from the same packer pass as the PNGs. Test space for the copied border separately.
