// CONTRACT for heist_001 (coordinator-owned). Every box builds to these names and positions.
// Changing anything here means telling every owner that reads it. Units: metres, y up. 30 fps.
// Timing comes from beats.ts (generated from the voice); never hard-code frames elsewhere.
import { BEATS, TOTAL, findWord, wordF } from "./beats";
export { TOTAL, BEATS, findWord, wordF };

export type V3 = [number, number, number];
/** "flashback" = beat 13 (1964): warm sepia light + grade, made by the world box */
export type Light = "day" | "golden" | "night" | "flashback";

// ---------------- the set: one connected harbour, so the camera can TRAVEL between places ----------------
// Water is y = 0 for z < -6. The dock (concrete quay) is a slab at y = DOCK_Y covering z >= -6.
// Everything below sits on the quay unless noted. +x runs from the ship ramp toward the customs gate.
export const DOCK_Y = 2.0;
export const LOC = {
  /** cargo (ro-ro) ship moored along the quay, hull centre; ~70 m long along x, stern ramp down to the quay at RAMP */
  SHIP: [-10, 0, -18] as V3,
  /** foot of the ship's stern ramp on the quay; vans roll off here heading +z */
  RAMP: [8, DOCK_Y, -5] as V3,
  /** open-sided processing shed where seats come out: centre of its floor; doors face -x (toward the ramp road) */
  BAY: [34, DOCK_Y, 8] as V3,
  /** the one "hero" van being stripped in the bay (side door toward the camera side -z) */
  HERO_VAN: [32, DOCK_Y, 8] as V3,
  /** parking yard of identical white vans: grid centre; rows along x, 10 cols x 6 rows, 2.6 m x 6 m pitch */
  YARD: [-30, DOCK_Y, 26] as V3,
  /** the pile of removed rear seats (grows over beats 3-6); Brock leans on it in beats 7-8 */
  PILE: [-4, DOCK_Y, 16] as V3,
  /** customs gate: booth + barrier arm on the exit road; officer stands at the booth */
  CUSTOMS: [62, DOCK_Y, 20] as V3,
  /** small customs office desk (inside/next to the booth) for the settlement beat */
  DESK: [66, DOCK_Y, 24] as V3,
  /** the van the officer inspects in beats 10-11 (world parks ramp van vans[1] here from beat 10, nose toward +x) */
  INSPECT_VAN: [57.5, DOCK_Y, 19.8] as V3,
  /** beat 13 1964 flashback: an EMPTY, isolated spot far from the harbour set (nothing else may be built near it);
   *  cast puts the sepia card here, world gives it a plain warm backdrop, cam frames it. */
  FLASHBACK: [400, DOCK_Y, 400] as V3,
} as const;

// ---------------- seat pile envelope (mat builds inside it; char and cam build around it) ----------------
/** the pile is a heap of 40 bench seats inside a circle of PILE_R around LOC.PILE, never taller than PILE_TOP_Y.
 *  The top must have a roughly flat seat cushion at PILE_TOP_Y right over LOC.PILE for the beat-14 chicken. */
export const PILE_R = 1.8;
export const PILE_TOP_Y = DOCK_Y + 1.6;
/** anything that must stay visible next to the pile (Brock in beats 7-9) stands at least this far from LOC.PILE, camera side */
export const PILE_CLEAR = PILE_R + 0.6;

// ---------------- props/handles the world must expose (mat box builds them, world/cast animate them) ----------------
// build.ts (mat box) exports  buildPort(kit: Kit): PortSet.  world.ts (world box) calls it once, adds set.root to the
// scene, and every frame applies vanState / pileCount / barrierAt below to the handles. cast.ts never touches them.
// Vans are GENERIC small white cargo vans (no logos, no badges, no readable brand anywhere).
import type * as THREE from "three";
export type VanHandle = {
  root: THREE.Object3D;
  setRearSeat(on: boolean): void;
  setBelts(on: boolean): void;
  /** 0 = glass rear windows, 1 = metal panels fully on (in between = panel sliding in) */
  setPanels(k: number): void;
  /** 0 = closed, 1 = side door fully open */
  setDoorOpen(k: number): void;
};
export type PortSet = {
  /** everything static: quay slab, water edge, bollards, cranes, containers, shed (BAY), booth + barrier post, desk */
  root: THREE.Group;
  /** the ro-ro ship incl. open stern ramp */
  ship: THREE.Object3D;
  /** [0] = HERO_VAN, [1..3] = ramp vans that drive off the ship, [4..] = YARD grid (60) */
  vans: VanHandle[];
  /** seat pile at LOC.PILE: setCount(0..40) */
  pile: { root: THREE.Object3D; setCount(n: number): void };
  /** customs barrier arm; setOpen(0..1) */
  barrier: { root: THREE.Object3D; setOpen(k: number): void };
};

