# Cigar Anatomy

A cigar you can unroll leaf by leaf, slice open, rebuild in any size and wrapper, then cut, light and smoke.

Five chapters:

- **Leaf** — a tobacco plant with its four priming positions (volado, seco, viso, ligero).
- **Blend** — pick one of twelve sizes or set your own, choose a wrapper, binder, filler blend and country.
- **Anatomy** — take the cigar apart in the order it was built, backwards: band and cap, the wrapper unwinding as one long strip, the binder, then the filler leaves fanned out. Or slice it across anywhere along its length.
- **Smoke** — straight, V or punch cut, then light it: the burn line travels, the ash grows and drops, the smoke rises, and the three thirds go by.
- **Line-up** — all twelve sizes side by side at the same scale.

## Run it

It is a static site with no build step. It uses JavaScript modules, so open it through a web server:

```bash
python3 -m http.server
```

Then visit http://localhost:8000.

## How it is made

- `src/cigar.js` builds the cigar the way a roller does: accordion-folded filler leaves, a binder wound around them, a wrapper wound the other way, a triple cap and a band. The wrapper and binder are real helical strips, which is why they can unroll flat.
- `src/textures.js` draws every texture at load time (leaf, ash, cross-section, band, studio lighting). Nothing is downloaded but the code and two fonts, so the whole site is about 1 MB.
- `src/plant.js`, `src/smoke.js` and `src/main.js` are the plant, the smoke particles, and the interface.
- `vendor/` holds three.js r187. Fonts are Bodoni Moda and Archivo (SIL Open Font License), in `assets/fonts/`.

Facts come from the Cigar Lounge Mastery study guide. Sizes marked "typical" are common sizes the guide does not list. The band's marque, Milla Alta, is made up.

Add `?debug` to the address to expose a small `__app` object for testing.
