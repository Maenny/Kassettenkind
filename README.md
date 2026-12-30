# Kassettenkind

A fun radioplay and podcast player with a retro UI: a 3D cassette player that lies directly on your desktop, or runs in the browser.

**Status:** early prototype (milestone 2). It plays your own audio files. Five of eight player models are in place, choose between them in the settings.

## Using it

Press **EJECT** and choose the folder with your radio plays, podcasts or music. Your cassettes lie on a table: drag between them to look around, drag a cassette to give it another place, click one to pick it up, and click it again to play it (or double-click right away). Click beside it or right-click to put it back. Every cassette remembers where you stopped.

| | |
|---|---|
| Rotate | Right-drag or Ctrl + left-drag (in the browser, plain left-drag works too) |
| Move | Left-drag (desktop app) |
| Reset the view | Double-click |
| Play, stop | Buttons or space bar |
| Skip | Tap FF or REW, or the arrow keys. Recordings without tracks jump 30 seconds |
| Wind | Hold FF or REW |
| Volume | Mouse wheel, drag the knob, or arrow up and down |
| Turn the cassette over | SIDE A/B |
| Sound | Slide switch on the side: NORMAL is untouched, CrO₂ sounds retro |
| Settings | Red battery light |
| Always on top | System tray icon (desktop app) |
| Quit | OFF, or the system tray icon (desktop app) |

Formats: MP3, M4A/M4B/AAC, FLAC, OGG, Opus and WAV. Your files are only read, never changed or uploaded.

The Windows app is portable: one `.exe`, no installation. Its version is in the file name and on the back of the player. It keeps its data in `Kassettenkind-Data` next to it. To remove it, delete both.

## Development

Needs Node.js 22 or newer. The desktop app also needs [Rust and the Tauri prerequisites](https://v2.tauri.app/start/prerequisites/).

```sh
npm install
npm test             # unit tests
npm run dev          # website at http://localhost:5173
npm run tauri dev    # desktop app
npm run tauri -- build --no-bundle  # portable program
```

The requirements and all decisions are in [ANFORDERUNGEN.md](ANFORDERUNGEN.md) (German).

### Models

Players (`blue-silver`, `clear-grey`, `neon`, `silver`, `yellow`, `white`) and cassettes are built by Python scripts in Blender, so every change can be traced. Needs Python 3.13 with `bpy`, `numpy` and `pillow`.

```sh
models/render_print.sh blue-silver       # lettering, needs Chrome
python models/blue-silver/build.py       # writes src/scene/models/blue-silver.glb
python models/blue-silver/build.py 512   # quick preview
python models/cassette/build.py          # cassette, case and inlay for all of them
```
