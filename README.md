# Overpass 3D

A 3D street racing game for Android TV boxes (made for the Xiaomi TV Box S), built with three.js inside a small Android app.

## Features
- 8 cars, including **Kinan Thunder** and **Diala Star**, plus paint, rims, stripes, underglow and engine / tyre / nitro upgrades
- 5 tracks: Downtown, Desert canyon, Coast road, Alpine pass, Neon city
- Day, sunset or night; clear, rain or fog
- Modes: street race, time trial, police escape, free drive
- Traffic, 3 difficulty levels, nitro, drifting, 3 cameras, minimap, best laps saved

## Controls
| | TV remote | PS4 controller (Bluetooth) |
|---|---|---|
| Steer | ◀ ▶ | Left stick / D-pad |
| Accelerate | automatic | R2 |
| Brake / reverse | ▼ | L2 |
| Nitro | ▲ | ✕ |
| Drift | OK | ▢ |
| Camera | – | △ |
| Pause | Back | OPTIONS |

## Building
Every push to `main` builds the APK with GitHub Actions. The newest APK is always at:

    https://github.com/<user>/overpass-3d/releases/latest/download/Overpass3D.apk

To test the game in a browser: `cd web && npm ci && ./build.sh`, then open `web/dist/index.html`.
