# Sheikh Zayed Fountain

Interactive 3D mock-up of the Sheikh Zayed Fountain tower and its Live ALDAR LED screens, built with three.js and TypeScript.

Every screen is modelled at its real pixel proportions (1 unit = 1000 px):

| Screen | Size (px) | Where |
|---|---|---|
| Green Live ALDAR caps | 896 × 768 | top of the tower |
| Black "Elevating life." cards | 1152 × 1024 | under the caps |
| Cream panels (12 versions) | 1408 × 5888 | tall middle shaft |
| LED rings | ticker | free-standing rings around the cream panels |
| Photo cards | 2304 × 2304 | wide faces of the octagonal LED block |
| Download panels | 1024 × 2304 | angled corners of the octagonal block |
| Black LED strips | 384 × 3328 / 384 × 3072 | front and back of each leg |

## View it

`index.html` loads `textures.json` with `fetch`, so open it through a web server rather than as a file:

```bash
npm run serve
```

Then open http://localhost:8790. It also works as-is on GitHub Pages (Settings → Pages → deploy from `main`).

**Controls:** drag to orbit, scroll or pinch to zoom. The strip at the bottom switches the cream panel between the 12 versions (also ← / → keys). Street / Front / Aerial fly the camera to preset views; Auto-rotate spins the tower and scrolls the ring tickers.

## Edit and rebuild

- `src/tower.ts` holds the model (geometry, screen sizes, ring positions, camera views).
- `src/page_template.html` holds the page and its controls; the compiled script is inlined at the `/*__TOWER_JS__*/` marker.
- `textures.json` holds all screen artwork as embedded images (cream versions, black card, caps, photo cards, download panel, strips).

```bash
npm install
npm run build
```

`npm run build` type-checks `src/tower.ts` in strict mode, compiles it, and regenerates `index.html`.

three.js r128 and OrbitControls load from cdnjs / jsDelivr at runtime.
