# Chronicle Theodolite — G1107

A five-folio, single-screen puzzle game about aiming brass theodolites, linking astrolabe seals, and guiding autonomous scribe-tokens across bridges of light.

## Run

Open `index.html` in a modern browser. The game uses plain HTML, CSS, and JavaScript; there is no build step or dependency installation.

## Controls

- **Drag a theodolite** to aim and activate its transit scope.
- **Click a theodolite** to turn it by one 15-degree notch and activate or deactivate it.
- **R** or **Restart folio** resets the current folio.

The three-pip escapement tracks activations. On the third activation, nearby conveyors reverse. Keep the token supported and guide it to the colophon seal.

## Folios

1. **The Split Vellum** — learn to align a scope and bridge the first chasm.
2. **Margin Ink** — fading marginalia smudges beams; ink platforms dissolve as saturation falls.
3. **Twin Scopes** — feed a prism relay with one scope to unlock a second viaduct.
4. **Roaming Marginalia** — time the bridge around patrolling ink creatures.
5. **Cross-Chasm Viaducts** — route two bridges across a wide gap, guide a staggered token wave, and find the inkwell seal.

Progression and restart restore the current folio's entities, timing, activation count, and ink state. Folio V completion awards the final milestone badge.

## Development

The implementation is organized as 25 incremental commits, one for each requested phase. Open the browser console to inspect the live state at `window.chronicle`.
