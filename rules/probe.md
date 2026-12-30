# PROBE • Wrong lamp inside opaque paint

Two poses can share an opaque shell, identical dimensions, matching hold times and valid masks, yet light opposite sockets. Record a few independent art-direction samples before exporting. For each pose specify source pixel x,y and an inclusive acceptable range of mask alpha. Include a dark socket as well as a bright one.

Translate a source point by subtracting trim and adding the content origin. For source [5,7], trim [2,3] and slot [15,1], inspect [18,5]. A point outside the crop fails even when its expected value is zero. Do not silently sample a neighbor. If the sockets reverse, re-stamp the artwork by stable pose ID. Never derive expected ranges from the suspect mask. Passing these samples cannot certify the rest of the artwork.
