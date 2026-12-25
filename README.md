# Cigar Anatomy

One cigar, one day. Scroll from a tobacco field at first light to a rolling bench, watch the leaves roll themselves, cut the cigar open, choose your own, then light it and smoke it at night.

## Run it

It is a static site with no build step. Serve the folder and open it:

```bash
python3 -m http.server 8080
```

Then go to http://localhost:8080. Opening `index.html` straight from disk will not work, because browsers block ES modules on `file://`.

## What is in it

- **Leaf**: a field in the mist, and the four leaf positions on the plant.
- **Roll**: filler, binder, wrapper, cap and band, laid out flat and then rolled as you scroll. Scroll back up to unroll it.
- **Inside**: cut the cigar anywhere and pull it apart.
- **Sizes**: twelve sizes, to scale. Pick one.
- **Yours**: fifteen wrappers, any length, ring gauge and head, the filler blend, the binder, and where it is rolled.
- **Smoke**: cut it, light it, hold the button to draw, tap the ash. Move the pointer through the smoke to stir it.

Drag anywhere to look around. Your cigar is remembered in the browser.

## How it works

| File | What it does |
| --- | --- |
| `src/main.js` | The story: beats, camera, light, controls, smoking |
| `src/cigar.js` | Leaf strips that unroll flat, folded filler, cuts, burn line, ash |
| `src/field.js` | The tobacco plants and the field |
| `src/set.js` | The bench, the chaveta, the ashtray, the lights across the room |
| `src/textures.js` | Every surface, drawn on the GPU at load; the band |
| `src/fluid.js` | Smoke: a small fluid solver |
| `src/post.js` | Depth of field, bloom, tone and grain |
| `src/data.js` | Facts, mostly from the Cigar Lounge Mastery study guide |

There are no image or model files. three.js is in `vendor/`. If frames run slow, the page lowers its resolution to stay smooth.

Goblin One and Archivo are self-hosted under the SIL Open Font License. "Milla Alta", the name on the band, is made up.
