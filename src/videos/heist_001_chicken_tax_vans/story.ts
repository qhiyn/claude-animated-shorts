import {
  DOCK_Y,
  LOC,
  PILE_TOP_Y,
  PILE_CLEAR,
  inspectVanFrom,
  findWord,
  SHOTS,
  shotAt,
  SHADES_UP_AT,
  SLAM_PANEL,
  SLAM_LEDGER,
  type V3,
} from "./layout";
import { WORDS, wordF } from "./beats";
export { SHOTS, shotAt, TOTAL } from "./layout";
export type { V3, ShotDef, Light } from "./layout";
export type Cam = { pos: V3; look: V3; fov: number; roll: number };
const clamp = (x: number) => Math.max(0, Math.min(1, x));
const glide = (x: number) => {
  const t = clamp(x);
  return t * t * t * (10 + t * (-15 + 6 * t));
};
const add = (a: V3, b: V3): V3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const mix = (a: V3, b: V3, t: number): V3 => a.map((v, i) => v + (b[i] - v) * t) as V3;

// Start/end aim at subject height, boom offsets measured from the interpolated aim.
type Block = [V3, V3, V3, V3, number, number, number];
const aim = (where: keyof typeof LOC, y: number, x = 0): V3 => add(LOC[where], [x, y, 0]);
const hero = aim("HERO_VAN", 1.25),
  ramp = aim("RAMP", 1),
  booth = add(LOC.CUSTOMS, [-0.5, 1.2, -1.4]),
  desk = add(LOC.DESK, [-0.45, 1.05, -0.05]);
const bayAction = add(LOC.HERO_VAN, [-1.18, 1.05, -2]);
const panelAction = add(LOC.HERO_VAN, [-0.78, 1.35, -0.85]);
const yardReveal = mix(LOC.YARD, LOC.PILE, 0.32);
const sadSeat = add(LOC.PILE, [0.43, 1.08, -0.97]);
// The cast stands just outside the pile clearance on the camera side.
const brock = add(LOC.PILE, [-0.025, 1.38, -PILE_CLEAR - 0.17]);
const pileMedium = mix(add(LOC.PILE, [0, 1.1, -0.15]), add(brock, [0, -0.28, 0]), 0.5);
const inspectWindow = add(LOC.INSPECT_VAN, [-0.35, 1.45, -1.25]);
const officer = add(LOC.INSPECT_VAN, [0.3, 1.28, -1.45]);
const clipboard = add(officer, [-0.32, -0.13, 0]);
const backSeat = findWord("back", 0, 10);
const passenger = findWord("passenger", 0, 10);
const flashback = aim("FLASHBACK", 1.4);
const chicken: V3 = [LOC.PILE[0], PILE_TOP_Y + 0.3, LOC.PILE[2]];
const CAMS: Block[] = [
  [hero, hero, [-4, 2, -12], [-3, 1.6, -11], 32, 0, 36],
  [aim("SHIP", 4, 8), ramp, [-13, 10, 56], [-12, 10, 55], 48, -4, 40],
  [bayAction, bayAction, [-4.7, 3.8, -17], [-1.7, 1.6, -10], 52, 0, 40],
  [panelAction, panelAction, [-0.55, 0.7, -6.9], [-0.4, 0.55, -6.35], 50, 4, 24],
  [yardReveal, yardReveal, [48, 30, -10], [56, 40, -12], 49, 0, 40],
  [sadSeat, sadSeat, [0.15, 0.7, -3.25], [0.05, 0.45, -2.8], 33, 0, 32],
  [pileMedium, pileMedium, [0.35, 1.05, -10.4], [0.15, 1.0, -10.1], 53, 0, 24],
  [pileMedium, pileMedium, [0.15, 1.0, -10.1], [0.15, 0.95, -9.8], 53, -4, 30],
  [brock, brock, [0.2, 1.0, -6.9], [0.12, 0.9, -6.2], 40, 0, 30],
  [inspectWindow, officer, [-1.9, 1, -6.8], [-1.25, 0.8, -5.6], 43, 0, 34],
  [booth, booth, [2.9, 0.55, -5.9], [2.75, 0.5, -5.5], 40, 0, 30],
  [desk, desk, [-0.3, 1.9, -9], [-0.15, 1.65, -8.75], 49, 2, 24],
  [flashback, flashback, [0, 0.08, -8.8], [0, 0.02, -8.5], 40, 0, 32],
  [chicken, chicken, [0.14, 0.95, -4.1], [0.05, 0.8, -3.8], 35, 0, 40],
];
export const FLASH_AT = SHOTS[1].a;
export const XFADE: Record<number, number> = Object.fromEntries(
  // Expose most of the eight-frame shades lift, which starts two frames before beat 9.
  SHOTS.slice(2).map((s) => [s.id, s.id >= 13 ? 18 : s.id === 9 ? 4 : 10]),
);
export const layersAt = (f: number) => {
  const s = shotAt(f),
    u = (f - s.a) / (XFADE[s.id] || 1);
  if (XFADE[s.id] && u < 1)
    return [
      { id: s.id - 1, alpha: 1 },
      { id: s.id, alpha: glide(u) },
    ];
  return [{ id: s.id, alpha: 1 }];
};
const KICKS = [SLAM_PANEL(), SLAM_LEDGER()];
export const kickAt = (t: number) =>
  KICKS.reduce((a, start) => {
    const n = Math.floor(t * 30 + 1e-6) - start;
    return a + (n >= 0 && n < 7 ? (n % 2 ? -1 : 1) * (1 - n / 7) ** 1.5 : 0);
  }, 0);
