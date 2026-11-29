# Topple Lab — a physics sandbox you can smash

[![bounty](https://make.fun/badge/best-physics-sandbox-game-20261129-0300.svg)](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300)
[![rank](https://make.fun/badge/best-physics-sandbox-game-20261129-0300/kuroro0125/makefun-physics-sandbox/rank.svg)](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300)
[![reward](https://make.fun/badge/best-physics-sandbox-game-20261129-0300/kuroro0125/makefun-physics-sandbox/reward.svg)](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300)

**Topple Lab** is a bright, cheerful 2D physics playground that runs in any
browser. It is powered by a small rigid-body engine written from scratch for
this game — gravity, springs, friction, restitution and impulse-based
collisions between balls, crates and planks — with no libraries at all.

## What you can do

- **Hand tool** — grab any body, drag it around and fling it; the release
  velocity comes from your actual pointer movement, mouse or touch.
- **Spawn tools** — drop balls, crates and planks anywhere.
- **Spring tool** — click two bodies to link them with a stretchy coil spring.
- **Bomb tool** — tap for an explosion: radial impulse, dust, screen shake
  and a deep synthesized boom.
- **Eraser** — tap a body to remove it.
- **Presets** — one tap builds a Tower, a Pyramid or a Ramp scene.
- **Physics controls** — a gravity slider, Flip Gravity, Zero-G, slow
  motion, pause and clear-all.

## Star Topple challenge

A tower with three stars on top and a 60-second clock. Knock every star to
the ground: each grounded star scores 100 points, and finishing early adds
a time bonus of 10 points per second left. A result panel shows your final
score with a Play Again button.

## Tech notes

- Vanilla JavaScript ES modules under `game/src/`, one job per file:
  engine, bodies, renderer, input, toolbar, presets, challenge, audio.
- All sound is synthesized live with WebAudio (impact thuds scale with the
  collision impulse) — there are no audio files and no network requests.
- Fully touch-friendly: real HTML buttons at least 44 px tall, Pointer
  Events on the canvas, and a responsive layout that wraps the toolbar
  above the canvas on narrow screens.

## Run it locally

```sh
python3 -m http.server 8080 --directory game
```

Then open http://localhost:8080 in a browser.

## Hand-in

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

This copies `game/` and `screenshots/` into `out/` and writes
`out/dossier.json` via the vendored make.fun library.
