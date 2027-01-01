# Grayline

<img width="1919" height="1078" alt="image" src="https://github.com/user-attachments/assets/3f3c4d9d-d36d-4131-b91c-eb2d9cd9031c" />


> A browser-based 3D first-person tactical sniper game built with **Three.js**, **React 19**, and **TypeScript**—featuring projectile ballistics, crosswind drift, mil-dot optics, stealth-aware enemy AI, 5 weapons, 4 mission types, 3 combat environments, and 100% procedural 3D assets, textures, and Web Audio synthesis.

[![Live Demo](https://img.shields.io/badge/Play%20Live-Vercel-d99b38?style=for-the-badge&logo=vercel&logoColor=000)](https://grayline-xi.vercel.app)
[![React](https://img.shields.io/badge/React-19-61dafb?style=for-the-badge&logo=react&logoColor=000)](https://react.dev/)
[![Three.js](https://img.shields.io/badge/Three.js-WebGL2-000000?style=for-the-badge&logo=threedotjs&logoColor=fff)](https://threejs.org/)
[![TypeScript](https://img.shields.io/badge/TypeScript-Strict-3178c6?style=for-the-badge&logo=typescript&logoColor=fff)](https://www.typescriptlang.org/)
[![Vite](https://img.shields.io/badge/Vite-8-646cff?style=for-the-badge&logo=vite&logoColor=fff)](https://vite.dev/)
[![Tailwind CSS](https://img.shields.io/badge/Tailwind%20CSS-v4-38bdf8?style=for-the-badge&logo=tailwindcss&logoColor=000)](https://tailwindcss.com/)

---

## Highlights

- **Zero External 3D or Audio Assets** — First-person weapon viewmodels, articulated soldier rigs, enterable buildings, watchtowers, armored wrecks, PBR surface textures, atmospheric sky shaders, weather particles, and Web Audio sound effects (gunshots, suppressors, wind, impacts, footsteps, tactical drone audio) are all generated procedurally at runtime.
- **Realistic Ballistics & Wind Drift** — Projectiles simulate muzzle velocity, gravity drop, aerodynamic drag, and dynamic crosswind deflection, with distinct damage multipliers for **Head**, **Torso**, and **Limb** hits plus range falloff.
- **Precision Mil-Dot Scope & Bullet Cam** — Variable `4x / 8x / 12x` magnification with live rangefinder (`m`), relative crosswind readout, breath-hold stabilization (`Shift`), and an optional cinematic slow-motion **Impact Cam** on long-range shots.
- **Tactical Movement & Stealth** — Stand, **Crouch**, **Prone**, **Tactical Slide** (`Shift` + `C`), **Left/Right Lean** (`Q` / `E`), and **Cover Vaulting** (`Space`), with stance-dependent recoil, sway, and enemy accuracy penalties.
- **Multi-State Enemy AI** — Patrols, riflemen, tower snipers (with optic glint), and armored commanders react to line-of-sight, weapon sound radii, and ally alerts across `patrol`, `suspicious`, `search`, `combat`, `cover`, and `flank` states.
- **Full Tactical HUD** — Player-centered rotating minimap rendered from live map geometry, top compass strip with objective bearings, directional damage arcs, hit markers, and persistent settings and high scores in `localStorage`.

---

## Arsenal

Switch weapons anytime with `1–5` or the HUD weapon strip.

| Slot | Weapon | Role | Mag / Reserve | Notable Traits |
| :---: | :--- | :--- | :---: | :--- |
| **1** | **M42 Vesper .338** | Long-Range Bolt Action | `5 / 25` | `4x / 8x / 12x` mil-dot scope, `2.5x` headshot multiplier, `420m` range |
| **2** | **Kestrel-17 Carbine** | Tactical Select-Fire | `28 / 112` | Full-auto rifle, `2x` optic, balanced mid-range engagements |
| **3** | **Sable-9S Sidearm** | Suppressed Backup | `12 / 48` | Suppressed (`24m` sound radius), `2.3x` headshot multiplier, ideal for stealth |
| **4** | **Kodiak Field Blade** | Silent Close Quarters | Melee | Ultra-quiet (`5m` sound radius), fast lethal close-range strikes |
| **5** | **M84 Frag Charge** | Area Denial Explosive | `3` | Quick-throw with `G`, `9m` radial blast falloff |

---

## Environments

| Map | Location | Time & Weather | Base Wind | Battlefield Profile |
| :--- | :--- | :--- | :---: | :--- |
| **Ruined City** | Sector 04 — Old Foundry | Late Afternoon · Dry Dust Haze | `4.5 m/s` | Fractured concrete towers, enterable tenement shells, armored wrecks, and long boulevard sightlines |
| **Forest Base** | Outpost Kestrel — Pine Valley | Early Morning · Overcast Mist | `3.2 m/s` | Timber barracks, elevated watchtowers, sandbagged checkpoints, and dense conifer ridgelines |
| **Snowy Mountains** | Ridge 12 — Boreal Pass | Midday Sun · Light Snowfall | `7.4 m/s` | Alpine radar bunkers, rocky crags, strong crosswinds, and high-visibility glacial approaches |

---

## Mission Types & Difficulty

### Operations

| Mode | Objective |
| :--- | :--- |
| **Eliminate Target** | Locate and neutralize the armored high-value field commander and escort snipers guarding the compound |
| **Protect Ally** | Hold overwatch and defend the pinned field medic against converging enemy squads until extraction |
| **Stealth Infiltration** | Clear all outpost guards undetected using suppressed fire and melee without triggering an alarm |
| **Survival Waves** | Repel 3 escalating hostile waves of rifle squads, flankers, and tower snipers |

### Difficulty Tiers

| Tier | Score Multiplier | Profile |
| :--- | :---: | :--- |
| **Recruit** | `1.0x` | Forgiving enemy reaction windows and lighter crosswind drift (`0.55x`) |
| **Marksman** | `1.5x` | Balanced enemy timing, realistic ballistics, and full wind (`1.0x`) |
| **Veteran** | `2.2x` | Fast flanking AI, sharp snipers, heightened hearing, and demanding crosswinds (`1.35x`) |

---

## Controls

| Action | Input |
| :--- | :--- |
| **Move** | `W` `A` `S` `D` |
| **Look / Aim** | Mouse *(Pointer Lock or click-drag)* |
| **Fire / Attack** | `Left Click` |
| **Toggle Scope / ADS** | `Right Click` or `F` |
| **Cycle Scope Zoom (`4x / 8x / 12x`)** | `V` or Mouse Wheel |
| **Sprint / Hold Breath (Scoped)** | `Shift` |
| **Jump / Vault Cover** | `Space` *(also skips Impact Cam)* |
| **Crouch / Tactical Slide (while sprinting)** | `C` |
| **Prone** | `Z` |
| **Lean Left / Right** | `Q` / `E` |
| **Reload** | `R` |
| **Quick-Throw Frag Grenade** | `G` |
| **Select Weapon** | `1`–`5` or HUD Weapon Strip |
| **Mute / Unmute Audio** | `M` |
| **Pause / Resume** | `Esc` or `P` |
| **Quick Deploy (Title Screen)** | `Enter` or `Space` |

> **Tip:** Append `?autostart=1` to the URL to deploy directly into the active mission without stopping at the title screen.

---

## Getting Started

### Prerequisites

- **Node.js 20+** (or **Bun**)

### Installation & Local Development

```bash
# 1. Clone the repository
git clone https://github.com/MukeshAofficial/Grayline-.git
cd Grayline-

# 2. Install dependencies (npm or bun)
npm install
# or: bun install

# 3. Start the development server (runs on http://localhost:3000)
npm run dev
```

### Scripts

| Command | Description |
| :--- | :--- |
| `npm run dev` | Starts the Vite dev server on port `3000` |
| `npm run build` | Builds the production bundle to `dist/` |
| `npm run preview` | Previews the production build locally |
| `npm run lint` | Runs TypeScript type-checking (`tsc --noEmit`) |
| `npx tsx --test src/game/rules.test.ts` | Runs ballistics, collision, LOS, enemy AI, mission, and scoring unit tests |

---

## Architecture & Project Structure

The Three.js WebGL engine (`SniperGameEngine`) runs in an isolated canvas lifecycle with a dedicated dual-camera pass (world scene + first-person weapon viewmodel scene) and streams throttled HUD snapshots to React.

```text
Grayline-/
├── index.html                        # Entry HTML, fonts, and Open Graph metadata
├── package.json                      # Dependencies and scripts
├── tsconfig.json                     # TypeScript configuration
├── vite.config.ts                    # Vite + React + Tailwind v4 setup
└── src/
    ├── App.tsx                       # Phase orchestration, settings persistence & modals
    ├── main.tsx                      # React entry point
    ├── index.css                     # Tailwind v4 & tactical HUD styles
    ├── components/
    │   ├── TitleMenu.tsx             # Live flyover title overlay & primary deployment menu
    │   ├── HudOverlay.tsx            # Mil-dot scope, minimap, compass, health, ammo & bullet cam UI
    │   ├── MissionSelectModal.tsx    # Map, mission type, and difficulty selector
    │   ├── SettingsModal.tsx         # Mouse/ADS sensitivity, graphics, volume & bullet cam toggles
    │   └── StatusModal.tsx           # Pause menu and post-mission Victory / Defeat debrief
    └── game/
        ├── engine.ts                 # Main Three.js loop, FPS controller, AI execution & bullet cam
        ├── rules.ts                  # Pure ballistics, crosswind, AABB collision, LOS, AI & scoring
        ├── maps.ts                   # Procedural terrain, sky dome, weather particles & level layouts
        ├── models.ts                 # Procedural weapon viewmodels, soldier rigs & cover structures
        ├── textures.ts               # Canvas-generated concrete, brick, terrain, metal & FX textures
        ├── audio.ts                  # Web Audio API weapon SFX, wind ambience & tactical drone
        ├── types.ts                  # Weapon specs, map configs, mission rules & HUD snapshots
        └── rules.test.ts             # Node unit test suite covering core tactical mechanics
```

---

## Tech Stack

- **3D Rendering:** Three.js (`WebGL2`, dual world/viewmodel cameras, `RoomEnvironment` reflections, custom GLSL sky dome, `FogExp2`, shadow maps, automatic software-WebGL fallback)
- **UI & State:** React 19, TypeScript, Tailwind CSS v4, Lucide React
- **Audio:** Native Web Audio API procedural sound engine
- **Build & Testing:** Vite 8, `tsx`, `node:test`

---

## Contributing

Contributions, bug reports, and ideas (new maps, additional rifles/optics, custom wind presets, or mission challenges) are welcome! Feel free to open an issue or submit a pull request.
