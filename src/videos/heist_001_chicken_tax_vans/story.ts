import { DOCK_Y, LOC, SHOTS, shotAt, SHADES_UP_AT, SLAM_PANEL, SLAM_LEDGER, type V3 } from "./layout";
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
  pile = aim("PILE", 1.6),
  gate = aim("CUSTOMS", 1.4),
  desk = aim("DESK", 1.1);
const CAMS: Block[] = [
  [hero, hero, [-4, 2, -12], [-3, 1.6, -11], 32, 0, 36],
  [aim("SHIP", 4, 8), ramp, [-13, 10, 56], [-12, 10, 55], 48, -4, 40],
  [ramp, hero, [-34, 12, -6], [-32, 11, -7], 47, 0, 40],
  [hero, hero, [-2, 0.6, -6], [-1.5, 0.5, -5.5], 36, 4, 24],
  [aim("YARD", 0), aim("YARD", 0), [4, 23, -44], [6, 32, -48], 48, 0, 40],
  [pile, pile, [1.4, 4, -7], [1.4, 2, -6], 35, 0, 32],
  [pile, pile, [-2, 1, -8], [-1, 1, -8], 40, 0, 24],
  [pile, pile, [-1, 1, -8], [-0.5, 0.8, -7], 38, -4, 30],
  [pile, pile, [-0.5, 0.8, -7], [0, 0.6, -6.6], 39, 0, 24],
  [aim("CUSTOMS", 1.4, -6), gate, [-5, 4, -22], [-4, 4, -22], 45, 0, 40],
  [gate, gate, [-3, 1, -9], [-2, 1, -8.5], 40, 0, 30],
  [desk, desk, [-2.3, 2, -7], [-1.7, 1.8, -6.8], 38, 4.5, 24],
  [gate, gate, [0, 1, -8], [0, 0.7, -8], 38, 0, 32],
  [pile, pile, [0, 1, -7], [0, 0.8, -6.5], 35, 0, 40],
];
export const FLASH_AT = SHOTS[1].a;
export const XFADE: Record<number, number> = Object.fromEntries(
  SHOTS.slice(2).map((s) => [s.id, s.id >= 13 ? 18 : 10]),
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
  const start = id === 8 ? SHADES_UP_AT() - dur : s.a + (id === 2 ? 4 : 0);
  const local = f - start;
  // Track the ramp road in two legs, braking as the van crosses the shed threshold.
  const u = id === 3 ? (glide(local / 40) + glide((local - 40) / 40)) / 2 : glide(local / dur);
  const look = mix(from, to, u);
  const elapsed = Math.max(0, Math.min(f, s.b) - s.a);
  const drift = Math.min(elapsed, (s.b - s.a) * 0.64);
  let zoom = drift * Math.log(1.0032);
  for (const [a, b] of punches) {
    const span = Math.max(0, Math.min(f, b, s.b) - Math.max(a, s.a));
    const overlap = Math.max(0, Math.min(s.a + drift, b) - Math.max(a, s.a));
    zoom += span * Math.log(1.006) - overlap * Math.log(1.0032);
  }
  const offset = mix(boom, end, u),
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
const blur = [3, 1, 1, 5, 1, 6, 4, 4, 4, 2, 4, 5, 3, 6];
export const dofAt = (f: number): Dof => ({ f: shotAt(f).a, cInf: blur[shotAt(f).id - 1] });
export type Fg = { a: number; b: number; kit: string; pos: V3; s?: number; yaw?: number };
// Frame the prop at the lower side of the portrait crop, planting its base on the dock.
const props: [number, string, number, number][] = [
  [1, "fg_crate", 0.9, -1],
  [4, "fg_cone", 1.2, 1],
  [7, "fg_pallet", 1, -1],
  [10, "fg_bollard", 1.3, 1],
  [12, "fg_crate", 0.7, -1],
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
  const travel = clearance * (c.pos[1] - DOCK_Y) / Math.tan(pitch + Math.atan(aperture * 0.94));
  const lateral = ((side * travel * aperture * 9) / 16) * 0.87;
  const pos: V3 = [
    c.pos[0] + (travel * dx - lateral * dz) / h,
    DOCK_Y,
    c.pos[2] + (travel * dz + lateral * dx) / h,
  ];
  return { a: shot.a, b: shot.b, kit, pos, s };
});
