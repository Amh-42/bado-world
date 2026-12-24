# bado.world — Phase 1 demo

A browser-based 2.5D virtual-office prototype: walk between **3 indoor rooms**
and **3 connected outdoor areas**, purely client-side, zero backend. This is
Phase 1 ("Proof of Concept") of the plan in
`Bado.world - Technical Specification & Implementation Plan.md` — the goal is
a shareable, free-to-host demo, not the full multiplayer product.

## What's in the demo

| Indoor room | Outdoor area (paired 1:1) |
|---|---|
| The Lobby | Courtyard |
| Focus Booth | Garden Path |
| Team Pod | Plaza |

Walk through a room's door to step outside into its paired outdoor area, and
back through that area's door to return. The three outdoor areas also connect
to each other left-to-right (Courtyard ↔ Garden Path ↔ Plaza) by walking off
the edge of the screen, so the six scenes form one small connected world.

Interactive hotspots (per spec §4.3): stand next to the whiteboards in the
Team Pod or the desk in the Focus Booth and press **E**.

**Controls:** WASD or Arrow keys to move, E to interact.

## Stack

- **Phaser 3** (canvas/WebGL renderer, arcade physics, scene manager)
- **Vite + TypeScript**, no framework — matches the spec's "ultra-lightweight
  footprint" requirement in §2.
- **No tileset assets to download.** Every tile and the player sprite are
  drawn procedurally at boot time in `src/textures.ts` with Phaser's
  `Graphics` API. This keeps the repo tiny and the demo deployable in minutes;
  swap in a real Tiled/Kenney tileset later without touching scene logic
  (see "Next steps" below).
- No networking, audio, or persistence yet — those are Phases 2–5 in the
  spec (Colyseus/WebSockets, LiveKit/Daily.co proximity audio, Postgres/Redis).

## Project layout

```
src/
  constants.ts     tile size, movement speed, brand color palette
  textures.ts       procedural sprite/tile generation (no asset downloads)
  maps.ts           ASCII tilemap builders for rooms and outdoor strips
  world.ts          the 6 scene definitions + how their doors/edges link
  scenes/
    BootScene.ts    generates textures once, boots into the Lobby
    UIScene.ts      persistent HUD (location label, controls hint)
    TileScene.ts    one reusable scene class driven by world.ts data —
                    movement, collision, door transitions, hotspots
```

Adding a 4th room/area is a `world.ts` + `maps.ts` change only; no new scene
class is needed.

## Run it locally

```bash
npm install
npm run dev
```

Open the printed `localhost` URL.

## Build & deploy (Vercel — free)

```bash
npm run build        # outputs static site to dist/
vercel deploy --prod # or: connect the GitHub repo in the Vercel dashboard
```

`vercel.json` already points Vercel at `npm run build` / `dist/`. Once it's
live, bado.world's DNS can be pointed at the Vercel deployment (Vercel →
Project → Settings → Domains) whenever you're ready to go past the demo
subdomain — that's the "custom domain binding" step from Phase 5 of the spec,
pulled forward because the domain is already owned.

## Next steps toward the full spec

1. Replace procedural tiles with a Tiled-exported tileset (Kenney.nl CC0 office
   pack) — only `textures.ts` and the tile→texture map in `TileScene.ts` change.
2. Phase 2: add a Colyseus/WebSocket room so a second browser tab shows up as
   a second avatar in the same scene.
3. Phase 3: LiveKit/Daily.co proximity audio using the same tile-distance
   falloff described in spec §4.2.

## Capacity lab (`/lab`)

A separate, sign-in-free page showing live movement, proximity voice and a bot
load panel. The demo above is unchanged.

```bash
npm run dev    # then open http://localhost:5173/lab.html
npm test       # needs Node 22.18+ (runs the TypeScript tests directly)
```

- `src/lab/sim.ts`: authoritative world at 15 ticks a second. Clients send a
  direction only. Each client receives entities within 8 tiles and only the
  voices it is allowed to hear; a closed door stops voice data at the server.
- **Simulated:** the server is a `SharedWorker` in your browser (tabs of the same
  browser share one world), voice is a volume number shown as a bar, and bots are
  synthetic. No WebRTC, SFU, network server or database.

To record: walk to the meeting room door and watch the bars rise. With nobody
inside, a scripted host closes and opens the door every 12 seconds. Walk in and
press E to control it yourself. Then press **Spawn 200**.
