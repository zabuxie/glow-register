# GUTTER • Padding budget for independent borders

Each crop owns a square ring of radius g outside its content. Grow every side by g, including diagonals. Check the enlarged rectangle against sheet limits and other enlarged rectangles on its own sheet. Distinguish this from a content intersection. For aligned rows a 1-pixel gap cannot hold two independent 1-pixel rings. A gap of 2 just fits. Check sheet margins too.

Reserve those slots once, then stamp both layers into the shared layout. Do not count transparent pixels inside the crop as external padding. A ring without room is a layout failure even if both sides happen to share a color. Skip testing its copied pixels until the layout is fixed. The budget here is an export requirement at base resolution. It says nothing about mip levels.
