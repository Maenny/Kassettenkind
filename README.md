# Kassettenkind

A fun radioplay and podcast player with a retro UI: a 3D cassette player that lies directly on your desktop, or runs in the browser.

**Status:** early prototype (milestone 2). It plays your own audio files. The player is still a rough stand-in for the final 3D models, and the cassette list will become a 3D collection.

## Using it

Press **EJECT**, choose the folder with your radio plays, podcasts or music, and pick a cassette. Every cassette remembers where you stopped.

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
| Always on top | System tray icon (desktop app) |
| Quit | OFF, or the system tray icon (desktop app) |

Formats: MP3, M4A/M4B/AAC, FLAC, OGG, Opus and WAV. Your files are only read, never changed or uploaded.

The Windows app is portable: one `.exe`, no installation. It keeps its data in `Kassettenkind-Data` next to it. To remove it, delete both.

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
