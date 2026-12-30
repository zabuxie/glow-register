# COLLISION • Overlap between sprite interiors

Test distinct poses on one sheet. For each axis subtract the larger start from the smaller exclusive end. Only two positive differences mean shared texels. Their product is the overlap area. A shared line or corner consumes zero pixels. The same coordinates across the two sheets are expected.

Two 12-wide poses at 1 and 12 with equal y and height 10 share a 1 by 10 strip. Neither owns that strip unambiguously. Suppress readings there until a fresh export assigns disjoint slots. Check for a packer that coalesced identical color frames while their glow masks differed. Give those poses separate slots in BOTH layers. This workflow deliberately excludes aliases, even when one layer is identical.
