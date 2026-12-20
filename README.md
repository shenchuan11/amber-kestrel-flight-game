# Amber Kestrel — Valley Post Run

[![make.fun](https://make.fun/badge/best-flight-game-20261219-1200.svg)](https://make.fun/bounty/best-flight-game-20261219-1200)
[![rank](https://make.fun/badge/best-flight-game-20261219-1200/shenchuan11/amber-kestrel-flight-game/rank.svg)](https://make.fun/bounty/best-flight-game-20261219-1200)
[![reward](https://make.fun/badge/best-flight-game-20261219-1200/shenchuan11/amber-kestrel-flight-game/reward.svg)](https://make.fun/bounty/best-flight-game-20261219-1200)

An original, complete flight game that plays offline in a desktop browser
from plain static files. You fly the mail in a little orange Kestrel over a
patchwork valley: thread every glowing post-ring, manage fuel and cargo,
ride out wind-shear squalls, then land on runway 36 and be judged on the
touchdown like a check pilot would.

Built for the make.fun bounty [**"Make the best flight game"**](https://make.fun/bounty/best-flight-game-20261219-1200)
(`best-flight-game-20261219-1200`). All art is drawn on canvas, all sound is
synthesised with WebAudio; no network requests, no libraries, no assets.

## Play

```
node serve.ts          # then open http://localhost:8080
```

or serve `game/` with any static file server and open `game/index.html`.

| Control | Action |
|---|---|
| `W`/`S` or `↑`/`↓` | pitch (climb / descend) |
| `A`/`D` or `←`/`→` | bank and turn |
| `Shift`/`Ctrl`, mouse wheel | throttle |
| drag mouse | steer |
| `G` | landing gear |
| `F` | flaps |
| `Space` | air brake / wheel brake |
| `C` | chase / cockpit camera |
| `P` | pause · `R` restart · `M` mute · `I` invert pitch |

Approach at 60–70 kt with gear down and flaps out. Two white, two red on
the PAPI lights means you are on the glidepath. Inside a rain squall the
headwind collapses and the air sinks — full power, hold her level.

## The three sorties

1. **Morning Post** — four rings over the valley in daylight, full tanks.
2. **Squall over the Ridge** — six rings at dusk, two wind-shear cells on
   the route.
3. **Night Mail, Low Tanks** — seven rings by moonlight on 46% fuel;
   runway edge lights, PAPI and the radar earn their keep.

Scoring: 1000 per ring, up to 3000 for the landing (sink rate,
centreline, touchdown speed, alignment, touchdown zone), plus fuel,
cargo-integrity and par-time bonuses, graded S to D.

Systems: throttle/drag/energy flight model, banked turns, stall with nose
drop, flap and gear drag, fuel burn, wind and gusts, wind-shear
downdraughts with cargo damage, ground roll with go-arounds, belly and
forced landings, ILS needles on final, moving-map radar, lit round-gauge
instrument panel, SPD/ALT/HDG tapes, artificial horizon, compass ribbon,
synthesised engine/wind/warning sounds.

## Layout

| Path | What it is |
|---|---|
| `main.ts` | Hand-in program (Node 22, stdlib only): copies `game/` + `screenshots/` to the output dir and writes `dossier.json` |
| `vendor/makefun-game.ts` | The make.fun kit's dossier library, copied unchanged |
| `game/index.html` + `game/style.css` | Page and hangar-menu styling |
| `game/src/missions.js` | The three sorties: rings, weather, themes, runway |
| `game/src/world.js` | Terrain height, river, mountains, woods, airfield data |
| `game/src/flight-model.js` | Flight physics, stall, wind shear, landing score |
| `game/src/render-scene.js` | Pseudo-3D valley renderer and the Kestrel herself |
| `game/src/instruments.js` | HUD tapes, horizon, ILS, gauge panel, radar |
| `game/src/input.js` | Keyboard and mouse controls |
| `game/src/audio.js` | Synthesised engine, wind, chimes and warnings |
| `game/src/main.js` | Game shell: menus, loop, particles, debrief, shot scenes |
| `screenshots/` | 4 real renders of the game's own code (1280×720) |
| `shots.json` | The `?shot=` scene behind each screenshot |
| `serve.ts` | Tiny local static server for play-testing |

## Hand it in

```
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

MIT licensed.