const punches = [
  [11, 11],
  [130, 133],
  [168, 168],
  [216, 216],
].map(([a, b]) => [wordF(a), WORDS[b].fe]);
export const camAt = (id: number, f: number): Cam => {
  const s = SHOTS[id - 1],
    [from, to, boom, end, fov, roll, dur] = CAMS[id - 1];
  const start =
    id === 8
      ? SHADES_UP_AT() - dur
      : id === 10
        ? Math.max(inspectVanFrom(), backSeat - dur)
        : s.a + (id === 2 ? 4 : 0);
  const local = f - start;
  // The bay dolly settles in two parts, leaving room for Brock and the seat-lift.
  const u = id === 3 ? (glide(local / dur) + glide((local - 20) / dur)) / 2 : glide(local / dur);
  const stamp = id === 10 ? glide((f - passenger + 14) / 24) : 0;
  const look = mix(mix(from, to, u), clipboard, stamp);
  const elapsed = Math.max(0, Math.min(f, s.b) - s.a);
  const drift = Math.min(elapsed, (s.b - s.a) * 0.64);
  let zoom = drift * Math.log(1.0032);
  for (const [a, b] of punches) {
    const span = Math.max(0, Math.min(f, b, s.b) - Math.max(a, s.a));
    const overlap = Math.max(0, Math.min(s.a + drift, b) - Math.max(a, s.a));
    zoom += span * Math.log(1.006) - overlap * Math.log(1.0032);
  }
  const offset = mix(mix(boom, end, u), [-0.85, 0.65, -4.5], stamp),
    pos = add(look, offset.map((v) => v * Math.exp(-zoom)) as V3);
  const k = kickAt(f / 30);
  return {
    look: add(look, [k * Math.hypot(...offset) * 0.0015, 0, 0]),
    pos,
    fov,
    roll: (roll * u * Math.PI) / 180 + k * 0.004,
  };
};
export type Dof = { f: number; cInf: number; focus?: (f: number) => V3 };
const blur = [16, 0, 0, 13, 0, 13, 11, 11, 11, 0, 11, 11, 3, 13];
const brockEyes = add(brock, [0, 0.27, 0]);
const focusByShot: Partial<Record<number, V3>> = {
  1: add(LOC.HERO_VAN, [-1.29, 1.62, -4.55]),
  4: panelAction,
  6: sadSeat,
  7: brockEyes,
  8: brockEyes,
  9: brockEyes,
  10: add(officer, [0, 0.34, 0]),
  11: add(booth, [0, 0.42, 0]),
  12: add(desk, [0, 0.52, 0]),
  13: flashback,
  14: add(chicken, [0, 0.15, 0]),
};
export const dofAt = (f: number, id = shotAt(f).id): Dof => {
  const focus = focusByShot[id];
  return { f: SHOTS[id - 1].a, cInf: blur[id - 1], focus: focus ? () => focus : undefined };
};
export type Fg = { a: number; b: number; kit: string; pos: V3; s?: number; yaw?: number };
// Frame the prop at the lower side of the portrait crop, planting its base on the dock.
const props: [number, string, number, number][] = [
  [1, "fg_crate", 0.9, -1],
  [4, "fg_cone", 1.2, 1],
];
export const FOREGROUND: Fg[] = props.map(([id, kit, s, side]) => {
  const shot = SHOTS[id - 1],
    c = camAt(id, (shot.a + shot.b) / 2);
  const dx = c.look[0] - c.pos[0],
    dz = c.look[2] - c.pos[2],
    h = Math.hypot(dx, dz);
  const pitch = Math.atan2(c.pos[1] - c.look[1], h),
    aperture = Math.tan((c.fov * Math.PI) / 360);
  const clearance = id === 4 ? 0.78 : 1; // Keep the cone outside the van side panel.
  const travel = (clearance * (c.pos[1] - DOCK_Y)) / Math.tan(pitch + Math.atan(aperture * 0.94));
  const lateral = ((side * travel * aperture * 9) / 16) * 0.87;
  const pos: V3 = [
    c.pos[0] + (travel * dx - lateral * dz) / h,
    DOCK_Y,
    c.pos[2] + (travel * dz + lateral * dx) / h,
  ];
  return { a: shot.a, b: shot.b, kit, pos, s };
});