/** the hero van's state at frame f (seat comes out in beat 3, belts + panels in beat 4) */
export const heroVanAt = (f: number) => {
  const s3 = SHOTS[2], s4 = SHOTS[3];
  const u = (a: number, b: number) => Math.max(0, Math.min(1, (f - a) / (b - a)));
  return {
    door: f < s3.a ? u(0, 20) : 1,
    seat: f < s3.a + (s3.b - s3.a) * 0.5,
    belts: f < s4.a + (s4.b - s4.a) * 0.35,
    panels: u(SLAM_PANEL() - 4, SLAM_PANEL()), // fully shut exactly on the audio slam ("metal")
  };
};
/** ramp van i (1..3) progress 0..1 down the ship ramp onto the quay during beat 2 (staggered) */
export const rampVanAt = (i: number, f: number) => {
  const s = SHOTS[1], d = (s.b - s.a) * 0.5, a = s.a + (i - 1) * d * 0.35;
  return Math.max(0, Math.min(1, (f - a) / d));
};
/** customs barrier: lifts as the inspected van is waved through near the end of beat 10 */
export const barrierAt = (f: number) => { const s = SHOTS[9]; return Math.max(0, Math.min(1, (f - (s.b - 24)) / 12)); };

// ---------------- shots: one per script beat (see SCRIPT.md "on screen"), frames from BEATS ----------------
export type Who = "brock" | "workers" | "officer" | "chicken" | "chicken1964";
export type ShotDef = { id: number; a: number; b: number; light: Light; loc: keyof typeof LOC; cast: Who[]; note: string };
const NOTE: Record<number, [keyof typeof LOC, Who[], string]> = {
  1: ["HERO_VAN", ["brock", "workers"], "Hook: worker unbolts a seat through the hero van's side door; Brock foreground, smirk, shades down. Slow push-in."],
  2: ["SHIP", ["workers"], "Setting: camera glides along the hull to the stern ramp; white vans roll off onto the quay."],
  3: ["BAY", ["brock", "workers"], "Esc 1: follow a van into the bay; a worker lifts the rear seat out; Brock nods."],
  4: ["HERO_VAN", ["workers"], "Esc 2: close on the van: belts snipped, a metal panel slaps over a rear window (impact kick)."],
  5: ["YARD", [], "Esc 3: crane-up reveal of the yard full of identical vans; the seat pile beside it, growing."],
  6: ["PILE", [], "Joke: close-up of one seat on the pile, a tiny sad-face fx card."],
  7: ["PILE", ["brock"], "Allegation: Brock leans on the pile, laughs. Golden light."],
  8: ["PILE", ["brock"], "Mystery: Brock stern to camera, push-in, light drops toward dusk."],
  9: ["PILE", ["brock"], "YOU SEE (night starts on 'You'): Brock pushes the aviators up (shock); fx price tags 25% / 2.5% swing in."],
  10: ["INSPECT_VAN", ["officer"], "Mechanism: officer peeks into a van's back seat with a clipboard; fx stamp on the clipboard."],
  11: ["CUSTOMS", ["brock"], "Analogy: Brock card swaps suit -> pajamas."],
  12: ["DESK", ["brock", "officer"], "Consequence: ledger slam (kick), a stack of cash slides across the desk; Brock nervous."],
  13: ["FLASHBACK", ["chicken1964"], "Payoff: 1964 flashback card at LOC.FLASHBACK: a chicken in a crate behind a customs line (crossfade in and out)."],
  14: ["PILE", ["chicken"], "Twist: slow push-in on a single chicken standing on the seat pile; cut to black on the last word 'chicken'."],
};
export const SHOTS: ShotDef[] = BEATS.map((b) => ({ id: b.id, a: b.a, b: b.b, light: b.id === 13 ? "flashback" : b.light, loc: NOTE[b.id][0], cast: NOTE[b.id][1], note: NOTE[b.id][2] }));
export const shotAt = (f: number) => SHOTS.find((s) => f >= s.a && f < s.b) ?? SHOTS[SHOTS.length - 1];

// ---------------- story state (any box may read; only the coordinator edits) ----------------
/** seats on the pile at frame f: 0 before beat 3, grows to 40 by the end of beat 5, then stays */
export const pileCount = (f: number) => {
  const a = SHOTS[2].a, b = SHOTS[4].b;
  return f < a ? 0 : Math.min(40, Math.round((40 * (f - a)) / (b - a)));
};
/** Brock's aviators: 0 down .. 1 up; the push starts 2 f before "You" and takes 8 f (cast.ts brockShades) */
export const SHADES_UP_AT = () => findWord("You", 0, 9) - 2;
/** the night grade starts exactly on "You" of "You see" */
export const NIGHT_AT = () => findWord("You", 0, 9);

// ---------------- sync points shared with the audio mix (shorts/<id>/audio/cues.md) ----------------
/** metal panel slams over the rear window (beat 4): camera kick + panel snap + SFX slam all on this frame */
export const SLAM_PANEL = () => findWord("metal", 0, 4);
/** ledger slam on the desk (beat 12): camera kick + ledger fx + SFX slam all on this frame */
export const SLAM_LEDGER = () => findWord("manipulation", 0, 12);
/** the lone chicken cluck after the last word; picture holds until TOTAL */
export const CLUCK_AT = () => WORDS_END() + 1;
const WORDS_END = () => BEATS[BEATS.length - 1].b - 8;

/** vans[1] is parked at LOC.INSPECT_VAN (nose +x, rear seat IN) from the start of beat 10 to the end; before that it is a ramp van */
export const inspectVanFrom = () => SHOTS[9].a;
