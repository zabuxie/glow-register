# EXTRUDE • Edge extrusion and corner bytes

After validating space, walk every pixel of the reserved ring. Clamp its x and y independently to the nearest content pixel. Compare all four decoded bytes, including RGB under zero alpha. A diagonal sample must copy the corner. Test color against color and glow against glow. Matching two sheets to each other would reject a correct mask.

If just the corners fail, look for an exporter that only repeated straight rows and columns. Rebuild the border after painting and before compression. A clear gutter can look fine against black while still violating this byte-copy contract. Hidden RGB changes count here even if a particular renderer ignores them. This test does not simulate filtering, premultiplication or mip generation.
