# z-fighting

**[z-fighting.gianlucasavino.com](https://z-fighting.gianlucasavino.com/)**

![Sheet 08/15, the helicoid, drawn by the pen plotter](medien/blatt08_helicoid.jpg)

z-fighting is when two planes in a 3-dimensional space occupy the same (or almost the same) z-coordinate. The renderer, which decides what graphics to actually draw on the screen, then cannot really decide which object is in front of the other.

z-fighting is something purely digital. It does not exist in the real world. It does not exist on paper. That's why I wanted to make it visible, digitally and physically.

This series uses famous and not-so-famous mathematical shapes to illustrate z-fighting by overlaying two 3-dimensional shapes exactly on top of each other. This results in z-fighting, which you can actually watch live on the website.

To bring the result back into the physical world, I convert it into a 2D projection of lines that a pen plotter is able to draw: blue horizontal lines where the original wins, red vertical lines where the copy wins. The result is 15 unique pen plots that take a more than 10-year-old random stupid idea and turn it into something I cherish today.

The whole story is on the [about page](https://z-fighting.gianlucasavino.com/about.html).

Gian-Luca Savino

## What is in here

This repository is the website as it is served. Plain HTML, CSS and JavaScript, no build step and no libraries.

- `index.html`, `stil.css`, `zf.js`: the site. `zf.js` is a small rasterizer with a depth buffer that computes the z-fighting live in the browser.
- `flaechen.js`, `netze.js`, `auswahl.js`, `werke.js`: the 15 shapes, their meshes, the view of each one and its text.
- `papier.js`, `papier/`: "show paper", the pages of the publication each shape is built from.
- `about.html`, `plakate.js`, `plakate/`, `beispiel.js`, `medien/`: the about page with the poster scene and the photos.
- `game/`: [fight!](https://z-fighting.gianlucasavino.com/game/), a small game where you fight for the z-coordinate yourself.
