<div align="center">

# 🩺⛷️⛸️ DR. DOWNHILL 🤡

### *The clowns are coming. Ski or skate for your life.*

**[▶ PLAY NOW: dr-downhill.netlify.app](https://dr-downhill.netlify.app/)**

[![Play it live](https://img.shields.io/badge/PLAY-LIVE-ff3da5?style=for-the-badge&logo=netlify&logoColor=white)](https://dr-downhill.netlify.app/)
![Three.js](https://img.shields.io/badge/three.js-r169-000000?style=for-the-badge&logo=threedotjs&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-5.6-3178c6?style=for-the-badge&logo=typescript&logoColor=white)
![Vite](https://img.shields.io/badge/Vite-5-646cff?style=for-the-badge&logo=vite&logoColor=white)
![License: MIT](https://img.shields.io/badge/license-MIT-36e27c?style=for-the-badge)

</div>

---

You're a doctor. A clown is chasing you. The more you crash, **the angrier it gets.**

Dr. Downhill is a 3D survival chase game that runs in your browser, with two ways to run away:

| | ⛷️ **Ski** | ⛸️ **Ice Skate** |
| --- | --- | --- |
| **Where** | An endless mountain | A rink and a big network of ice trails |
| **Steering** | Always heading downhill | Turn any way you like |
| **Watch out for** | Trees, rocks, crevasses, clowns, cookie boulders | Cones, snowmen, oddities, and the edge of the ice |
| **Speed boost** | 💉 Adrenaline | 🔥 Nitro |

Pick one on the home menu (click it, or use <kbd>←</kbd> <kbd>→</kbd>), then hit **START**.

> 🔊 Turn your sound on. You'll hear the clown before you see it.

---

## 🎮 Controls

| Action | Keyboard | Touch |
| --- | --- | --- |
| Choose ski or skate (home menu) | <kbd>←</kbd> <kbd>→</kbd> or <kbd>A</kbd> <kbd>D</kbd> | Tap the mode |
| Start | <kbd>Enter</kbd> / <kbd>Space</kbd> | **START** |
| Steer | <kbd>←</kbd> <kbd>→</kbd> or <kbd>A</kbd> <kbd>D</kbd> | ◀ ▶ |
| Jump | <kbd>Space</kbd> / <kbd>↑</kbd> / <kbd>W</kbd> | **JUMP** |
| Go faster (tuck on skis, push on skates) | <kbd>↓</kbd> / <kbd>S</kbd> | ▼ |
| Look back (if you dare) | <kbd>C</kbd> / <kbd>Shift</kbd> | 👀 |
| Pause | <kbd>Esc</kbd> / <kbd>P</kbd> | ❚❚ |
| Mute | <kbd>M</kbd> | 🔊 |

Works on phones too. On-screen buttons show up automatically on touch devices.

---

## 🤡 The Three Strikes Rule

Hitting something solid, or wiping out, counts as a **crash**. Every crash lets the clown close the gap.

```mermaid
flowchart LR
    A["😎 Clean run"] -->|crash| B["😬 1/3<br/>you stumble"]
    B -->|crash| C["😰 2/3<br/>the clown is closing in"]
    C -->|crash| D["😡 3/3<br/>CLOWN ENRAGED<br/>it speeds up"]
    D -->|caught| E["💀 GOTCHA!"]
    B -.->|🩹 medkit| A
    C -.->|🩹 medkit| B
    D -.->|🩹 medkit| C
```

Grab a **medkit** to patch up one crash. If the clown is enraged, it calms back down.

On skates the clown can only grab you once it's **enraged**.

---

## ⛷️ Ski: the endless mountain

- 🌲 **Trees, rocks, snowmen & logs:** classic crash material
- ❄️ **Snow drifts:** they only slow you down (*POOF!*), no crash
- 🛷 **Ramps over crevasses:** hit them clean for **AIR TIME** bonus points. Miss and you're falling into a gap.
- 🚶 **Clown crossings:** wandering clowns stroll across the slope. Ski into one and it counts as a crash.
- ⛷️ **Skiing clowns:** they're on the slope too, and they get in your way
- 🍪 **Cookie boulders:** giant cookies roll across the piste, down it, and up behind you. Dodge them or jump them.

---

## ⛸️ Ice Skate: the rink and beyond

You start in a flat outdoor rink. Skate out through any of the gates onto the ice trails.

- 🏒 **The rink:** boarded in, with cones and snowmen to dodge. The boards just turn you aside.
- 🧊 **The trails:** **no fence**. Skate off the ice and you wipe out, which counts as a crash.
- 🏔️ **Mountains:** the trails wind between them. Skate into one and it just turns you aside.
- 🪨 **The cliff:** one trail runs along the edge of it. You can't fall off.
- 🌵 **The cactus garden:** frosted cacti and flamingos. Nobody knows why.
- 🍄 **The weird road:** giant mushrooms, candy canes and donut arches you skate through.
- 🛸 **Dead-end ponds:** a UFO, a giant rubber duck and a king-size snowman, each ringed with coins.

Some of the oddities have wandered onto the ice, so keep your eyes open. Pickups come back after a while and smashed snowmen rebuild, so you can keep lapping.

---

## 💉 Pickups

| | Pickup | Mode | What it does |
| :-: | --- | --- | --- |
| ✚ | **Coin** | Both | +25 points |
| 🩹 | **Medkit** | Both | Removes one crash. With zero crashes you get **+100** for a clean bill of health. |
| 💉 | **Adrenaline** | Ski | 5 seconds of speed boost. You **smash through obstacles** and go **clown bowling**. |
| 🔥 | **Nitro** | Skate | A 3.5 second burst of big speed. It does **not** protect you from crashes. |

---

## 🏆 Scoring

| Move | Mode | Points |
| --- | --- | --- |
| Distance | Both | keeps climbing: how far downhill you get, or how far you've skated |
| Coin | Both | +25 |
| Make the clown trip | Both | +50 |
| Medkit with no crashes | Both | +100 |
| Big air | Ski | **AIR TIME +bonus** |
| Smash an obstacle while boosted | Ski | +20 |
| Clown bowling (boosted) | Ski | +30 |
| Cookie crusher (boosted) | Ski | +40 |

Your best score is saved locally and shared between both modes. Have fun beating it.

---

## 🛠️ Run it locally

```bash
git clone https://github.com/ethanbrook-dev/dr-downhill.git
cd dr-downhill
npm install
npm run dev        # start the dev server
```

| Script | What it does |
| --- | --- |
| `npm run dev` | Vite dev server with hot reload |
| `npm run dev:host` | Same, but exposed on your LAN so you can test on your phone |
| `npm run build` | Type-check + production build into `dist/` |
| `npm run preview` | Serve the production build |
| `npm run typecheck` | Just the TypeScript check |

---

## 🧠 Under the hood

No game engine and no art assets. Everything is built in code with **Three.js** and **TypeScript**.

```
src/
├── Game.ts              🎬 the main loop, mode switching, scoring, crash ladder
├── audio/Sfx.ts         🔊 procedural sound: honks, laughs, crashes, music
├── core/                🎥 camera rig, input, math, local storage
├── entities/            🩺 the doctor, 🤡 the clowns, 🍪 the cookies, and their directors
├── fx/Particles.ts      ✨ snow sprays, coin bursts, rage steam
├── ui/Hud.ts            📟 HUD, clown-distance meter, menus
└── world/
    ├── terrain.ts       🏔️ noise-based slope, flattened when you skate
    ├── World.ts         ⛷️ the ski mountain, streamed in chunks (Chunk.ts)
    ├── rink.ts          ⛸️ the skating map: rink, trails, mountains, landmarks
    └── props.ts         🌲 every tree, snowman, cactus and rubber duck
```

- **Infinite mountain:** terrain is generated from noise and streamed in chunks as you ski
- **Hand-laid skating map:** one set of trail data drives both what you see and what you collide with
- **Toon-shaded models:** the doctor and the clowns are built from primitives in code
- **Procedural audio:** every sound effect is synthesized at runtime, no audio files

---

<div align="center">

### Think you can outrun it?

**[🩺 dr-downhill.netlify.app 🤡](https://dr-downhill.netlify.app/)**

<sub>MIT licensed · made by Ethan Brook · no clowns were harmed (okay, a few were)</sub>

</div>
