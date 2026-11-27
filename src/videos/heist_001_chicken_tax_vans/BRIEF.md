# heist_001 build brief (round 1: complete blockout of all 14 beats)

Short: "The Seats Nobody Sat In" (Ford chicken-tax vans). 63.4 s, 1902 frames at 30 fps, 1080x1920 (client chose the 3.43 w/s voice: clearer).
Read first: AGENTS.md (studio rules + measured look), SCRIPT.md (narration + "on screen" column), layout.ts (THE CONTRACT),
beats.ts (generated word/beat timings; never edit), SKILL.md (pipeline, look targets, gotchas).
Voice: shorts/heist_001_chicken_tax_vans/voice/voice.wav (listen-free timing: words_frames.json).

## How we work
- Main code: src/videos/heist_001_chicken_tax_vans/ (copied from the bridge template, so it still draws the bridge story).
- Each box has its own sandbox copy src/videos/heist_001_chicken_tax_vans_<box>/ and entry src/sandboxes/h001_<box>/index.tsx.
- Only your OWNED files are merged. You MAY edit other files inside YOUR sandbox (stubs, test cameras, test casts) so it
  compiles and renders; those edits are thrown away at merge, so nothing you need may live there.
- Build to the names and types in layout.ts. If the contract is missing something you need, ask the coordinator
  (do not invent a parallel contract). layout.ts and beats.ts are coordinator-owned: never edit them in main.
- The bridge story must disappear from your files: no soldiers, no bridge, no river town, no march.
- Stills (mid-frame of each beat):
  COMP=heist-001-chicken-tax-vans BRIDGE_ENTRY=src/sandboxes/h001_<box>/index.tsx npm run stills -- out/heist_001/<box>/s_ 69,233,387,490,592,704,814,922,1054,1184,1288,1468,1683,1837 0.5
- `npm run typecheck` must pass. No git commits. Disk is tight: run `npm run clean-tmp` when you finish.

## Ownership for this short
| box | owner | merged files |
|---|---|---|
| world | Gemimi | world.ts, lights.ts, shade.ts, grade.ts |
| mat | Qiqi | build.ts, paint.ts, public/heist_001/** (new assets) |
| char | Lychee | toon.ts, cast.ts, cardshade.ts |
| cam + post | Lynee | story.ts, Bridge.tsx, ink.ts, lensblur.ts |
| coordinator | Claude | layout.ts, beats.ts, SCRIPT.md, metadata.json, Root.tsx, audio |

## Cross-box interfaces (keep these exact shapes)
- build.ts: `export const KIT_FILES: string[]` (GLB paths relative to public/, loaded by world.ts) and
  `export const buildPort = (kit: Kit): PortSet` (PortSet/VanHandle from layout.ts). Kit = Record<name, THREE.Object3D>.
- paint.ts: textures the world needs (water, sky clouds) keep their current export names or get new ones the world
  owner is told about.
- world.ts: `loadKit()` loads KIT_FILES; `World` class as today (`new World(kit)`, `update(id, f, cam, scene)` returns the
  look target). It calls buildPort once and each frame applies heroVanAt / rampVanAt / pileCount / barrierAt (layout.ts),
  places cast via `stage(id, f, cam)` from cast.ts, and sets the light per shot (layout SHOTS[].light).
- cast.ts: `export const stage = (id: number, f: number, cam: CamInfo): Stage` (absolute frame f). Stage/CamInfo as today.
- story.ts: re-export `SHOTS`, `shotAt`, `TOTAL` from layout.ts; export `camAt(id, f)`, `dofAt(f)`, `layersAt(f)`,
  `XFADE`, `FLASH_AT`, `kickAt(t)`, `FOREGROUND` with today's shapes. Bridge.tsx exports `BridgeShort` and `BRIDGE_FRAMES`
  (= TOTAL) so Root.tsx keeps working.

## Look rules that matter most here
Measured style (AGENTS.md / SKILL.md): black ink on 3D edges, painted textures with dark seams, saturated colour,
violet-blue shadows, no pure black; day for beats 1-6, golden 7-8, NIGHT from "You" of "You see" (frame NIGHT_AT()) to the
end. Camera moves in ~65% of frames, glides 18-40 f, push-in on holds, 0-1 hard cuts. 2D cards for characters and fx.
No logos or readable brands anywhere. On-screen text only where the script needs it (price tags "25%" / "2.5%",
a "PASSENGER" stamp): big, simple, few.

## Report (reply when done)
Files changed (owned vs sandbox-only), the 14 stills path, what is placeholder, and anything in the contract you need changed.
