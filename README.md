# Stunt lot

A three.js motorcycle stunt game. Plain ES modules with no build step. Every model, texture and sound is generated in code, so there are no asset files.

## Run it

Browsers don't load ES modules from `file://`, so use a local server:

```sh
npm start                      # http://localhost:8080, caching off
# or
python3 -m http.server 8080
```

You need an internet connection: `index.html` loads three.js 0.170.0 from jsDelivr (see the import map) and two fonts from Google Fonts.

To work offline, run `npm install three@0.170.0` and point the import map at it:

```json
{ "imports": {
  "three": "./node_modules/three/build/three.module.min.js",
  "three/addons/": "./node_modules/three/examples/jsm/"
} }
```

## Files

| File | What it does |
|---|---|
| `index.html` | Page, all CSS, controls list, import map, loader |
| `js/main.js` | Boot, renderer, post-processing, cameras, input, tricks, game loop |
| `js/ride.js` | Riding physics: throttle, steering, wheelies, jumps, landings, suspension |
| `js/pad.js` | Game controller input and D-pad trick mapping |
| `js/ui.js` | Garage panel, saved settings, defaults, HUD, touch controls |
| `js/bikes.js`, `js/boxes.js` | The seven bikes, and the tourer's luggage |
| `js/rider.js` | Rider body, inverse kinematics, clothes, stunt poses (`POSES`) |
| `js/face.js` | Head, hair and beard |
| `js/helmet.js`, `js/santa.js` | Helmets, Santa hat and suit trims |
| `js/paint.js`, `js/mud.js` | Shaders for paint and mud |
| `js/world.js` | Stunt lot, garage, sky, trees, and the active place (`setPlace`, `height`, `solid`) |
| `js/dirt.js` | Dirt park: terrain, trails, jumps (`FEAT`), sawmill, bunting, trail riders |
| `js/city.js`, `js/meet.js` | Town, and the moto meet with its crew |
| `js/fx.js`, `js/mirror.js`, `js/audio.js` | Smoke, skid marks and flying dirt; reflections; sound |
| `js/geo.js`, `js/textures.js` | Geometry helpers; procedural textures and shared materials |

## Good to know

- Units are metres, seconds and radians. Y is up and a bike faces +Z.
- **Bike specs** (power, grip, top speed) are per bike at the top of `js/bikes.js`; the dirt park has its own handling wherever `ride.js` checks `D`.
- **Bike feel on dirt:** the `D ? dirt : asphalt` pairs in `ride.js` (steering, lean, slip, take-off).
- **Camera feel:** `rideCam` in `main.js`. The last number in each `ease(...)` call is the stiffness; lower is softer.
- **Jumps:** a take-off computes its own launch speed to land on the far slope (`lips` in `dirt.js` and `ride.js`).
- **Saved data** is in `localStorage` under keys starting with `stuntlot.`, separate for each address the game runs from.
- `window.claude?.hot` only matters when hosted on claude.ai. It does nothing locally and can be removed.
- Code lines are long. Running Prettier over `js/` first makes it easier to read.

## Debugging and test tools

`window.__lot` exposes the running game. In the browser console:

```js
__lot.S                      // live bike state
__lot.stop()                 // stop the normal loop (reload to resume)
__lot.step(2, ['KeyW'])      // simulate 2 seconds with W held
__lot.draw()                 // draw one frame
```

The scripts in `tools/` are pasted into the console, after `__lot.stop()` and `await __lot.startDirt()`:

| Script | Use |
|---|---|
| `autopilot.js` | `pilot(trail, seconds, { rev: 1 })` rides a trail and reports stops, air time and so on |
| `jumps.js` | `jp()` tests every jump both ways at three speeds |
| `obstacles.js` | `ob('bumps', { n: 4 })` rides at every trunk and rock (also `'rects'`, `'circles'`) |
| `jitter.js` | `jt(trail, seconds)` measures camera and bike shake (load `autopilot.js` first) |
