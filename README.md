# Sky Breeze

A refreshing, endless HTML5 Canvas paper-glider game built with pure Vanilla JavaScript and CSS — zero external dependencies or build steps required.

Guide an origami airplane across shifting skies from **Morning Breeze** and **Highland Noon** through **Amber Sunset**, **Starlit Drift**, and **Roseate Dawn**.

## Features

- **Natural Glider Aerodynamics**: Swoop downward to gather airspeed, then pitch up to convert momentum into soaring climbs.
- **Two Flight Modes**:
  - **Arcade Flight**: Maintain your Breeze Energy by threading golden wind rings and riding warm thermal updrafts while weaving around thunderhead storm clouds.
  - **Zen Glide**: Pure, relaxing endless flight with no game over — storm clouds soften into mist and valley breezes gently buoy your wings.
- **Seamless Day-to-Night Cycle**: Dynamic sky gradients, sun & crescent moon arcs, twinkling stars, and multi-layered parallax hills.
- **Procedural Web Audio**: Built-in Web Audio API wind ambience and ascending pentatonic chimes (toggleable via `M` or the sound button).
- **Zero Dependencies**: Plays directly in any modern desktop or mobile browser and deploys effortlessly to GitHub Pages.

## Controls

| Input | Action |
| --- | --- |
| **Hold** `Space` / `↑` / `W` / **Click or Touch** | Catch lift & pitch upward |
| **Release** (or hold `↓` / `S`) | Swoop downward & build airspeed |
| `P` / `Esc` | Pause / Resume flight |
| `M` | Mute / Unmute procedural audio |

## Running Locally

Open `index.html` directly in your browser, or serve the folder with any static HTTP server:

```bash
python3 -m http.server 8080
```

## Deploying to GitHub Pages

1. Go to your repository **Settings → Pages** on GitHub.
2. Under **Build and deployment**, choose **Deploy from a branch**.
3. Select your branch (`main`) and `/ (root)` folder, then click **Save**.
