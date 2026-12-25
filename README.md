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
- **Anatomy**: tap any part of the outside to fly to it, peel back the wrapper and binder, cut the cigar across and pick out each kind of filler leaf, then split it end to end and watch air move once the cap is cut.
- **Sizes**: twelve sizes, to scale. Pick one.
- **Yours**: fifteen wrappers, any length, ring gauge and head, the filler blend, the binder, and where it is rolled. Put your own name on the band, copy a link that opens the same cigar, or save a poster of it.
- **Smoke**: cut it, then toast the foot yourself by holding the flame and turning the cigar. Heat it unevenly and it burns crooked until you touch it up. Hold to draw, and tap the ash. Move the pointer through the smoke to stir it.

**Sound** is off until you turn it on at the top of the page.

Drag anywhere to look around. Your cigar is remembered in the browser.

## How it works

| File | What it does |
| --- | --- |
| `src/main.js` | The story: beats, camera, light, controls, smoking |
| `src/cigar.js` | Leaf strips that unroll flat, folded filler, cuts, burn line, ash |
| `src/section.js` | The cut faces: every filler leaf drawn as one folded ribbon |
| `src/field.js` | The tobacco plants and the field |
| `src/set.js` | The bench, the chaveta, the ashtray, the lights across the room |
| `src/textures.js` | Every surface, drawn on the GPU at load; the band |
| `src/fluid.js` | Smoke: a small fluid solver |
| `src/sound.js` | Birds, dry leaf, cutter, flame, crickets: all made in the browser |
| `src/share.js` | Links that hold a cigar, and the poster |
| `src/post.js` | Depth of field, bloom, tone and grain |
| `src/data.js` | Facts, mostly from the Cigar Lounge Mastery study guide |

There are no image, model or audio files. three.js is in `vendor/`. If frames run slow, the page lowers its resolution to stay smooth.

Goblin One and Archivo are self-hosted under the SIL Open Font License. "Milla Alta", the name on the band, is made up.
