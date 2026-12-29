# Kassettenkind

A fun radioplay and podcast player with a retro UI: a 3D cassette player that lies directly on your desktop, or runs in the browser.

**Status:** early prototype (milestone 1). There is no music playback yet, only a rough block with a Play button and a placeholder motor sound.

## Try it

- **Rotate:** right-drag or Ctrl + left-drag (in the browser, plain left-drag works too)
- **Move the player:** left-drag (desktop app)
- **Reset the view:** double-click
- **Quit:** red OFF button on the player, or the system tray icon (desktop app)
- **Always on top:** system tray icon (desktop app)

The Windows app is portable: one `.exe`, no installation. It keeps its data in `Kassettenkind-Data` next to it. To remove it, delete both.

## Development

Needs Node.js 22 or newer. The desktop app also needs [Rust and the Tauri prerequisites](https://v2.tauri.app/start/prerequisites/).

```sh
npm install
npm run dev          # website at http://localhost:5173
npm run tauri dev    # desktop app
npm run tauri -- build --no-bundle  # portable program
```

The requirements and all decisions are in [ANFORDERUNGEN.md](ANFORDERUNGEN.md) (German).
