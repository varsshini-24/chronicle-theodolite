# Chronicle Theodolite — G1107

A ten-folio, single-screen puzzle game about aiming brass theodolites, linking astrolabe seals, and guiding autonomous scribe-tokens across bridges of light.

## Run

Open `index.html` in a modern browser. The game uses plain HTML, CSS, and JavaScript; there is no build step or dependency installation.

## Controls

- **Drag a theodolite** to aim and activate its transit scope.
- **Click a theodolite** to turn it by one 15-degree notch and activate or deactivate it.
- **Left/Right arrow keys** fine-tune the active scope by one degree.
- **R** or **Restart folio** restarts the current folio.
- **Choose folio** opens the selector. New folios unlock as you clear earlier ones.

The three-pip escapement tracks activations. On the third activation, adjacent conveyors reverse. Keep each token supported and guide it to the colophon seal. Ink hazards can smudge beams and dissolve ink-drawn platforms; inkwell seals restore saturation.

## Folios

1. **The Split Vellum** — align a scope and bridge the first chasm.
2. **Margin Ink** — fading marginalia smudges beams and dissolves ink platforms.
3. **Twin Scopes** — feed a prism relay to unlock the second viaduct.
4. **Roaming Marginalia** — time a bridge around patrolling ink creatures.
5. **Cross-Chasm Viaducts** — route two bridges, guide a staggered token wave, and find an inkwell seal.
6. **Clockwork Escapement** — route adjacent conveyors while rotating shutters control line of sight.
7. **Fading Palimpsest** — aim precisely as the manuscript's ink rapidly fades.
8. **Intersecting Beams** — coordinate three scopes around crossing beams and a patrolling doodle.
9. **Synchronized Conveyors** — chain a relay across opposing belts and an expanding ink hazard.
10. **Grand Colophon** — combine relays, conveyors, doodles, fading platforms, and the final seal.

Unlocked folios and cleared-state progress are stored in browser `localStorage`. Restarting a folio resets its entities, timing, activation count, and ink state.

## Development

Open the browser console to inspect the live state at `window.chronicle`. The original repository upload already contained the implementation for Phases 01–25 as one baseline snapshot; Phases 26–50 are recorded as individual phase-scoped commits.
