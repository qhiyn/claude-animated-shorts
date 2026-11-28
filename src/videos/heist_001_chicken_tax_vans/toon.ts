// Our own flat 2D cartoon cast (heist_001: Brock, dock workers, customs officer, chickens) + 2D effects, drawn on a canvas.
// Construction v2 (characters.md, our own cast): superellipse heads (pointed crown 1.75 / full jaw 2.3, chin taper,
// seeded side bulge + tilt), bean torsos, single-stroke limbs with ink-dot hands, a thick-thin plum outline weighted
// away from the light, soft painted crescents, deadpan lidded eyes, no blush, no catchlights.
// Design space 600 x 1000 units (soles at y = 975); the canvas transform scales it.
export const INK = "#241726";
export const SKIN = "#ffe2c2";
const WHITE = "#ffffff";
const MOUTH = "#5a1e28";
const TONGUE = "#e86e78";
type C3 = [number, number, number];
const SH_SKIN: C3 = [0.96, 0.86, 0.84]; // measured shadow/lit ratio on skin heads
const SH_CLOTH: C3 = [0.64, 0.66, 0.74]; // torsos: lit side -> far side ~0.65
const SH_FELT: C3 = [0.62, 0.62, 0.7];

export type Build = "adult" | "stout" | "kid" | "bro";
export type Outfit = {
  jacket: string; pants: string; boots: string; hat?: string | null; belt?: string | null; buttons?: string; rifle?: boolean;
  sash?: string; sword?: boolean; moustache?: string; skin?: string; head?: number; cap?: string; hair?: string; dress?: string;
  build?: Build;
  /** Brock kit: quilted puffer vest (colour = jacket) over a shirt with pushed-up sleeves, long power tie, aviators */
  vest?: boolean; shirt?: string; tie?: string; aviators?: boolean;
  /** fixed head h/w (overrides the per-seed spread) */
  headHW?: number;
  /** dock worker: hi-vis vest colour (reflective stripes, open front) over the jacket (= work shirt) */
  hivis?: string;
  /** pajamas (Brock's analogy gag): stripe colour; jacket = base fabric, same body + arms rig as the vest kit */
  pj?: string;
  /** uniform chest badge (customs) */
  badge?: boolean;
};
type P2 = [number, number];

const rad = (d: number) => (d * Math.PI) / 180;
const clamp = (x: number, a: number, b: number) => Math.max(a, Math.min(b, x));
export const mul = (c: string, m: C3) => {
  const n = parseInt(c.slice(1), 16);
  const ch = (v: number, k: number) => Math.min(255, Math.round(v * k)).toString(16).padStart(2, "0");
  return `#${ch((n >> 16) & 255, m[0])}${ch((n >> 8) & 255, m[1])}${ch(n & 255, m[2])}`;
};
export const shade = (c: string, k: number) => mul(c, [k, k, k]);
export const mix = (a: string, b: string, t: number) => {
  const A = parseInt(a.slice(1), 16), B = parseInt(b.slice(1), 16);
  const ch = (s: number) => Math.round(((A >> s) & 255) * (1 - t) + ((B >> s) & 255) * t).toString(16).padStart(2, "0");
  return `#${ch(16)}${ch(8)}${ch(0)}`;
};
/** deterministic per-character random in [0, 1) */
const rnd = (seed: number, k: number) => { const x = Math.sin(seed * 127.1 + k * 311.7) * 43758.5453; return x - Math.floor(x); };
const rotPts = (pts: P2[], a: number, cx: number, cy: number): P2[] =>
  pts.map(([x, y]) => [cx + (x - cx) * Math.cos(a) - (y - cy) * Math.sin(a), cy + (x - cx) * Math.sin(a) + (y - cy) * Math.cos(a)]);
const rotAbout = (q: P2, a: number, c: P2): P2 => rotPts([q], a, c[0], c[1])[0];
const lerp2 = (a: P2, b: P2, t: number): P2 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
/** smooth curve from a through (near) k to b, as a polyline */
const curve = (a: P2, k: P2, b: P2, n = 10): P2[] => {
  const c: P2 = [2 * k[0] - (a[0] + b[0]) / 2, 2 * k[1] - (a[1] + b[1]) / 2], out: P2[] = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n, s = 1 - t;
    out.push([s * s * a[0] + 2 * s * t * c[0] + t * t * b[0], s * s * a[1] + 2 * s * t * c[1] + t * t * b[1]]);
  }
  return out;
};

export const RIFLEMAN: Outfit = { jacket: "#357650", pants: "#3d4440", boots: INK, hat: "shako", belt: "#f1efe6", buttons: "#d9dde0", rifle: true };
export const OFFICER: Outfit = { ...RIFLEMAN, hat: "shako_tall", buttons: "#e8c45a", sash: "#c0353a", sword: true, moustache: "#4a3020", rifle: false, belt: null, build: "stout" };
export const KID: Outfit = { jacket: "#f08a2c", pants: "#3b5b9a", boots: "#f4f1ea", hat: "cap", cap: "#e2453c", build: "kid" };
export const PARENT: Outfit = { jacket: "#7b5ac9", pants: "#3b3f52", boots: "#5a3b2a", hat: "hair", hair: "#5a3b2a" };
export const SKINS = [SKIN, "#f5c9a0", "#ecd0b6", "#c99067"];
/** the studio mascot, Brock Margin (VP of Synergy): adult 3.5 HH on the "bro" build (V torso 0.9 W vs the soldiers' 0.8),
 *  navy puffer vest, white shirt with pushed-up sleeves, oversized red power tie, chinos, dark loafers, slicked hair cap with
 *  a hard side part, gold aviators (FrontOpts.shades: 0 = down over the eyes, 1 = pushed up onto the hair). */
export const BROCK: Outfit = {
  jacket: "#34405E", vest: true, shirt: "#F4F1EA", tie: "#E2452F", pants: "#C8A97A", boots: "#2b211f", hat: "slick", hair: "#3B2A22",
  aviators: true, build: "bro", skin: SKIN, headHW: 0.94,
};
export const BROCK_SEED = 3; // crown 1.82, jaw 2.30, chin taper -0.125, tilt -1 deg
/** Brock in striped pajamas (beat 11 "showing up on Monday in pajamas"): same body, hair, aviators; slippers */
export const PAJAMAS: Outfit = {
  jacket: "#AFCBEA", pj: "#4F74B3", pants: "#AFCBEA", boots: "#7A4B3A", hat: "slick", hair: "#3B2A22",
  aviators: true, build: "bro", skin: SKIN, headHW: 0.94,
};
/** dock workers: work shirt + hi-vis vest, work trousers, boots, hard hat (gloves = the ink-dot hands) */
export const WORKERS: Outfit[] = [
  { jacket: "#4A6FA5", hivis: "#F2C230", pants: "#3E4656", boots: "#4A3426", hat: "hardhat", cap: "#F5F1E6", skin: SKINS[1] },
  { jacket: "#5E6B78", hivis: "#EE7A2A", pants: "#2F3A4E", boots: "#2B211F", hat: "hardhat", cap: "#F2C230", skin: SKINS[3], moustache: "#2a201a" },
  { jacket: "#3F7A6A", hivis: "#C8E04A", pants: "#4A4238", boots: "#4A3426", hat: "hardhat", cap: "#EE7A2A", skin: SKINS[2] },
];
/** customs officer: peaked cap, navy uniform with gold buttons + badge, moustache, stout build */
export const CUSTOMS: Outfit = {
  jacket: "#2F4A7C", pants: "#263049", boots: INK, hat: "peaked", cap: "#22305A", buttons: "#E8C45A", badge: true,
  moustache: "#4a3020", build: "stout", skin: SKINS[1],
};
const LENS = "#3B2A22", GOLD = "#D9A441", PHONE = "#2a2530";

export const soldier = (v = 0, extra: Partial<Outfit> = {}): Outfit => {
  const o: Outfit = { ...RIFLEMAN, skin: SKINS[v % 4] };
  if (v % 4 === 1) o.moustache = "#4a3426";
  if (v % 4 === 3) o.moustache = "#2a201a";
  return { ...o, ...extra };
};

export const townsfolk = (v = 0): Outfit => {
  const coats = ["#3f6fb5", "#8c3b4a", "#5d7a3a", "#b5653f", "#2f5f6a", "#7b5ac9"];
  const o: Outfit = { jacket: coats[v % 6], pants: "#3b3f52", boots: "#4a3426", skin: SKINS[v % 4] };
  return v % 2 ? { ...o, hat: "bonnet", dress: ["#d9a441", "#c25a7a", "#5a8fc2"][v % 3] } : { ...o, hat: "tophat" };
};

export class Pen {
  g: CanvasRenderingContext2D;
  ol = 12;
  /** [angle, cx, cy] rotation about (cx, cy), optional post-translation [.., dx, dy] */
  rot: number[] | null = null;
  constructor(g: CanvasRenderingContext2D) { this.g = g; }
  P(x: number, y: number): P2 {
    if (!this.rot) return [x, y];
    const r = this.rot, a = r[0], cx = r[1], cy = r[2], dx = r.length > 3 ? r[3] : 0, dy = r.length > 4 ? r[4] : 0, c = Math.cos(a), s = Math.sin(a);
    return [cx + (x - cx) * c - (y - cy) * s + dx, cy + (x - cx) * s + (y - cy) * c + dy];
  }
  path(pts: P2[], close: boolean) {
    const g = this.g;
    g.beginPath();
    pts.forEach((p, i) => { const [x, y] = this.P(p[0], p[1]); if (i) g.lineTo(x, y); else g.moveTo(x, y); });
    if (close) g.closePath();
  }
  /** filled shape with an ink outline; fill=null draws the outline only */
  poly(pts: P2[], fill: string | null, ol?: number) {
    const g = this.g, w = ol ?? this.ol;
    this.path(pts, true);
    if (fill) { g.fillStyle = fill; g.fill(); }
    if (w) { g.lineWidth = w; g.strokeStyle = INK; g.lineJoin = "round"; g.stroke(); }
  }
  ell(cx: number, cy: number, rx: number, ry: number, fill: string | null, ol?: number, a0 = 0, a1 = 360, rot = 0) {
    this.poly(ellPts(cx, cy, rx, ry, a0, a1, rot), fill, ol);
  }
  /** thick round-capped limb with an ink rim (effects, rope) */
  line(pts: P2[], fill: string, w: number, ink = true) {
    const g = this.g;
    g.lineCap = "round"; g.lineJoin = "round";
    if (ink) { this.path(pts, false); g.strokeStyle = INK; g.lineWidth = w + 2 * this.ol * 0.9; g.stroke(); }
    this.path(pts, false); g.strokeStyle = fill; g.lineWidth = w; g.stroke();
  }
  stroke(pts: P2[], w: number, fill = INK) {
    const g = this.g;
    g.lineCap = "round"; g.lineJoin = "round";
    this.path(pts, false); g.strokeStyle = fill; g.lineWidth = w; g.stroke();
  }
  arc(cx: number, cy: number, rx: number, ry: number, a0: number, a1: number, w: number, fill = INK) {
    const pts: P2[] = [];
    for (let i = 0; i <= 24; i++) pts.push([cx + rx * Math.cos(rad(a0 + ((a1 - a0) * i) / 24)), cy + ry * Math.sin(rad(a0 + ((a1 - a0) * i) / 24))]);
    this.stroke(pts, w, fill);
  }
  dot(cx: number, cy: number, r: number, fill = INK) {
    const [x, y] = this.P(cx, cy);
    this.g.beginPath(); this.g.arc(x, y, r, 0, Math.PI * 2); this.g.fillStyle = fill; this.g.fill();
  }
  /** draw with a closed shape as clip */
  clip(pts: P2[], fn: () => void) { const g = this.g; g.save(); this.path(pts, true); g.clip(); fn(); g.restore(); }
  /** flat fill + soft crescent on the side away from the light (light = canvas angle the light comes FROM).
   *  Radial ramp centred `shift` R toward the light: flat out to ~0.6 R on the far side, full shadow by ~0.8 R. */
  shadedFill(pts: P2[], base: string, shadow: string, light: number, R: number, shift = 0.45, r0 = 1.05, r1 = 1.25) {
    const g = this.g, n = pts.length;
    let cx = 0, cy = 0;
    for (const [x, y] of pts) { cx += x / n; cy += y / n; }
    const [gx, gy] = this.P(cx + Math.cos(light) * shift * R, cy + Math.sin(light) * shift * R);
    const gr = g.createRadialGradient(gx, gy, 0, gx, gy, r1 * R);
    gr.addColorStop(0, base); gr.addColorStop(r0 / r1, base); gr.addColorStop(1, shadow);
    this.path(pts, true); g.fillStyle = gr; g.fill();
  }
  /** broad gradient across a shape along the light: lit edge = base, far edge = shadow (torsos, coats) */
  gradFill(pts: P2[], base: string, shadow: string, light: number, flat = 0.22) {
    const g = this.g, dx = Math.cos(light), dy = Math.sin(light), n = pts.length;
    let cx = 0, cy = 0, lo = Infinity, hi = -Infinity;
    for (const [x, y] of pts) { cx += x / n; cy += y / n; const d = x * dx + y * dy; lo = Math.min(lo, d); hi = Math.max(hi, d); }
    const dc = cx * dx + cy * dy;
    const [ax, ay] = this.P(cx + dx * (hi - dc), cy + dy * (hi - dc)), [bx, by] = this.P(cx + dx * (lo - dc), cy + dy * (lo - dc));
    const gr = g.createLinearGradient(ax, ay, bx, by);
    gr.addColorStop(0, base); gr.addColorStop(flat, base); gr.addColorStop(1, shadow);
    this.path(pts, true); g.fillStyle = gr; g.fill();
  }
  /** thick-thin ink ring: w(θ) = w0 (1 + k cos(θ − thick)), θ from the contour centroid (canvas angles) */
  inkRing(pts: P2[], w0: number, thick: number, k = 0.52, col = INK) { // k .52: thick/thin 1.52/.48 = 3.2 (reference 2.9-3.5)
    const n = pts.length;
    let cx = 0, cy = 0;
    for (const [x, y] of pts) { cx += x / n; cy += y / n; }
    const out: P2[] = [], inn: P2[] = [];
    pts.forEach((q, i) => {
      const a = pts[(i + n - 1) % n], b = pts[(i + 1) % n];
      let nx = b[1] - a[1], ny = a[0] - b[0]; // outward normal for clockwise-on-screen contours
      const l = Math.hypot(nx, ny) || 1; nx /= l; ny /= l;
      const h = 0.5 * w0 * (1 + k * Math.cos(Math.atan2(q[1] - cy, q[0] - cx) - thick));
      out.push([q[0] + nx * h, q[1] + ny * h]); inn.push([q[0] - nx * h, q[1] - ny * h]);
    });
    const g = this.g;
    const trace = (r: P2[]) => { r.forEach(([x0, y0], i) => { const [x, y] = this.P(x0, y0); if (i) g.lineTo(x, y); else g.moveTo(x, y); }); g.closePath(); };
    g.beginPath(); trace(out); trace(inn.reverse());
    g.fillStyle = col; g.fill("evenodd");
  }
  /** flat strap with a thin ink rim (cross belts, sash, rifle, handles) */
  band(pts: P2[], fill: string, w: number, rim: number, cap: CanvasLineCap = "butt") {
    const g = this.g; g.lineCap = cap; g.lineJoin = "round";
    this.path(pts, false); g.strokeStyle = INK; g.lineWidth = w + 2 * rim; g.stroke();
    this.path(pts, false); g.strokeStyle = fill; g.lineWidth = w; g.stroke();
    g.lineCap = "round";
  }
}

const ellPts = (cx: number, cy: number, rx: number, ry: number, a0 = 0, a1 = 360, rot = 0, n = 48): P2[] => {
  const r = rad(rot), pts: P2[] = [];
  for (let i = 0; i <= n; i++) {
    const a = rad(a0 + ((a1 - a0) * i) / n), x = rx * Math.cos(a), y = ry * Math.sin(a);
    pts.push([cx + x * Math.cos(r) - y * Math.sin(r), cy + x * Math.sin(r) + y * Math.cos(r)]);
  }
  return pts;
};

const rrect = (x0: number, y0: number, x1: number, y1: number, r: number, n = 8): P2[] => {
  const pts: P2[] = [];
  for (const [cx, cy, a] of [[x1 - r, y0 + r, -90], [x1 - r, y1 - r, 0], [x0 + r, y1 - r, 90], [x0 + r, y0 + r, 180]])
    for (let i = 0; i <= n; i++) pts.push([cx + r * Math.cos(rad(a + (90 * i) / n)), cy + r * Math.sin(rad(a + (90 * i) / n))]);
  return pts;
};

/** tapered stroke, thick end at a: brows, moustache halves */
const taper = (p: Pen, a: P2, b: P2, wa: number, wb: number, col = INK) => {
  const dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1, nx = -dy / l, ny = dx / l;
  p.poly([[a[0] + nx * wa / 2, a[1] + ny * wa / 2], [b[0] + nx * wb / 2, b[1] + ny * wb / 2],
    [b[0] - nx * wb / 2, b[1] - ny * wb / 2], [a[0] - nx * wa / 2, a[1] - ny * wa / 2]], col, 0);
  p.dot(a[0], a[1], wa / 2, col); p.dot(b[0], b[1], wb / 2, col);
};

// ---------------- contours ----------------
export type Blob = { a: number; b: number; nTop: number; nBot: number; egg: number; asym: number; rot: number; noise: number; seed: number };

/** superellipse "bean": separate crown / jaw exponents, egg taper (neg = narrower chin), one-side bulge, soft noise.
 *  Points run right -> down -> left -> up (clockwise on screen). */
export const blobPts = (cx: number, cy: number, B: Blob, n = 72): P2[] => {
  const ph = [rnd(B.seed, 11), rnd(B.seed, 12), rnd(B.seed, 13)].map((v) => v * Math.PI * 2);
  const pts: P2[] = [];
  for (let i = 0; i < n; i++) {
    const t = (i / n) * Math.PI * 2, c = Math.cos(t), s = Math.sin(t), e = 2 / (s < 0 ? B.nTop : B.nBot);
    let X = Math.sign(c) * Math.abs(c) ** e;
    const Y = Math.sign(s) * Math.abs(s) ** e;
    X *= (1 + B.egg * Y) * (1 + B.asym * Math.sign(X));
    const r = 1 + B.noise * (Math.cos(2 * t + ph[0]) + 0.7 * Math.cos(3 * t + ph[1]) + 0.5 * Math.cos(4 * t + ph[2]));
    const x = B.a * X * r, y = B.b * Y * r;
    pts.push([cx + x * Math.cos(B.rot) - y * Math.sin(B.rot), cy + x * Math.sin(B.rot) + y * Math.cos(B.rot)]);
  }
  return pts;
};

/** measured head: H/W 0.94, slightly pointed crown (1.75), fuller jaw (2.3), chin taper -0.12, 8 % bulge to the facing side */
export const headBlob = (seed: number, a = 118, facing = 0): Blob => ({
  a, b: a * (0.94 + 0.08 * (rnd(seed, 1) - 0.5)),
  nTop: 1.75 + 0.3 * (rnd(seed, 2) - 0.5), nBot: 2.3 + 0.3 * (rnd(seed, 3) - 0.5),
  egg: -0.12 + 0.06 * (rnd(seed, 4) - 0.5),
  asym: (0.06 + 0.04 * rnd(seed, 5)) * (facing || (rnd(seed, 6) < 0.5 ? -1 : 1)),
  rot: rad(8 * (rnd(seed, 7) - 0.5)), noise: 0.008, seed,
});

/** thickest outline direction: away from the light, pulled toward the ground (64 deg measured for upper-left light) */
export const thickAngle = (light: number) => Math.atan2(-Math.sin(light) + 0.8, -Math.cos(light));
const DEF_LIGHT = rad(-120);

// ---------------- faces ----------------
export type Expr = "neutral" | "stern" | "grin" | "laugh" | "whistle" | "nervous" | "shock" | "relief" | "relief_open" | "dazed"
  | "pained" | "smile" | "smile_closed" | "lick";
type EyeK = "dot" | "small" | "lid" | "slit" | "happy" | "dash" | "squeeze" | "shock" | "shockHalf" | "spiral";
type MouthK = "dash" | "frown" | "smirk" | "smile" | "smileWide" | "grin" | "laugh" | "o" | "O" | "wave" | "teeth" | "lick";
/** eyes [back, front], brows [inner, outer] offsets in u (+ = down), mouth kind */
const FACE: Record<Expr, { eye: [EyeK, EyeK]; brow: [number, number]; mouth: MouthK }> = {
  neutral: { eye: ["lid", "lid"], brow: [0, -1], mouth: "dash" },
  stern: { eye: ["lid", "lid"], brow: [3, -2], mouth: "frown" },
  grin: { eye: ["happy", "happy"], brow: [-3, -3], mouth: "grin" },
  laugh: { eye: ["squeeze", "squeeze"], brow: [-4, -4], mouth: "laugh" },
  whistle: { eye: ["dash", "dash"], brow: [-2, -4], mouth: "o" },
  nervous: { eye: ["small", "small"], brow: [-3, 2], mouth: "wave" },
  shock: { eye: ["shock", "shock"], brow: [-7, -6], mouth: "O" },
  relief: { eye: ["happy", "happy"], brow: [-2, 1], mouth: "smileWide" },
  relief_open: { eye: ["happy", "happy"], brow: [-2, 1], mouth: "grin" },
  dazed: { eye: ["spiral", "spiral"], brow: [-3, 2], mouth: "wave" },
  pained: { eye: ["squeeze", "lid"], brow: [-3, 2], mouth: "teeth" },
  smile: { eye: ["dot", "dot"], brow: [0, -1], mouth: "smirk" },
  smile_closed: { eye: ["happy", "happy"], brow: [0, -1], mouth: "smile" },
  lick: { eye: ["dot", "dot"], brow: [0, -1], mouth: "lick" },
};
const halfLid = (k: EyeK): EyeK => (k === "dot" || k === "small" ? "lid" : k === "lid" ? "slit" : k === "shock" ? "shockHalf" : k);
const eyeKind = (k: EyeK, lid: number): EyeK =>
  lid >= 1 && k !== "happy" && k !== "squeeze" && k !== "spiral" ? "dash" : lid > 0 ? halfLid(k) : k;
const lidOf = (b: boolean | number | undefined) => (b === true ? 1 : Number(b) || 0);

const eye = (p: Pen, kind: EyeK, x: number, ey: number, u: number, side: number, look: number, skin: string) => {
  const lx = x + look * 3 * u, lw = 3.8 * u;
  switch (kind) {
    case "dot": p.ell(lx, ey, 3.8 * u, 5.5 * u, INK, 0); break;
    case "small": p.ell(lx, ey, 3 * u, 4.4 * u, INK, 0); break;
    case "lid": p.ell(lx, ey - u, 7 * u, 6 * u, INK, 0, 0, 180); p.stroke([[x - 9 * u, ey - u], [x + 9 * u, ey - u]], lw); break;
    case "slit": p.ell(lx, ey, 7 * u, 2.6 * u, INK, 0, 0, 180); p.stroke([[x - 9 * u, ey], [x + 9 * u, ey]], lw); break;
    case "happy": p.arc(x, ey + 3 * u, 8 * u, 6 * u, 200, 340, lw); break;
    case "dash": p.stroke([[x - 8.5 * u, ey], [x + 8.5 * u, ey]], lw); break;
    case "squeeze": p.stroke([[x + 6 * u * side, ey - 5 * u], [x - 6 * u * side, ey], [x + 6 * u * side, ey + 5 * u]], lw); break;
    case "shock": case "shockHalf":
      p.ell(x, ey, 11 * u, 11 * u, WHITE, 2.6 * u); p.dot(lx - side * 1.5 * u, ey + 1.5 * u, 3 * u);
      if (kind === "shockHalf") { p.ell(x, ey, 11 * u, 11 * u, skin, 0, 180, 360); p.stroke([[x - 11 * u, ey], [x + 11 * u, ey]], 2.6 * u); }
      break;
    default: {
      const s: P2[] = [];
      for (let t = 1; t < 15; t++) s.push([x + Math.cos(t * 0.9) * t * 0.55 * u, ey + Math.sin(t * 0.9) * t * 0.55 * u]);
      p.stroke(s, 2.4 * u);
    }
  }
};

/** open "D" mouth with a white teeth band (+ tongue) */
const dmouth = (p: Pen, mx: number, y: number, rx: number, ry: number, u: number, tongue = false) => {
  p.ell(mx, y, rx, ry, MOUTH, 0, 0, 180);
  p.clip([[mx - rx, y], [mx + rx, y], [mx + rx, y + 3 * u], [mx - rx, y + 3 * u]], () => p.ell(mx, y, rx, ry, WHITE, 0, 0, 180));
  if (tongue) p.ell(mx + 2 * u, y + 0.62 * ry, 0.4 * rx, 0.28 * ry, TONGUE, 0);
  p.ell(mx, y, rx, ry, null, 3 * u, 0, 180);
};

const mouth = (p: Pen, kind: MouthK, mx: number, my: number, u: number, k = 1) => {
  const mw = 4 * u;
  switch (kind) {
    case "dash": p.stroke([[mx - 5.5 * u * k, my], [mx + 5.5 * u * k, my - 0.8 * u]], mw); break;
    case "frown": p.arc(mx, my + 3 * u, 6.5 * u * k, 3.5 * u, 200, 340, mw); break;
    case "smirk": p.arc(mx + u, my - 3 * u, 7 * u * k, 4 * u, 10, 150, mw); break;
    case "smile": p.arc(mx, my - 3 * u, 8 * u * k, 4.5 * u, 20, 160, mw); break;
    case "smileWide": p.arc(mx, my - 4 * u, 11 * u * k, 6 * u, 15, 165, mw); break;
    case "grin": dmouth(p, mx, my - u, 12 * u * k, 8 * u, u); break;
    case "laugh": dmouth(p, mx, my, 16 * u * k, 11 * u, u, true); break;
    case "o": p.ell(mx + 4 * u, my, 3.5 * u, 4 * u, MOUTH, 2.8 * u); break;
    case "O": p.ell(mx, my + 2 * u, 9 * u * k, 11 * u, MOUTH, 3.2 * u); break;
    case "wave": { const s: P2[] = []; for (let i = 0; i <= 12; i++) s.push([mx - 9 * u * k + i * 1.5 * u * k, my + 1.5 * u * Math.sin(i * 1.3)]); p.stroke(s, 3 * u); break; }
    case "teeth":
      p.poly([[mx - 12 * u * k, my - 4 * u], [mx + 12 * u * k, my - 4 * u], [mx + 11 * u * k, my + 4 * u], [mx - 11 * u * k, my + 4 * u]], WHITE, 3 * u);
      for (const j of [-1, 0, 1]) p.stroke([[mx + j * 6 * u * k, my - 4 * u], [mx + j * 6 * u * k, my + 4 * u]], 1.5 * u);
      break;
    case "lick": p.arc(mx, my - 3 * u, 8 * u * k, 4.5 * u, 20, 160, mw); p.ell(mx + 6 * u * k, my + 3 * u, 3.6 * u, 4.6 * u, TONGUE, 2.4 * u); break;
  }
};

/** face v2 (front / 3-4). u = 1 % of the head path width W. Eyes 26u apart on the centre line, brows 20u up, mouth 20u
 *  down, everything slid toward the facing side. No blush, no catchlights. */
const faceFront = (p: Pen, cx: number, cy: number, W: number, expr: Expr, facing: number, look: number, lid: number, brim: boolean,
  skin: string, moustache?: string, stout = false, noEyes = false) => {
  const u = W / 100, F = FACE[expr], fx = cx + 7 * u * facing;
  const ex = (F.eye[0] === "shock" ? 12 : 13) * u, ey = cy;
  for (const side of [-1, 1]) {
    const x = fx + side * ex;
    const kind = eyeKind(F.eye[(facing ? side === facing : side > 0) ? 1 : 0], lid);
    if (!noEyes) eye(p, kind, x, ey, u, side, look, skin);
    const [dI, dO] = F.brow, by = ey - (brim ? 17 : 20) * u;
    if (kind === "shock" || kind === "shockHalf") p.arc(x, by - 6 * u, 9 * u, 3 * u, 200, 340, 4 * u);
    else taper(p, [x - side * 8.5 * u, by + dI * u], [x + side * 8.5 * u, by + dO * u], 5 * u, 2.5 * u);
  }
  const mx = cx + 8 * u * facing, my = cy + 20 * u;
  mouth(p, F.mouth, mx, my, u);
  if (moustache) for (const s of [-1, 1])
    taper(p, [mx + s * 1.5 * u, cy + 12.5 * u], [mx + s * (stout ? 19 : 15) * u, cy + (stout ? 10.5 : 15) * u], stout ? 5.5 * u : 4.5 * u, 1.6 * u, moustache);
  if (expr === "nervous") p.ell(cx + 40 * u * (facing || 1), cy - 22 * u, 3 * u, 5 * u, "#9fd4ff", 2 * u);
};

/** profile face (facing screen-right): one eye, brow, nose tick, mouth near the front edge; no skin bump nose, no ear */
const faceSide = (p: Pen, hx: number, hy: number, W: number, expr: Expr, lid: number, brim: boolean, skin: string, moustache?: string, stout = false,
  noEyes = false) => {
  const u = W / 100, F = FACE[expr], ex = hx + 27 * u, ey = hy;
  const kind = eyeKind(F.eye[1], lid);
  if (!noEyes) eye(p, kind, ex, ey, u, 1, 0.6, skin);
  const by = ey - (brim ? 17 : 20) * u, [dI, dO] = F.brow;
  if (kind === "shock" || kind === "shockHalf") p.arc(ex, by - 6 * u, 9 * u, 3 * u, 200, 340, 4 * u);
  else taper(p, [ex + 8 * u, by + dI * u], [ex - 7 * u, by - u + dO * u], 5 * u, 2.5 * u);
  p.stroke([[hx + 44 * u, hy + 4 * u], [hx + 47.5 * u, hy + 9 * u], [hx + 43 * u, hy + 10 * u]], 3 * u);
  mouth(p, F.mouth, hx + 33 * u, hy + 21 * u, u, 0.62);
  if (moustache) taper(p, [hx + 41 * u, hy + 13.5 * u], [hx + 25 * u, hy + (stout ? 11.5 : 16) * u], stout ? 5.5 * u : 4.5 * u, 1.6 * u, moustache);
  if (expr === "nervous") p.ell(hx - 30 * u, hy - 24 * u, 3 * u, 5 * u, "#9fd4ff", 2 * u);
};

// ---------------- Brock kit: aviators, phone, rolled sleeves, quilted vest, power tie ----------------
/** corner-cutting smoothing of a closed polygon (rounded corners) */
const chaikin = (pts: P2[], it = 2): P2[] => {
  let a = pts;
  for (let k = 0; k < it; k++) {
    const b: P2[] = [];
    a.forEach((q, i) => { const r = a[(i + 1) % a.length]; b.push(lerp2(q, r, 0.25), lerp2(q, r, 0.75)); });
    a = b;
  }
  return a;
};
/** aviator lens (right lens, outward = +x) in u: flat top, rounded outer side, bottom drooping toward the nose */
const LENS_PTS: P2[] = [[-10, -8], [11.5, -8.6], [12.6, -3], [9.5, 5], [3.5, 9.6], [-3.5, 9.2], [-9, 4.5], [-10.8, -3]];
/** rim: ink 0.9u | gold 2.2u | ink 0.9u around a flat lens; no glint */
const rimmed = (p: Pen, pts: P2[], u: number) => {
  const g = p.g;
  p.path(pts, true); g.fillStyle = LENS; g.fill();
  g.lineJoin = "round"; g.lineWidth = 4 * u; g.strokeStyle = INK; g.stroke();
  g.lineWidth = 2.2 * u; g.strokeStyle = GOLD; g.stroke();
};
const goldBar = (p: Pen, pts: P2[], u: number, w = 2) => { p.stroke(pts, w * u + 1.8 * u, INK); p.stroke(pts, w * u, GOLD); };
/** eased push-up curve of the aviators: s 0 (down, over the eyes) .. 1 (up, on the hair) */
const shadeLift = (s: number) => { const x = clamp(s, 0, 1); return x * x * (3 - 2 * x); };
const smoothK = shadeLift;
/** aviators pushed up: lens centre at UP_Y x b from the head centre (on the hair, between the hairline and the crown) */
const UP_Y = -0.76;
/** front-view aviators. Down: lenses centred on the eyes (eyes 13u off the face centre), brows stay above the 8.6u lens top.
 *  Up: pushed onto the hair at 0.8 b above the head centre, squashed (tilted back) to 60 %. */
export const aviatorsFront = (p: Pen, cx: number, hc: number, a: number, b: number, W: number, facing: number, s: number) => {
  const u = W / 100, k = shadeLift(s), fx = cx + 7 * u * facing * (1 - 0.45 * k);
  const cy = hc + u + (UP_Y * b - u) * k, sq = 1 - 0.48 * k, dx = 14 * u * (1 - 0.06 * k);
  // temples first: a short hinge piece from the outer top corner toward the head silhouette (narrower up on the crown)
  for (const side of [-1, 1]) {
    const o0: P2 = [fx + side * (dx + 11.5 * u), cy - 8.4 * u * sq], o1: P2 = [cx + side * a * (0.86 - 0.3 * k), cy - 7.6 * u * sq];
    if (side * (o1[0] - o0[0]) > 0) goldBar(p, [o0, o1], u, 1.4);
  }
  for (const side of [-1, 1]) rimmed(p, chaikin(LENS_PTS.map(([x, y]) => [fx + side * (dx + x * u), cy + y * u * sq] as P2)), u);
  goldBar(p, curve([fx - dx + 9.6 * u, cy - 6.6 * u * sq], [fx, cy - 8.2 * u * sq], [fx + dx - 9.6 * u, cy - 6.6 * u * sq], 6), u, 2.2);
};
/** profile aviators (facing screen-right): one lens at the eye, temple back to the ear; up = on top of the hair */
const aviatorsSide = (p: Pen, hx: number, hc: number, a: number, b: number, W: number, s: number) => {
  const u = W / 100, k = shadeLift(s), lx = hx + (28 - 14 * k) * u, cy = hc + u + ((UP_Y - 0.06) * b - u) * k, sq = 1 - 0.48 * k;
  goldBar(p, [[lx - 6 * u, cy - 7 * u * sq], [hx - (0.25 + 0.2 * k) * a, cy - 4 * u + 3 * u * k]], u, 1.7);
  rimmed(p, chaikin(LENS_PTS.map(([x, y]) => [lx + x * u * 0.62, cy + y * u * sq] as P2)), u);
};
/** phone: flat dark rounded slab 12u x 23u, rotated by ang about its centre */
const phone = (p: Pen, x: number, y: number, ang: number, u: number) =>
  p.poly(rotPts(rrect(x - 6 * u, y - 11.5 * u, x + 6 * u, y + 11.5 * u, 2.5 * u, 4), ang, x, y), PHONE, 1.8 * u);
/** arm with a pushed-up shirt sleeve: shirt-coloured upper arm (ink-rimmed, 5.6u total), bare forearm stroke, rolled cuff */
const sleeve = (p: Pen, pts: [P2, P2, P2], shirt: string, fore: string | null, u: number, part: "all" | "upper" | "lower" = "all", hand = true) => {
  // two straight-ish segments with a soft bend at the elbow (pts[1]): reads as a bent arm, not one long curve
  const seg = (a: P2, b: P2, n = 6): P2[] => Array.from({ length: n + 1 }, (_, i) => lerp2(a, b, i / n));
  const kb = lerp2(pts[0], pts[1], 0.86), ka = lerp2(pts[1], pts[2], 0.14);
  const up = [...seg(pts[0], kb), ...curve(kb, pts[1], ka, 4).slice(1, 3)], lo = [...curve(kb, pts[1], ka, 4).slice(2), ...seg(ka, pts[2]).slice(1)];
  if (part !== "lower") { p.stroke(up, 5.6 * u, INK); p.stroke(up, 3.6 * u, shirt); }
  if (part !== "upper") {
    if (fore) p.stroke(lo, 5.2 * u, fore); else { p.stroke(lo, 5.6 * u, INK); p.stroke(lo, 3.6 * u, shirt); } // fore null: sleeve down to the wrist
    if (hand) p.dot(pts[2][0], pts[2][1], 5.5 * u);
  }
  if (fore) { // rolled cuff across the elbow
    const ang = Math.atan2(pts[2][1] - pts[1][1], pts[2][0] - pts[1][0]);
    const e = lerp2(pts[1], pts[2], 0.08);
    p.ell(e[0], e[1], 1.9 * u, 3.6 * u, shirt, 1.1 * u, 0, 360, (ang * 180) / Math.PI);
  }
};
/** quilted puffer panels: three soft-smile seams in thin ink, a faint loft highlight under each (inside a clip) */
const quilt = (p: Pen, x0: number, x1: number, ys: number[], vest: string, u: number) => {
  for (const y of ys) {
    p.stroke(curve([x0, y + 6 * u], [(x0 + x1) / 2, y + 9 * u], [x1, y + 6 * u], 12), 4.5 * u, mix(vest, "#ffffff", 0.13));
    p.stroke(curve([x0, y], [(x0 + x1) / 2, y + 3 * u], [x1, y], 12), 1.6 * u);
  }
};
/** the power tie: small knot + long kite blade to just below the belt, swung by ang (rad) about the knot */
const powerTie = (p: Pen, x: number, y0: number, y1: number, ang: number, col: string, light: number, u: number) => {
  const knot: P2[] = [[x - 5.5 * u, y0], [x + 5.5 * u, y0], [x + 3.6 * u, y0 + 8 * u], [x - 3.6 * u, y0 + 8 * u]];
  const L = y1 - (y0 + 8 * u), bt = y0 + 8 * u;
  const blade = rotPts(chaikin([[x - 3.6 * u, bt], [x + 3.6 * u, bt], [x + 11 * u, bt + 0.8 * L], [x, y1], [x - 11 * u, bt + 0.8 * L]], 1), ang, x, y0 + 4 * u);
  p.gradFill(blade, col, mul(col, [0.78, 0.76, 0.84]), light, 0.4);
  p.poly(blade, null, 1.8 * u);
  p.stroke(rotPts([[x + 0.8 * u, bt + 4 * u], [x + 1.6 * u, bt + 0.75 * L]], ang, x, y0 + 4 * u), 1 * u, mix(col, INK, 0.4)); // centre fold
  p.poly(knot, mul(col, [0.88, 0.86, 0.9]), 1.8 * u);
};

// ---------------- posable arms (heist_001 cast) ----------------
/** two-bone arm from shoulder S to hand target T (clamped to reach); `pick` chooses between the two elbow solutions */
const armIK = (S: P2, T0: P2, l1: number, l2: number, pick: (a: P2, b: P2) => P2): [P2, P2, P2] => {
  let T = T0, dx = T[0] - S[0], dy = T[1] - S[1], d = Math.hypot(dx, dy) || 1;
  const max = (l1 + l2) * 0.985;
  if (d > max) { T = [S[0] + (dx / d) * max, S[1] + (dy / d) * max]; dx = T[0] - S[0]; dy = T[1] - S[1]; d = max; }
  d = Math.max(d, Math.abs(l1 - l2) + 1);
  const a = Math.acos(clamp((l1 * l1 + d * d - l2 * l2) / (2 * l1 * d), -1, 1)), base = Math.atan2(dy, dx);
  const e1: P2 = [S[0] + l1 * Math.cos(base + a), S[1] + l1 * Math.sin(base + a)];
  const e2: P2 = [S[0] + l1 * Math.cos(base - a), S[1] + l1 * Math.sin(base - a)];
  return [S, pick(e1, e2), T];
};
/** bent stick limb: two straight segments with a small rounded elbow (reads as a bend, not a noodle) */
const bentPts = (pts: [P2, P2, P2]): P2[] => {
  const seg = (a: P2, b: P2, n = 6): P2[] => Array.from({ length: n + 1 }, (_, i) => lerp2(a, b, i / n));
  const kb = lerp2(pts[0], pts[1], 0.86), ka = lerp2(pts[1], pts[2], 0.14);
  return [...seg(pts[0], kb), ...curve(kb, pts[1], ka, 4).slice(1, 4), ...seg(ka, pts[2]).slice(1)];
};
const STEEL = "#9AA3AD", SEAT = "#474C5C", SEAT_HI = "#6A7085", CUTTER = "#C8372D", BOARD = "#B07A48", PAPER = "#F6F1E4", STAMP_RED = "#C9302A";
/** side-view held prop. nh / fh = near / far hand (canvas units, inside the body rotation), u = 1 % head width */
const heldSide = (p: Pen, h: Held, nh: P2, fh: P2, u: number) => {
  if (!h) return;
  const k = h.k ?? 0, m = lerp2(nh, fh, 0.5);
  if (h.kind === "wrench") {
    // ratchet: handle out from the near hand, socket head turning about the bolt end
    const ang = -0.5 + 0.55 * Math.sin(k), L = 50 * u, e: P2 = [nh[0] + Math.cos(ang) * L, nh[1] + Math.sin(ang) * L];
    p.band([[nh[0] - Math.cos(ang) * 10 * u, nh[1] - Math.sin(ang) * 10 * u], e], STEEL, 6 * u, 1.6 * u, "round");
    p.ell(e[0], e[1], 9 * u, 9 * u, STEEL, 2 * u);
    p.dot(e[0], e[1], 3 * u, INK);
  } else if (h.kind === "cutters") {
    // bolt cutters: two long red handles from the hands to a pivot, short steel jaws past it
    const piv: P2 = [m[0] + 46 * u, m[1] - 6 * u], o = clamp(k, 0, 1);
    for (const [hand, s] of [[fh, -1], [nh, 1]] as [P2, number][]) {
      p.band([hand, piv], CUTTER, 4.2 * u, 1.2 * u, "round");
      const ja = Math.atan2(piv[1] - hand[1], piv[0] - hand[0]) + s * 0.32 * o;
      p.band([piv, [piv[0] + Math.cos(ja) * 15 * u, piv[1] + Math.sin(ja) * 15 * u]], STEEL, 4 * u, 1.2 * u, "round");
    }
    p.dot(piv[0], piv[1], 2.4 * u, INK);
  } else if (h.kind === "seat") {
    // rear bench seat in profile, carried like a chair: thick cushion level at the hands, the backrest standing up at
    // the FAR end (ahead of the face, never across it) with a headrest, steel latch feet under the cushion
    const y = m[1] + 4 * u, x0 = m[0] - 30 * u, x1 = m[0] + 62 * u;
    const back = rotPts([[x1 - 20 * u, y], [x1, y], [x1 + 2 * u, y - 72 * u], [x1 - 17 * u, y - 74 * u]], rad(8), x1, y);
    p.poly(chaikin(back, 1), SEAT, 2.6 * u);
    const hr = rotPts([[x1 - 15 * u, y - 72 * u], [x1 - 1 * u, y - 71 * u], [x1 - 2 * u, y - 90 * u], [x1 - 14 * u, y - 91 * u]], rad(8), x1, y);
    p.poly(chaikin(hr, 1), SEAT, 2.4 * u);
    p.stroke(rotPts([[x1 - 10 * u, y - 8 * u], [x1 - 9 * u, y - 64 * u]], rad(8), x1, y), 1.6 * u, SEAT_HI);
    p.poly(chaikin([[x0, y - 10 * u], [x1 - 6 * u, y - 12 * u], [x1, y + 12 * u], [x0 + 2 * u, y + 14 * u]], 1), SEAT, 2.6 * u);
    p.stroke([[x0 + 6 * u, y - 4 * u], [x1 - 10 * u, y - 6 * u]], 1.6 * u, SEAT_HI);
    p.band([[x0 + 16 * u, y + 14 * u], [x0 + 16 * u, y + 24 * u]], STEEL, 3 * u, 1 * u);
    p.band([[x1 - 22 * u, y + 13 * u], [x1 - 22 * u, y + 23 * u]], STEEL, 3 * u, 1 * u);
  } else if (h.kind === "clipboard" || h.kind === "clipstamp") {
    // clipboard held up at the chest by the far hand, tilted toward the viewer so the sheet reads
    const c: P2 = [fh[0] + 10 * u, fh[1] - 14 * u];
    const bd = rotPts([[c[0] - 15 * u, c[1] - 21 * u], [c[0] + 15 * u, c[1] - 21 * u], [c[0] + 15 * u, c[1] + 21 * u], [c[0] - 15 * u, c[1] + 21 * u]], rad(10), c[0], c[1]);
    p.poly(bd, BOARD, 2 * u);
    p.poly(rotPts([[c[0] - 12 * u, c[1] - 16 * u], [c[0] + 12 * u, c[1] - 16 * u], [c[0] + 12 * u, c[1] + 18 * u], [c[0] - 12 * u, c[1] + 18 * u]], rad(10), c[0], c[1]), PAPER, 1.2 * u);
    for (const yy of [-8, -2, 4]) p.stroke(rotPts([[c[0] - 8 * u, c[1] + yy * u], [c[0] + 8 * u, c[1] + yy * u]], rad(10), c[0], c[1]), 1 * u, "#8a8f9c");
    p.poly(rotPts([[c[0] - 5 * u, c[1] - 24 * u], [c[0] + 5 * u, c[1] - 24 * u], [c[0] + 5 * u, c[1] - 18 * u], [c[0] - 5 * u, c[1] - 18 * u]], rad(10), c[0], c[1]), STEEL, 1.2 * u);
    if (k > 0.5) p.poly(rotPts([[c[0] - 11 * u, c[1] + 6 * u], [c[0] + 11 * u, c[1] + 6 * u], [c[0] + 11 * u, c[1] + 14 * u], [c[0] - 11 * u, c[1] + 14 * u]], rad(2), c[0], c[1]), null, 1.6 * u);
    if (k > 0.5) p.poly(rotPts([[c[0] - 11 * u, c[1] + 6 * u], [c[0] + 11 * u, c[1] + 6 * u], [c[0] + 11 * u, c[1] + 14 * u], [c[0] - 11 * u, c[1] + 14 * u]], rad(2), c[0], c[1]), STAMP_RED, 0);
    if (h.kind === "clipstamp") stampTool(p, nh, u);
  } else if (h.kind === "stamp") stampTool(p, nh, u);
};
/** rubber stamp in the hand: wooden knob + handle over a red-inked rubber block */
const stampTool = (p: Pen, hd: P2, u: number) => {
  p.poly(rrect(hd[0] - 7 * u, hd[1] + 4 * u, hd[0] + 7 * u, hd[1] + 10 * u, 1.5 * u, 3), "#6b4a32", 1.6 * u);
  p.poly(rrect(hd[0] - 8 * u, hd[1] + 10 * u, hd[0] + 8 * u, hd[1] + 13 * u, 1, 2), STAMP_RED, 1.4 * u);
  p.ell(hd[0], hd[1] - 2 * u, 5 * u, 5 * u, "#8a5a34", 1.6 * u);
};
/** front-view held prop between the two hands (seat = bench seen from the front: backrest + headrests) */
const heldFront = (p: Pen, h: Held, lh: P2, rh: P2, u: number) => {
  if (!h) return;
  const m = lerp2(lh, rh, 0.5);
  if (h.kind === "seat") {
    const w = Math.max(70 * u, Math.abs(rh[0] - lh[0]) + 6 * u), y = m[1];
    p.poly(rrect(m[0] - w / 2, y - 62 * u, m[0] + w / 2, y + 10 * u, 8 * u, 4), SEAT, 2.4 * u);
    for (const s of [-1, 1]) p.poly(rrect(m[0] + s * w * 0.25 - 10 * u, y - 80 * u, m[0] + s * w * 0.25 + 10 * u, y - 60 * u, 5 * u, 3), SEAT, 2.2 * u);
    p.stroke([[m[0], y - 56 * u], [m[0], y + 4 * u]], 1.4 * u, SEAT_HI);
    p.stroke([[m[0] - w / 2 + 6 * u, y - 18 * u], [m[0] + w / 2 - 6 * u, y - 18 * u]], 1.4 * u, SEAT_HI);
  } else if (h.kind === "clipboard" || h.kind === "clipstamp") {
    const c: P2 = [lh[0] + 4 * u, lh[1] - 16 * u];
    p.poly(rrect(c[0] - 15 * u, c[1] - 21 * u, c[0] + 15 * u, c[1] + 21 * u, 2 * u, 3), BOARD, 2 * u);
    p.poly(rrect(c[0] - 12 * u, c[1] - 16 * u, c[0] + 12 * u, c[1] + 18 * u, 1, 2), PAPER, 1.2 * u);
    for (const yy of [-8, -2, 4]) p.stroke([[c[0] - 8 * u, c[1] + yy * u], [c[0] + 8 * u, c[1] + yy * u]], 1 * u, "#8a8f9c");
    p.poly(rrect(c[0] - 5 * u, c[1] - 24 * u, c[0] + 5 * u, c[1] - 18 * u, 1, 2), STEEL, 1.2 * u);
    if ((h.k ?? 0) > 0.5) p.poly(rrect(c[0] - 11 * u, c[1] + 6 * u, c[0] + 11 * u, c[1] + 14 * u, 1, 2), STAMP_RED, 0);
    if (h.kind === "clipstamp") stampTool(p, rh, u);
  } else heldSide(p, h, rh, lh, u);
};

/** hi-vis vest on the front torso (inside the torso clip): two panels around an open front, two reflective stripes,
 *  hem line; work trousers below the hem */
const hivisFront = (p: Pen, tcx: number, chin: number, torsoBot: number, Ta: number, HH: number, u: number, o: Outfit, light: number) => {
  const big = 2 * Ta, hem = torsoBot - 0.2 * HH, col = o.hivis!;
  p.poly([[tcx - big, hem], [tcx + big, hem], [tcx + big, torsoBot + 30 * u], [tcx - big, torsoBot + 30 * u]], o.pants, 0);
  for (const sd of [-1, 1]) {
    const panel: P2[] = [[tcx + sd * 6 * u, chin - 0.3 * HH], [tcx + sd * 6 * u, hem], [tcx + sd * big, hem], [tcx + sd * big, chin - 0.3 * HH]];
    p.gradFill(panel, col, mul(col, [0.8, 0.74, 0.8]), light, 0.4);
    for (const y of [chin + 0.4 * HH, chin + 0.66 * HH]) p.band([[tcx + sd * 6 * u, y], [tcx + sd * big, y]], "#E6EAF0", 5 * u, 1 * u);
    p.stroke([[tcx + sd * 6 * u, chin - 0.3 * HH], [tcx + sd * 6 * u, hem]], 1.6 * u);
  }
  p.stroke([[tcx - big, hem], [tcx + big, hem]], 1.6 * u);
};
/** hi-vis vest in profile (inside the torso clip): vest over the whole chest, stripes, trousers below the hem */
const hivisSide = (p: Pen, tcx: number, chin: number, torsoBot: number, Ta: number, HH: number, u: number, o: Outfit, light: number) => {
  const big = 2 * Ta, hem = torsoBot - 0.2 * HH, col = o.hivis!;
  p.poly([[tcx - big, hem], [tcx + big, hem], [tcx + big, torsoBot + 30 * u], [tcx - big, torsoBot + 30 * u]], o.pants, 0);
  const vest: P2[] = [[tcx - big, chin - 0.3 * HH], [tcx + 0.62 * Ta, chin - 0.3 * HH], [tcx + 0.62 * Ta, hem], [tcx - big, hem]];
  p.gradFill(vest, col, mul(col, [0.8, 0.74, 0.8]), light, 0.4);
  for (const y of [chin + 0.4 * HH, chin + 0.66 * HH]) p.band([[tcx - big, y], [tcx + 0.62 * Ta, y]], "#E6EAF0", 5 * u, 1 * u);
  p.stroke([[tcx + 0.62 * Ta, chin + 0.02 * HH], [tcx + 0.62 * Ta, hem]], 1.6 * u);
  p.stroke([[tcx - big, hem], [tcx + 0.62 * Ta, hem]], 1.6 * u);
};

// ---------------- hats ----------------
const BONNET = "#e9cf8f", BONNET_BRIM = "#d6b46a";
/** parts of a hat that sit behind the head (bonnet) */
const hatBehind = (p: Pen, o: Outfit, H: Blob, cx: number, hc: number, light: number, thick: number, ow: number, side: boolean) => {
  if (o.hat !== "bonnet") return;
  const bb = blobPts(cx - (side ? 12 : 0) * (H.a / 50), hc - 0.07 * 2 * H.b, { ...H, a: H.a * 1.17, b: H.b * 1.13, asym: 0, egg: 0.04, seed: H.seed + 3 });
  p.shadedFill(bb, BONNET, mul(BONNET, SH_CLOTH), light, H.a * 1.17);
  p.inkRing(bb, ow * 0.85, thick);
};

const hatOn = (p: Pen, o: Outfit, hp: P2[], H: Blob, cx: number, hc: number, light: number, seed: number, facing: number, side: boolean) => {
  const W = 2 * H.a, HH = 2 * H.b, u = W / 100, crown = hc - H.b, ow = 0.85 * 5 * u;
  const a = H.rot + rad(4 * (rnd(seed, 20) - 0.5)); // tilt with the head, +-2 deg extra
  const R = (pts: P2[]) => rotPts(pts, a, cx, hc);
  const sag = (yb: number, wb: number): P2[] => {
    const base: P2[] = [];
    for (let i = 0; i <= 12; i++) { const t = i / 12; base.push([cx + wb * (2 * t - 1), yb + 3 * u * (1 - (2 * t - 1) ** 2)]); }
    return base;
  };
  if (o.hat === "shako" || o.hat === "shako_tall") {
    const tall = o.hat === "shako_tall", yb = crown + 0.25 * HH, ht = (tall ? 0.66 : 0.56) * HH, wb = 46 * u, wt = 52 * u;
    const body = R([...sag(yb, wb).reverse(), [cx - wt, yb - ht], [cx + wt, yb - ht]]);
    p.shadedFill(body, "#3a3d47", "#24262d", light, wt, 0.4);
    if (tall) p.clip(body, () => p.band(R([[cx - wt - 5 * u, yb - ht + 0.07 * HH], [cx + wt + 5 * u, yb - ht + 0.07 * HH]]), "#e8c45a", 0.06 * HH, 1.5 * u));
    p.poly(body, null, ow);
    const deg = (a * 180) / Math.PI;
    if (side) {
      p.poly(R([[cx + 36 * u, yb - 1 * u], [cx + 60 * u, yb + 8 * u], [cx + 34 * u, yb + 6 * u]]), "#16171b", 2.5 * u);
      const [tx, ty] = R([[cx + 24 * u, yb - ht - 6 * u]])[0];
      p.ell(tx, ty, 7 * u, 7 * u, "#2b7a4b", 2.5 * u);
    } else {
      const [px, py] = R([[cx + 3 * u * facing, yb + 3 * u]])[0];
      p.ell(px, py, 34 * u, 0.045 * HH, "#16171b", 2.5 * u, 0, 180, deg); // peak
      const [bx, by] = R([[cx, yb - 0.45 * ht]])[0];
      p.ell(bx, by, 7 * u, 6 * u, tall ? "#e8c45a" : "#c9ccd2", 2 * u, 0, 360, deg); // badge plate
      p.arc(bx, by, 3.5 * u, 2.8 * u, 200, 500, 1.6 * u);
      const [tx, ty] = R([[cx, yb - ht - 6 * u]])[0];
      p.ell(tx, ty, 7 * u, 7 * u, "#2b7a4b", 2.5 * u); // green tuft
    }
  } else if (o.hat === "cap" || o.hat === "hair") {
    const cut = crown + (o.hat === "cap" ? 0.3 : 0.42) * HH;
    const keep = (x: number, y: number) => y < cut || (side && o.hat === "hair" && x < cx - 6 * u && y < hc + 0.42 * H.b);
    // start the arc at the first kept point after a dropped one, so the kept run is contiguous and the cut closes it
    const n = hp.length, startIdx = Math.max(0, hp.findIndex(([x, y], i) => keep(x, y) && !keep(hp[(i + n - 1) % n][0], hp[(i + n - 1) % n][1])));
    const arc = [...hp.slice(startIdx), ...hp.slice(0, startIdx)].filter(([x, y]) => keep(x, y))
      .map(([x, y]) => [cx + (x - cx) * 1.03, hc + (y - hc) * 1.03] as P2);
    if (arc.length < 3) return;
    if (o.hat === "hair") { // scalloped lower edge
      const [x0, y0] = arc[arc.length - 1], [x1, y1] = arc[0];
      for (let i = 1; i < 6; i++) arc.push([x0 + ((x1 - x0) * i) / 6, y0 + ((y1 - y0) * i) / 6 + (i % 2 ? 4 * u : 0)]);
    }
    const col = o.hat === "cap" ? o.cap! : o.hair!;
    p.shadedFill(arc, col, mul(col, SH_FELT), light, H.a, 0.35);
    p.poly(arc, null, ow);
    if (o.hat === "hair") {
      const s = side ? -1 : facing || 1;
      p.stroke([[cx + s * 10 * u, cut - 30 * u], [cx + s * 2 * u, cut - 12 * u]], 1.2 * u);
    }
    if (o.hat === "cap") {
      const deg = (a * 180) / Math.PI;
      if (side) p.poly(R([[cx + 40 * u, cut - 2 * u], [cx + 74 * u, cut + 4 * u], [cx + 40 * u, cut + 6 * u]]), shade(col, 0.8), ow);
      else {
        const s = facing || (rnd(seed, 21) < 0.5 ? -1 : 1), [px, py] = R([[cx + s * 4 * u, cut + 1.5 * u]])[0];
        p.ell(px, py, 32 * u, 0.06 * HH, shade(col, 0.8), ow, 0, 180, deg);
      }
    }
  } else if (o.hat === "slick") {
    const col = o.hair ?? "#3B2A22", b = H.b, A = H.a;
    const hair: P2[] = [];
    let partA: P2, partB: P2;
    const ps = side ? -1 : facing || -1; // part on the facing side (screen-left when frontal); hair swept to the other side
    if (side) {
      hair.push([cx - 1.4 * A, hc - 1.4 * b], [cx + 1.4 * A, hc - 1.4 * b], [cx + 1.4 * A, hc - 0.66 * b], [cx + 0.55 * A, hc - 0.6 * b], [cx + 0.25 * A, hc - 0.5 * b],
        [cx + 0.02 * A, hc - 0.32 * b], [cx - 0.06 * A, hc + 0.08 * b], [cx - 0.3 * A, hc + 0.12 * b], [cx - 0.55 * A, hc + 0.42 * b], [cx - 1.4 * A, hc + 0.42 * b]);
      partA = [cx + 0.32 * A, hc - 0.6 * b]; partB = [cx - 0.35 * A, hc - 1.05 * b];
    } else {
      // slicked back: forehead open to 0.62 b, a low swoop over the swept side, temples at 0.28 b
      const yh = (x: number) => {
        const t = (x - cx) / A, sw = -ps * t; // sw > 0 on the swept side
        return hc - 0.62 * b + 0.34 * b * t * t + 0.1 * b * Math.exp(-((sw - 0.3) ** 2) / 0.08) - 0.06 * b * Math.exp(-((t - ps * 0.42) ** 2) / 0.01);
      };
      hair.push([cx + 1.3 * A, hc - 1.4 * b], [cx - 1.3 * A, hc - 1.4 * b], [cx - 1.3 * A, hc - 0.18 * b], [cx - 1.0 * A, hc - 0.2 * b]);
      for (let i = 0; i <= 20; i++) { const x = cx - A + (2 * A * i) / 20; hair.push([x, yh(x)]); }
      hair.push([cx + 1.0 * A, hc - 0.2 * b], [cx + 1.3 * A, hc - 0.18 * b]);
      const xp = cx + ps * 0.42 * A;
      partA = [xp, yh(xp) + 0.5 * u]; partB = [xp + ps * 0.05 * A, hc - 1.02 * b];
    }
    const hr = rotPts(hair, H.rot, cx, hc), R2 = (q: P2[]) => rotPts(q, H.rot, cx, hc);
    p.clip(hp, () => {
      p.shadedFill(hr, col, mul(col, SH_FELT), light, H.a, 0.35);
      // comb streaks swept away from the part, then the hard part: a skin-coloured groove with an ink edge
      const sw = side ? -1 : -ps;
      for (const k of [0.25, 0.5, 0.75]) {
        const y0 = side ? hc - (0.62 + 0.12 * k) * b : hc - (0.62 + 0.3 * k) * b;
        const x0 = side ? cx + (0.25 - 0.2 * k) * A : partA[0] - ps * 4 * u;
        p.stroke(R2(curve([x0, y0], [x0 + sw * 0.4 * A, y0 - 0.08 * b], [x0 + sw * 0.85 * A, y0 + 0.1 * b], 10)), 1.3 * u, mix(col, "#ffffff", 0.2));
      }
      p.stroke(R2(curve(partA, lerp2(partA, partB, 0.5), partB, 8)), 2 * u, mix(o.skin ?? SKIN, col, 0.25));
      p.stroke(R2(curve([partA[0] + (side ? 0 : -ps) * 1.6 * u, partA[1]], lerp2(partA, partB, 0.5), [partB[0] + (side ? 0 : -ps) * 1.6 * u, partB[1]], 8)), 1.1 * u);
      // hairline edge in thin ink
      const edge = side ? hair.slice(3, 9) : hair.slice(4, 25);
      p.stroke(R2(edge), 1.6 * u);
    });
  } else if (o.hat === "hardhat") {
    // hard hat: shell dome with a centre ridge, short brim all round (longer peak forward in profile)
    const col = o.cap ?? "#F2C230", yb = crown + 0.26 * HH, sx = side ? 4 * u : 0, deg = (a * 180) / Math.PI;
    const dome: P2[] = [];
    for (let i = 0; i <= 28; i++) { const t = Math.PI + (Math.PI * i) / 28; dome.push([cx + sx + 0.55 * W * Math.cos(t), yb + 0.44 * HH * Math.sin(t)]); }
    const D = R(dome);
    p.shadedFill(D, col, mul(col, SH_FELT), light, 0.55 * W, 0.35);
    p.clip(D, () => p.band(R(side ? curve([cx + sx - 0.2 * W, yb + 2 * u], [cx + sx + 0.02 * W, yb - 0.5 * HH], [cx + sx + 0.3 * W, yb + 2 * u], 10)
      : [[cx, yb - 0.5 * HH], [cx, yb + 2 * u]]), mix(col, "#ffffff", 0.35), 9 * u, 0.9 * u));
    p.poly(D, null, ow);
    if (side) p.poly(R([[cx + sx - 0.6 * W, yb + 1 * u], [cx + sx + 0.82 * W, yb - 2 * u], [cx + sx + 0.8 * W, yb + 6 * u], [cx + sx - 0.58 * W, yb + 7 * u]]), shade(col, 0.82), ow * 0.8);
    else { const [bx, by] = R([[cx, yb + 1 * u]])[0]; p.ell(bx, by, 0.64 * W, 0.055 * HH, shade(col, 0.82), ow * 0.8, 0, 360, deg); }
  } else if (o.hat === "peaked") {
    // customs peaked cap: dark band with a gold piping, crown flaring out above, black visor, gold badge
    const col = o.cap ?? "#22305A", yb = crown + 0.26 * HH, deg = (a * 180) / Math.PI, sx = side ? -6 * u : 0;
    const crownP = R(chaikin([[cx + sx - 0.46 * W, yb], [cx + sx + 0.46 * W, yb], [cx + sx + 0.47 * W, yb - 0.13 * HH], [cx + sx + 0.62 * W, yb - 0.32 * HH],
      [cx + sx - 0.62 * W, yb - 0.32 * HH], [cx + sx - 0.47 * W, yb - 0.13 * HH]], 1));
    p.shadedFill(crownP, col, mul(col, SH_FELT), light, 0.6 * W, 0.35);
    p.clip(crownP, () => {
      p.band(R([[cx - W, yb - 0.065 * HH], [cx + W, yb - 0.065 * HH]]), "#141a2e", 0.12 * HH, 0);
      p.band(R([[cx - W, yb - 0.13 * HH], [cx + W, yb - 0.13 * HH]]), "#E8C45A", 2 * u, 0);
    });
    p.poly(crownP, null, ow);
    if (side) p.poly(R([[cx + 0.3 * W, yb - 2 * u], [cx + 0.78 * W, yb + 8 * u], [cx + 0.3 * W, yb + 6 * u]]), "#16171b", 2.5 * u);
    else {
      const [px, py] = R([[cx + 3 * u * facing, yb]])[0];
      p.ell(px, py, 0.38 * W, 0.07 * HH, "#16171b", 2.5 * u, 0, 180, deg);
    }
    const [bx, by] = R([[cx + (side ? 0.32 * W : 0), yb - 0.2 * HH]])[0];
    p.ell(bx, by, 6 * u, 6.5 * u, "#E8C45A", 1.8 * u, 0, 360, deg);
  } else if (o.hat === "tophat") {
    const yb = crown + 0.22 * HH, ht = 0.8 * HH, wb = 0.31 * W, wt = 0.33 * W, col = "#2e2a36";
    const body = R([...sag(yb, wb).reverse(), [cx - wt, yb - ht], [cx + wt, yb - ht]]);
    p.shadedFill(body, col, mul(col, SH_FELT), light, wt, 0.4);
    p.clip(body, () => p.band(R([[cx - wt - 4 * u, yb - 0.13 * HH], [cx + wt + 4 * u, yb - 0.13 * HH]]), shade(o.jacket, 0.9), 0.14 * HH, 0.8 * u));
    p.poly(body, null, ow);
    const [bx, by] = R([[cx, yb + 1 * u]])[0];
    p.ell(bx, by, 0.45 * W, 0.05 * HH, "#1d1b22", ow, 0, 360, (a * 180) / Math.PI);
  } else if (o.hat === "bonnet") {
    const [bx, by] = R([[cx + (side ? 6 * u : 0), crown + 0.16 * HH]])[0];
    p.arc(bx, by, 0.5 * W, 0.2 * HH, 200, 340, 7 * u, BONNET_BRIM);
    p.arc(bx, by, 0.5 * W + 3.5 * u, 0.2 * HH + 3.5 * u, 200, 340, 1.2 * u);
    const cy = hc + H.b * 0.98;
    p.stroke([[cx - 14 * u, cy - 4 * u], [cx, cy + 2 * u], [cx + 14 * u, cy - 4 * u]], 2 * u, BONNET_BRIM);
  }
};

// ---------------- bodies ----------------
export type Arms = [P2[], P2[]];
/** held prop; for the hammer the number is the strike 0 (raised) .. 1 (struck) */
export type Prop = null | "icecream" | "shako" | ["hammer", number]
  /** phone: 0 = held in front of the chest (glanced at) .. 1 = held to the ear; in-between values interpolate the lift */
  | ["phone", number];

const BUILD: Record<Build, { a: number; torso: number; legs: number; tw: number }> = {
  adult: { a: 118, torso: 1.1, legs: 1.4, tw: 0.8 },
  stout: { a: 118, torso: 1.15, legs: 1.32, tw: 0.92 },
  kid: { a: 112, torso: 0.85, legs: 1.0, tw: 0.72 },
  bro: { a: 118, torso: 1.1, legs: 1.4, tw: 0.84 }, // adult 3.5 HH, torso 0.84 W (soldiers 0.8), V torso (egg -0.07, top tucked under the jaw)
};

export type FrontOpts = {
  phase?: number; expr?: Expr; mode?: "march" | "stroll" | "stand" | "sit" | "fall"; look?: number; blink?: boolean | number; lift?: number;
  prop?: Prop; tilt?: number; headTilt?: number; wave?: number;
  /** canvas angle the key light comes FROM (painted crescent + thick outline side) */
  light?: number; facing?: -1 | 0 | 1; seed?: number;
  /** aviators (outfits with `aviators`): 0 = down over the eyes .. 1 = pushed up onto the hair; animate 0 -> 1 over 6-10 f */
  shades?: number;
  /** hand on the glasses for the push-up, 0..1 (default: follows `shades`, up for the middle of the move) */
  push?: number;
  /** Brock: left hand in the chino pocket (default true) */
  pocket?: boolean;
  /** hand targets [screen-left, screen-right] as offsets from that shoulder in head-heights (+y down); the arm is
   *  solved as two bones with the elbow bent OUTSIDE the silhouette. null = default arm. */
  hands?: [P2 | null, P2 | null];
  /** prop held between / in the hands (drawn in front of the torso) */
  held?: Held;
  /** nod 0..1: the head dips and the face slides down (pitch read in 2D) */
  nod?: number;
};
/** held props: wrench (k = turn angle, rad), bolt cutters (k = jaw opening 0..1), rear bench seat, clipboard
 *  (k = 1 once stamped), rubber stamp (in the screen-right / near hand) */
export type Held = null | { kind: "wrench" | "cutters" | "seat" | "clipboard" | "stamp" | "clipstamp"; k?: number };

const footStroke = (p: Pen, a: P2, b: P2, w: number, col: string) => {
  if (col !== INK) p.stroke([a, b], w + 3, INK);
  p.stroke([a, b], w, col);
};

export const bodyFront = (p: Pen, o: Outfit, opts: FrontOpts) => {
  const { phase = 0, expr = "neutral", mode = "march", look = 0, blink = false, lift = 60, prop = null, tilt = 0, headTilt = 0, wave,
    light = DEF_LIGHT, facing = 0, seed = 1 } = opts;
  const Bd = BUILD[o.build ?? "adult"], skin = o.skin ?? SKIN, two = Math.PI * 2, lid = lidOf(blink);
  const H0 = headBlob(seed, Bd.a, facing), H = o.headHW ? { ...H0, b: H0.a * o.headHW } : H0, W = 2 * H.a, HH = 2 * H.b, u = W / 100;
  const tall = (1 + Bd.torso + Bd.legs) * HH, sole = 975;
  // body bob 5 % (march) / 3 % (stroll) of the height, lowest at contact (phase 0 and 0.5)
  const bob = mode === "march" ? 0.025 * tall * Math.cos(2 * two * phase) : mode === "stroll" ? 0.015 * tall * Math.cos(2 * two * phase) : 0;
  const torsoBot = mode === "sit" ? sole - 0.2 * HH : sole - Bd.legs * HH + bob;
  const chin = torsoBot - Bd.torso * HH, hc = chin - H.b, crown = hc - H.b, hipY = torsoBot - 0.12 * HH;
  const thick = thickAngle(light), ow = 5 * u;
  const legCol = mix(o.pants, INK, o.pj ? 0.3 : 0.55), armCol = mix(o.jacket, INK, 0.5), footCol = o.boots;
  const legW = 5.8 * u, footW = 7.5 * u;
  // ---- legs + feet (not rotated) ----
  p.rot = null;
  if (mode === "sit") {
    for (const side of [-1, 1]) {
      const h: P2 = [300 + side * 15 * u, hipY], k: P2 = [300 + side * 36 * u, hipY + 0.2 * HH], f: P2 = [300 + side * 44 * u, sole - 8 * u];
      p.stroke(curve(h, k, f), legW, legCol);
      footStroke(p, [f[0] - side * 2 * u, f[1]], [f[0] + side * 12 * u, f[1] - 5 * u], footW, footCol);
    }
  } else if (mode === "fall") {
    const legs: [P2, P2, P2][] = [
      [[300 - 15 * u, hipY], [300 - 46 * u, hipY + 0.5 * HH], [300 - 70 * u, hipY + 0.72 * HH]],
      [[300 + 15 * u, hipY], [300 + 50 * u, hipY + 0.45 * HH], [300 + 76 * u, hipY + 0.22 * HH]],
    ];
    legs.forEach(([h, k, f], i) => {
      p.stroke(curve(h, k, f), legW, legCol);
      footStroke(p, f, [f[0] + (i ? 14 : -14) * u, f[1] + (i ? -6 : 4) * u], footW, footCol);
    });
  } else if (o.dress) {
    for (const side of [-1, 1]) {
      const fx = 300 + side * 12 * u, fy = sole - 4 * u;
      p.stroke([[fx, sole - 0.4 * HH], [fx + side * u, fy]], legW, legCol);
      footStroke(p, [fx - side * 3 * u, fy], [fx + side * 12 * u, fy + u], footW, footCol);
    }
  } else {
    const L = mode === "march" ? lift * 1.25 : mode === "stroll" ? lift * 0.55 : 0;
    for (const [side, ph] of [[-1, 0], [1, 0.5]] as const) {
      const up = Math.max(0, Math.sin(two * (phase + ph))) * L;
      const hx = 300 + side * 15 * u, fx = 300 + side * 22 * u, fy = sole - 4 * u - up;
      const k: P2 = [(hx + fx) / 2 + side * (1.5 * u + up * 0.16), (hipY + fy) / 2 - up * 0.08];
      p.stroke(curve([hx, hipY], k, [fx, fy]), legW, legCol);
      footStroke(p, [fx - side * 3 * u, fy], [fx + side * 13 * u, fy + 0.5 * u], footW, footCol);
    }
  }
  // ---- upper body: rotates about the hips (tilt + a small weight-shift sway on every step) ----
  const sway = mode === "march" ? 1.6 * Math.sin(two * phase) : mode === "stroll" ? 1.0 * Math.sin(two * phase) : o.tie && mode === "stand" ? 0.8 * Math.sin(two * phase) : 0;
  const A = tilt + sway;
  p.rot = A ? [rad(A), 300, hipY] : null;
  const dress = !!o.dress && mode !== "sit" && mode !== "fall";
  const tTop = chin - (o.build === "bro" ? 0.14 : 0.25) * HH;
  const T: Blob = { a: ((Bd.tw / 2) * W) / 1.06, b: 0.5 * (torsoBot - tTop), nTop: o.build === "bro" ? 2.6 : 2.2, nBot: 2.6, egg: o.build === "stout" ? 0.17 : o.build === "bro" ? -0.07 : 0.12,
    asym: 0.04 * facing, rot: 0, noise: 0.006, seed: seed + 7 };
  const tcx = 300 + 3 * u * facing, tcy = torsoBot - T.b, tp = blobPts(tcx, tcy, T);
  const sh = (side: number): P2 => [tcx + side * 0.85 * T.a, chin + 0.12 * HH];
  const hang = (side: number, fwd: number): [P2, P2, P2] => {
    const S = sh(side), ex = tcx + side * (1.12 * T.a + 4 * u);
    const hx = ex + side * 3 * u - side * 6 * u * Math.max(0, fwd) + side * 4 * u * Math.max(0, -fwd);
    return [S, [ex, S[1] + 0.48 * HH], [hx, chin + 1.04 * HH - Math.abs(fwd) * 9 * u]];
  };
  const sw = mode === "march" || mode === "stroll" ? Math.sin(two * phase) : 0;
  // rifle at the order: butt by the right hip, held by the hanging right hand, muzzle past the crown
  const R0: P2 = [300 + 47 * u, torsoBot + 0.12 * HH], R1: P2 = [300 + 64 * u, crown - 0.32 * HH];
  const rifle = !!o.rifle && (mode === "march" || mode === "stand" || mode === "stroll");
  type Arm = { pts: [P2, P2, P2]; front: boolean };
  const arms: Arm[] = [];
  if (mode === "sit") for (const side of [-1, 1]) arms.push({ pts: [sh(side), [tcx + side * (1.1 * T.a + 6 * u), sh(side)[1] + 0.4 * HH], [tcx + side * (1.2 * T.a + 10 * u), torsoBot + 0.04 * HH]], front: false });
  else if (mode === "fall") for (const side of [-1, 1]) arms.push({ pts: [sh(side), [tcx + side * (1.15 * T.a + 12 * u), sh(side)[1] - 0.25 * HH], [tcx + side * (1.3 * T.a + 24 * u), sh(side)[1] - 0.68 * HH]], front: false });
  else if (!o.vest && !o.pj && opts.hands) {
    const l1 = 0.48 * HH, l2 = 0.46 * HH;
    for (const [i, side] of [[0, -1], [1, 1]] as const) {
      const hd = opts.hands[i], S = sh(side);
      if (!hd) { arms.push({ pts: hang(side, side * sw), front: false }); continue; }
      const pts = armIK(S, [S[0] + hd[0] * HH, S[1] + hd[1] * HH], l1, l2, (a, b) => (side * (a[0] - b[0]) > 0 ? a : b));
      arms.push({ pts, front: !!opts.held || hd[1] < 0.5 });
    }
  }
  else if (!o.vest && !o.pj) {
    arms.push({ pts: prop === "shako" ? hang(-1, 0) : hang(-1, -sw), front: false });
    if (rifle) {
      const G = lerp2(R0, R1, 0.1);
      arms.push({ pts: [sh(1), [tcx + 1.12 * T.a + 5 * u, sh(1)[1] + 0.45 * HH], G], front: false });
    } else if (wave !== undefined) {
      const S = sh(1);
      arms.push({ pts: [S, [tcx + 1.1 * T.a + 10 * u + 3 * u * wave, S[1] - 0.22 * HH], [tcx + 1.18 * T.a + 16 * u + 12 * u * wave, S[1] - 0.6 * HH]], front: false });
    } else if (prop === "icecream") {
      const S = sh(1);
      arms.push({ pts: [S, [tcx + 1.05 * T.a + 4 * u, S[1] + 0.45 * HH], [tcx + 0.5 * T.a, S[1] + 0.4 * HH]], front: true });
    } else if (Array.isArray(prop) && prop[0] === "hammer") {
      const S = sh(1), k = clamp(prop[1], 0, 1);
      const E = lerp2([tcx + 1.1 * T.a + 10 * u, S[1] - 0.15 * HH], [tcx + 1.2 * T.a + 10 * u, S[1] + 0.3 * HH], k);
      const Hd = lerp2([tcx + 1.15 * T.a + 14 * u, S[1] - 0.55 * HH], [tcx + 1.45 * T.a + 22 * u, S[1] + 0.35 * HH], k);
      arms.push({ pts: [S, E, Hd], front: true });
    } else arms.push({ pts: hang(1, sw), front: false });
  }
  const drawArm = (a: Arm) => { p.stroke(opts.hands ? bentPts(a.pts) : curve(a.pts[0], a.pts[1], a.pts[2]), 5.2 * u, armCol); p.dot(a.pts[2][0], a.pts[2][1], 5.5 * u); };
  // ---- Brock: arms worked out in final canvas coordinates (body sway about the hips, head tilt about the chin) ----
  const bro = (!!o.vest || !!o.pj) && mode !== "sit" && mode !== "fall";
  const Ah = A + headTilt, [cpx, cpy] = rotAbout([300, chin], rad(A), [300, hipY]);
  const bodyF = (q: P2): P2 => (A ? rotAbout(q, rad(A), [300, hipY]) : q);
  const headF = (q: P2): P2 => { const r = Ah ? rotAbout(q, rad(Ah), [300, chin]) : q; return [r[0] + cpx - 300, r[1] + cpy - chin]; };
  const BF = (t: [P2, P2, P2]): [P2, P2, P2] => [bodyF(t[0]), bodyF(t[1]), bodyF(t[2])];
  const L3 = (a: [P2, P2, P2], b: [P2, P2, P2], k: number): [P2, P2, P2] => [lerp2(a[0], b[0], k), lerp2(a[1], b[1], k), lerp2(a[2], b[2], k)];
  const shadesS = clamp(opts.shades ?? 0, 0, 1), shK = shadeLift(shadesS);
  const pushW = clamp(opts.push ?? Math.min(shadesS, 1 - shadesS) * 4, 0, 1);
  const phoneK = Array.isArray(prop) && prop[0] === "phone" ? clamp(prop[1], 0, 1) : -1;
  const beltY = torsoBot - 0.25 * HH, vx = tcx + 1.5 * u * facing;
  const slit = (sd: number): [P2, P2] => [[tcx + sd * 0.5 * T.a, beltY + 2 * u], [tcx + sd * 0.76 * T.a, beltY + 0.13 * HH]];
  let pocketArm: [P2, P2, P2] | null = null, rightArm: [P2, P2, P2] | null = null, rightLayer: "behind" | "front" | "head" = "behind";
  let phoneAt: [number, number, number] | null = null;
  if (bro) {
    // hand in the side pocket: short upper arm down the flank, elbow just outside it, forearm angled in to the hip
    const pk = lerp2(...slit(-1), 0.42);
    pocketArm = opts.pocket === false ? BF(hang(-1, -sw)) : BF([sh(-1), [tcx - (1.04 * T.a + 5 * u), chin + 0.47 * HH], pk]);
    let rest = BF(hang(1, sw));
    if (phoneK >= 0) {
      const S = sh(1), glance = BF([S, [tcx + 1.16 * T.a + 6 * u, S[1] + 0.46 * HH], [tcx + 0.42 * T.a, chin + 0.5 * HH]]);
      const ear: [P2, P2, P2] = [bodyF(S), bodyF([tcx + 1.3 * T.a + 16 * u, chin + 0.36 * HH]), headF([300 + 0.9 * H.a, hc + 14 * u])];
      rest = L3(glance, ear, phoneK);
      const pe = headF([300 + 0.95 * H.a, hc + 1 * u]);
      const off = lerp2([-1 * u, -12 * u], [pe[0] - ear[2][0], pe[1] - ear[2][1]], phoneK);
      phoneAt = [rest[2][0] + off[0], rest[2][1] + off[1], -0.22 + (0.34 + rad(Ah)) * phoneK];
      rightLayer = phoneK > 0.5 ? "head" : "front";
    }
    if (pushW > 0) {
      // bent arm on the screen-right side of the head: elbow out beside the head (outside the silhouette), forearm in
      // along the lens / bridge band, hand dot on the bridge. The lenses cover the eyes wherever the forearm crosses them;
      // the hand travels rest -> beside the head -> bridge (and back), never sweeping across the face.
      const sq = 1 - 0.48 * shK, gyc = hc + u + (UP_Y * H.b - u) * shK, by = gyc - 7.4 * u * sq, gx = 300 + 7 * u * facing * (1 - 0.45 * shK);
      const S = sh(1);
      const elbow = headF([300 + 1.42 * H.a, by + 12 * u]);
      const out: [P2, P2, P2] = [bodyF(S), headF([300 + 1.5 * H.a, by + 0.42 * H.b]), headF([300 + 1.16 * H.a, by + 6 * u])];
      const push: [P2, P2, P2] = [bodyF(S), elbow, headF([gx + 2 * u, by + 0.5 * u])];
      rest = pushW < 0.5 ? L3(rest, out, smoothK(pushW * 2)) : L3(out, push, smoothK(pushW * 2 - 1));
      rightLayer = "head";
      if (pushW > 0.25) phoneAt = null;
    }
    const l1 = 0.48 * HH, l2 = 0.46 * HH, hs = opts.hands;
    if (hs?.[1] && pushW <= 0) {
      const S = sh(1);
      rest = BF(armIK(S, [S[0] + hs[1][0] * HH, S[1] + hs[1][1] * HH], l1, l2, (a, b) => (a[0] > b[0] ? a : b)));
      rightLayer = hs[1][0] < -0.1 ? "front" : "behind"; // hand reaching across the chest is in front of it
    }
    if (hs?.[0]) { const S = sh(-1); pocketArm = BF(armIK(S, [S[0] + hs[0][0] * HH, S[1] + hs[0][1] * HH], l1, l2, (a, b) => (a[0] < b[0] ? a : b))); }
    rightArm = rest;
  }
  const armShirt = o.pj ? o.jacket : o.shirt ?? "#F4F1EA", fore = o.pj ? null : mix(skin, INK, 0.42);
  const noPocket = opts.pocket === false || !!opts.hands?.[0];
  const broArm = (pts: [P2, P2, P2], part: "all" | "upper" | "lower", hand = true) => {
    const r = p.rot; p.rot = null; sleeve(p, pts, armShirt, fore, u, part, hand); p.rot = r;
  };
  const broPhone = () => { if (phoneAt) { const r = p.rot; p.rot = null; phone(p, phoneAt[0], phoneAt[1], phoneAt[2], u); p.rot = r; } };
  // behind the body: rifle, sword, arms
  if (rifle) {
    p.band([R0, R1], "#7a4b2a", 5 * u, 1.5 * u, "round");
    p.band([lerp2(R0, R1, 0.6), R1], "#8d949c", 2.4 * u, 1.2 * u, "round");
  }
  if (o.sword && mode !== "sit") {
    const s0: P2 = [tcx - 0.75 * T.a, torsoBot - 0.2 * HH];
    p.band([s0, [s0[0] - Math.sin(rad(25)) * 0.8 * HH, s0[1] + Math.cos(rad(25)) * 0.8 * HH]], "#c9ccd2", 3 * u, 1.2 * u, "round");
  }
  for (const a of arms) if (!a.front) drawArm(a);
  if (pocketArm) { const r = p.rot; p.rot = null; sleeve(p, pocketArm, armShirt, noPocket ? fore : null, u, "upper"); p.rot = r; }
  if (rightArm && rightLayer === "behind") broArm(rightArm, "all");
  // torso / dress: shaded fill -> clothing clipped to it -> thick-thin ink ring
  if (dress) {
    const D: Blob = { a: 0.5 * W * 0.98, b: 0.5 * ((sole - 0.35 * HH) - (chin - 0.2 * HH)), nTop: 2.0, nBot: 3.0, egg: 0.35, asym: 0.03 * facing, rot: 0, noise: 0.006, seed: seed + 9 };
    const dp = blobPts(300, sole - 0.35 * HH - D.b, D);
    p.gradFill(dp, o.dress!, mul(o.dress!, SH_CLOTH), light);
    p.inkRing(dp, ow, thick);
    const Sw: Blob = { a: 0.37 * W, b: 0.3 * HH, nTop: 2.2, nBot: 2.4, egg: 0.1, asym: 0, rot: 0, noise: 0.006, seed: seed + 8 };
    const sp = blobPts(300, chin + 0.12 * HH, Sw);
    p.gradFill(sp, o.jacket, mul(o.jacket, SH_CLOTH), light);
    p.inkRing(sp, ow * 0.9, thick);
  } else if (o.pj) {
    // striped pajama top + trousers in one fabric: vertical pinstripes, drawstring waist, notched collar, 3 buttons
    const big = 2 * T.a, waist = torsoBot - 0.22 * HH;
    p.gradFill(tp, o.jacket, mul(o.jacket, [0.8, 0.82, 0.92]), light);
    p.clip(tp, () => {
      for (let x = tcx - big; x < tcx + big; x += 11 * u) p.stroke([[x, chin - 0.3 * HH], [x, torsoBot + 20 * u]], 2.6 * u, o.pj!);
      p.stroke(curve([tcx - big, waist], [tcx, waist + 4 * u], [tcx + big, waist], 10), 1.6 * u);
      p.stroke([[vx + 1 * u, chin + 8 * u], [vx, waist - 2 * u]], 1.5 * u);
      for (let i = 0; i < 3; i++) { const y = chin + 0.22 * HH + i * 0.2 * HH; p.dot(vx + 3 * u, y, 3 * u, INK); p.dot(vx + 3 * u, y, 2.1 * u, "#F4F1EA"); }
    });
    for (const sd of [-1, 1]) p.poly([[vx + sd * 1.5 * u, chin - 2 * u], [vx + sd * 17 * u, chin - 3 * u], [vx + sd * 13 * u, chin + 9 * u], [vx + sd * 5 * u, chin + 16 * u]], o.jacket, 1.6 * u);
    p.inkRing(tp, ow, thick);
  } else if (o.vest) {
    // white shirt -> quilted navy vest panels around a V opening -> chinos + belt -> collar wings -> power tie -> ink ring
    const shirt = o.shirt ?? "#F4F1EA", big = 2 * T.a, vy = chin + 0.6 * HH;
    p.gradFill(tp, shirt, mul(shirt, [0.84, 0.83, 0.92]), light);
    p.clip(tp, () => {
      for (const sd of [-1, 1]) {
        const panel: P2[] = [[vx + sd * 11 * u, chin - 0.3 * HH], [vx + sd * 11 * u, chin - 2 * u], [vx, vy], [vx, beltY], [tcx + sd * big, beltY], [tcx + sd * big, chin - 0.3 * HH]];
        p.clip(panel, () => {
          p.gradFill(tp, o.jacket, mul(o.jacket, SH_CLOTH), light);
          quilt(p, tcx - big, tcx + big, [chin + 0.3 * HH, chin + 0.52 * HH, chin + 0.72 * HH], o.jacket, u);
        });
        p.stroke([[vx + sd * 11 * u, chin - 2 * u], [vx, vy], [vx, beltY]], 1.8 * u);
      }
      p.clip([[tcx - big, beltY], [tcx + big, beltY], [tcx + big, torsoBot + 20 * u], [tcx - big, torsoBot + 20 * u]], () => {
        p.gradFill(tp, o.pants, mul(o.pants, SH_CLOTH), light);
        for (const sd of [-1, 1]) p.stroke(slit(sd), 1.6 * u);
      });
      p.band([[tcx - big, beltY], [tcx + big, beltY]], "#2b211f", 3.6 * u, 0.8 * u);
    });
    for (const sd of [-1, 1]) p.poly([[vx + sd * 2.5 * u, chin - 3 * u], [vx + sd * 15 * u, chin - 4 * u], [vx + sd * 9 * u, chin + 11 * u]], shirt, 1.5 * u);
    p.inkRing(tp, ow, thick);
    powerTie(p, vx, chin + 1 * u, torsoBot - 0.13 * HH, rad(2.5 * Math.sin(two * phase - 0.9)), o.tie ?? "#E2452F", light, u);
  } else {
    p.gradFill(tp, o.jacket, mul(o.jacket, SH_CLOTH), light);
    p.clip(tp, () => {
      if (o.hivis) hivisFront(p, tcx, chin, torsoBot, T.a, HH, u, o, light);
      if (o.badge) {
        const bx = tcx - 0.45 * T.a, by = chin + 0.3 * HH;
        p.poly([[bx - 6 * u, by - 7 * u], [bx + 6 * u, by - 7 * u], [bx + 6 * u, by + 2 * u], [bx, by + 8 * u], [bx - 6 * u, by + 2 * u]], "#E8C45A", 1.6 * u);
        p.stroke([[tcx - 2 * T.a, torsoBot - 0.26 * HH], [tcx + 2 * T.a, torsoBot - 0.26 * HH]], 4.5 * u, "#1d2235");
      }
      if (o.belt) {
        for (const s of [-1, 1]) p.band([[tcx - s * 0.75 * T.a, chin - 0.05 * HH], [tcx + s * 0.8 * T.a, torsoBot - 0.1 * HH]], o.belt!, 5.5 * u, 1.8 * u);
        const xc = tcx + 0.025 * T.a, yc = chin - 0.05 * HH + (torsoBot - 0.1 * HH - (chin - 0.05 * HH)) * (0.75 / 1.55);
        p.poly([[xc - 3.5 * u, yc - 3.5 * u], [xc + 3.5 * u, yc - 3.5 * u], [xc + 3.5 * u, yc + 3.5 * u], [xc - 3.5 * u, yc + 3.5 * u]], "#d9dde0", 1.5 * u);
      }
      if (o.sash) p.band([[tcx - 1.3 * T.a, torsoBot - 0.32 * HH], [tcx + 1.3 * T.a, torsoBot - 0.32 * HH]], o.sash, 0.13 * HH, 1.8 * u);
      for (let i = 0; i < (o.hivis ? 0 : 4); i++) {
        const y = chin + 0.12 * HH + i * 0.2 * HH;
        if (o.sash && Math.abs(y - (torsoBot - 0.32 * HH)) < 0.08 * HH) continue;
        p.dot(tcx + 2 * u * facing, y, 2.2 * u + 0.8 * u, INK); p.dot(tcx + 2 * u * facing, y, 2.2 * u, o.buttons ?? shade(o.jacket, 0.7));
      }
    });
    if (o.sash) { const s = facing || 1; p.poly([[tcx + s * 0.55 * T.a, torsoBot - 0.3 * HH], [tcx + s * 0.75 * T.a, torsoBot + 0.05 * HH], [tcx + s * 0.45 * T.a, torsoBot + 0.02 * HH]], o.sash, 1.6 * u); }
    p.inkRing(tp, ow, thick);
  }
  // in front of the body: hands holding props
  if (opts.held && !bro) {
    const lh = arms[0]?.pts[2] ?? [300 - 40 * u, chin + 0.9 * HH], rh = arms[1]?.pts[2] ?? [300 + 40 * u, chin + 0.9 * HH];
    heldFront(p, opts.held, lh, rh, u);
  }
  if (pocketArm) {
    if (noPocket) broArm(pocketArm, "lower");
    else { const r = p.rot; p.rot = null; sleeve(p, pocketArm, armShirt, null, u, "lower", false); p.rot = r; }
    if (!noPocket) { const r = p.rot; p.rot = A ? [rad(A), 300, hipY] : null; p.stroke(slit(-1), 1.8 * u); p.rot = r; }
  }
  if (rightArm && rightLayer === "front") { broArm(rightArm, "all"); broPhone(); if (phoneAt) { const r = p.rot; p.rot = null; p.dot(rightArm[2][0], rightArm[2][1], 5.5 * u); p.rot = r; } }
  for (const a of arms) if (a.front) {
    drawArm(a);
    const [hx, hy] = a.pts[2];
    if (prop === "icecream") {
      p.poly([[hx - 8 * u, hy - 12 * u], [hx + 8 * u, hy - 12 * u], [hx, hy + 7 * u]], "#e0a35a", 1.8 * u);
      p.ell(hx, hy - 19 * u, 11 * u, 10 * u, "#f7c6d9", 2.2 * u);
      p.dot(hx, hy, 5.5 * u);
    } else if (Array.isArray(prop) && prop[0] === "hammer") {
      const ang = rad(-70 + 105 * clamp(prop[1], 0, 1));
      const Rh = (pts: P2[]) => rotPts(pts, ang, hx, hy);
      p.band(Rh([[hx, hy + 12 * u], [hx, hy - 44 * u]]), "#8a5a34", 5 * u, 1.5 * u, "round");
      p.poly(Rh([[hx - 12 * u, hy - 58 * u], [hx + 20 * u, hy - 58 * u], [hx + 20 * u, hy - 42 * u], [hx - 12 * u, hy - 42 * u]]), "#7d848c", 2.2 * u);
      p.dot(hx, hy, 5.5 * u);
    }
  }
  if (prop === "shako") { // carried by the left hand
    const [hx, hy] = arms[0].pts[2];
    p.poly([[hx - 14 * u, hy + 3 * u], [hx + 14 * u, hy + 3 * u], [hx + 16 * u, hy + 30 * u], [hx - 16 * u, hy + 30 * u]], "#3a3d47", 2.2 * u);
    p.ell(hx, hy + 31 * u, 3.5 * u, 3.5 * u, "#2b7a4b", 1.5 * u);
    p.dot(hx, hy, 5.5 * u);
  }
  // ---- head: rotates with the body, plus its own tilt about the chin ----
  p.rot = Ah ? [rad(Ah), 300, chin, cpx - 300, cpy - chin] : null;
  const nod = clamp(opts.nod ?? 0, 0, 1), hc2 = hc + 4 * u * nod, fc = hc2 + 7 * u * nod;
  hatBehind(p, o, H, 300, hc2, light, thick, ow, false);
  const hp = blobPts(300, hc2, H);
  p.shadedFill(hp, skin, mul(skin, SH_SKIN), light, H.a);
  p.inkRing(hp, ow, thick);
  hatOn(p, o, hp, H, 300, hc2, light, seed, facing, false);
  if (o.hat === "slick") p.inkRing(hp, ow, thick); // the hair is painted inside the head: put the outline back on top
  const brim = !!o.hat && o.hat !== "hair" && o.hat !== "bonnet" && o.hat !== "cap" && o.hat !== "slick";
  faceFront(p, 300, fc, W, expr, facing, look, lid, brim, skin, o.moustache, o.build === "stout", !!o.aviators && shK < 0.1);
  if (o.aviators) aviatorsFront(p, 300, fc, H.a, H.b, W, facing, shadesS);
  p.rot = null;
  if (rightArm && rightLayer === "head") { broPhone(); broArm(rightArm, "all"); }
};

export type SideOpts = {
  phase?: number; expr?: Expr; mode?: "march" | "stand" | "swing" | "push"; blink?: boolean | number; stomp?: number; pose?: number;
  /** step length as a multiple of 0.8 m (370 units): matches 1.6 m/s at 2 steps/s; scale by the view's foreshortening */
  stride?: number; light?: number; seed?: number;
  /** push mode: where the hands land at pose 1, in final canvas units (e.g. the swing kid's back) */
  hand?: [number, number];
  /** aviators: 0 = down .. 1 = up on the hair (outfits with `aviators`) */
  shades?: number;
  /** hand targets [near, far] as offsets from the shoulder in head-heights (+x forward, +y down); elbows bend down */
  hands?: [P2, P2];
  held?: Held;
  /** upper-body lean in degrees (+ = forward), overrides the walk lean */
  lean?: number;
  /** knee bend 0..1 (stand mode): hips drop, feet split */
  crouch?: number;
};

/** two-bone leg, knee bending forward (+x) */
const ik = (hip: P2, ank: P2, l1: number, l2: number): P2 => {
  const dx = ank[0] - hip[0], dy = ank[1] - hip[1], d = clamp(Math.hypot(dx, dy), 1, l1 + l2 - 0.01);
  const A = Math.acos(clamp((l1 * l1 + d * d - l2 * l2) / (2 * l1 * d), -1, 1)), k = Math.atan2(dy, dx) - A;
  return [hip[0] + l1 * Math.cos(k), hip[1] + l1 * Math.sin(k)];
};

/** hip height of the seated kid in `swing` mode (design units); swingKid seats the torso bottom on the plank */
const SWING_HIP = 733;

/** side view facing screen-right; march footfalls land at phase 0 (near foot) and 0.5 (far foot), like the front view.
 *  The stance foot is planted: it slides back at exactly the walking speed while the hip rises and falls over it. */
export const bodySide = (p: Pen, o: Outfit, opts: SideOpts) => {
  const { phase = 0, expr = "neutral", mode = "march", blink = false, stomp = 1, pose = 0, stride = 1, light = DEF_LIGHT, seed = 1 } = opts;
  const Bd = BUILD[o.build ?? "adult"], skin = o.skin ?? SKIN, two = Math.PI * 2, lid = lidOf(blink);
  const H0: Blob = { ...headBlob(seed, Bd.a, 1), asym: 0.12, rot: rad(3 + 3 * (rnd(seed, 7) - 0.5)) };
  const H = o.headHW ? { ...H0, b: H0.a * o.headHW } : H0;
  const W = 2 * H.a, HH = 2 * H.b, u = W / 100, sole = 975, ankY = sole - 4 * u;
  const thick = thickAngle(light), ow = 5 * u;
  const legLen = (Bd.legs + 0.12) * HH - 4 * u, l1 = legLen / 2, l2 = legLen / 2;
  const nearCol = mix(o.pants, INK, 0.55), farCol = mix(o.pants, INK, 0.75), footCol = o.boots;
  type LegS = { ank: P2; pitch: number; near: boolean };
  const legs: LegS[] = [];
  let hipY = ankY - legLen * 0.995, lean = 0, nearFwd = 0;
  if (mode === "march") {
    const S = 370 * stride, liftH = Math.max(22, 40 + 70 * (stomp - 1));
    const st = (ph: number) => {
      const c = (((phase + ph) % 1) + 1) % 1;
      if (c < 0.5) { const s = c / 0.5; return { x: S / 2 - S * s, h: 0, stance: true, s }; }
      const s = (c - 0.5) / 0.5; // swing: cycloid in world space, so the foot leaves and lands at zero ground speed
      return { x: -S / 2 + S * s - (S / Math.PI) * Math.sin(2 * Math.PI * s), h: liftH * Math.sin(Math.PI * s), stance: false, s };
    };
    const nL = st(0), fL = st(0.5), stance = nL.stance ? nL : fL;
    const Leff = legLen * (1 - 0.035 * Math.sin(Math.PI * stance.s));
    hipY = ankY - Math.sqrt(Math.max(1, Leff * Leff - stance.x * stance.x));
    for (const [L, near] of [[fL, false], [nL, true]] as const)
      legs.push({ ank: [300 + L.x, ankY - L.h], pitch: L.stance ? 0 : rad(35 * Math.sin(Math.PI * L.s) * (1 - 1.6 * L.s)), near });
    lean = 4 + 3 * Math.cos(2 * two * phase); // 7 deg at contact, 1 deg at passing
    nearFwd = nL.x / (S / 2);
  } else if (mode === "push") {
    hipY = ankY - 0.87 * legLen;
    legs.push({ ank: [300 - 0.5 * legLen, ankY], pitch: rad(-8), near: false }, { ank: [300 + 0.32 * legLen, ankY], pitch: 0, near: true });
    lean = 14 * pose;
  } else if (mode === "swing") {
    hipY = SWING_HIP;
    const a = rad(60 * pose);
    for (const [dx, near] of [[-6, false], [0, true]] as const) {
      const knee: P2 = [300 + l1 * 0.98 + dx * u, hipY + 6 * u];
      legs.push({ ank: [knee[0] + l2 * Math.sin(a), knee[1] + l2 * Math.cos(a)], pitch: -a * 0.5, near });
    }
  } else {
    const cr = clamp(opts.crouch ?? 0, 0, 1);
    hipY = ankY - legLen * (0.995 - 0.17 * cr);
    legs.push({ ank: [300 - (4 + 18 * cr) * u, ankY], pitch: 0, near: false }, { ank: [300 + (4 + 20 * cr) * u, ankY], pitch: 0, near: true });
  }
  if (opts.lean !== undefined) lean = opts.lean;
  const torsoBot = hipY + 0.12 * HH, chin = torsoBot - Bd.torso * HH, hc = chin - H.b, crown = hc - H.b, hip: P2 = [300, hipY];
  p.rot = null;
  for (const L of legs) {
    const knee = mode === "swing" ? ([300 + l1 * 0.98 + (L.near ? 0 : -6 * u), hipY + 6 * u] as P2) : ik(hip, L.ank, l1, l2);
    const hp0: P2 = [300 + (L.near ? 0 : -5 * u), hipY];
    p.stroke([hp0, knee, L.ank], 5.8 * u, L.near ? nearCol : farCol);
    const c = Math.cos(L.pitch), s = Math.sin(L.pitch);
    footStroke(p, [L.ank[0] - 3 * u * c, L.ank[1] - 3 * u * s], [L.ank[0] + 13 * u * c, L.ank[1] + 13 * u * s + 0.5 * u],
      7.5 * u, L.near ? footCol : footCol === INK ? INK : shade(footCol, 0.82));
  }
  // ---- upper body leans about the hip ----
  p.rot = lean ? [rad(lean), 300, hipY] : null;
  const T: Blob = { a: (o.build === "stout" ? 0.36 : o.build === "bro" ? 0.33 : 0.31) * W, b: 0.5 * (torsoBot - (chin - 0.25 * HH)), nTop: 2.2, nBot: 2.5, egg: 0.1, asym: 0.06,
    rot: 0, noise: 0.006, seed: seed + 7 };
  const tcx = 300 + 2 * u, tcy = torsoBot - T.b, tp = blobPts(tcx, tcy, T);
  const armCol = mix(o.jacket, INK, 0.5), farArm = mix(o.jacket, INK, 0.68);
  const S: P2 = [tcx + 0.05 * T.a, chin + 0.14 * HH], aLen = 0.95 * HH;
  const swingArm = (ang: number): [P2, P2, P2] => {
    const e: P2 = [S[0] + Math.sin(ang) * aLen * 0.5, S[1] + Math.cos(ang) * aLen * 0.5], a2 = ang + rad(16) * Math.sign(ang || 1);
    return [S, e, [e[0] + Math.sin(a2) * aLen * 0.5, e[1] + Math.cos(a2) * aLen * 0.5]];
  };
  const rifle = !!o.rifle && (mode === "march" || mode === "stand");
  const B0: P2 = [tcx + 0.72 * T.a, chin + 0.58 * HH], B1: P2 = [tcx - 0.95 * T.a - 22 * u, crown - 0.4 * HH];
  let near: [P2, P2, P2], far: [P2, P2, P2] | null;
  if (mode === "swing") { near = [S, [S[0] + 12 * u, S[1] - 0.16 * HH], [300 + 6 * u, chin - 0.3 * HH]]; far = [S, [S[0] + 8 * u, S[1] - 0.18 * HH], [300 + 2 * u, chin - 0.36 * HH]]; }
  else if (mode === "push") {
    const reach = 0.55 * HH + 0.45 * HH * pose;
    let hN: P2 = [S[0] + reach, S[1] + 0.06 * HH];
    if (opts.hand) {
      // target is in final canvas units; the arm is drawn inside the lean rotation, so undo it
      const th = -rad(lean), dx = opts.hand[0] - 300, dy = opts.hand[1] - hipY;
      const tg: P2 = [300 + dx * Math.cos(th) - dy * Math.sin(th), hipY + dx * Math.sin(th) + dy * Math.cos(th)];
      hN = [hN[0] + (tg[0] - hN[0]) * pose, hN[1] + (tg[1] - hN[1]) * pose];
    }
    near = [S, [(S[0] + hN[0]) / 2, (S[1] + hN[1]) / 2 + 0.06 * HH], hN];
    far = [S, [(S[0] + hN[0]) / 2 - 4 * u, (S[1] + hN[1]) / 2 - 0.02 * HH], [hN[0] - 6 * u, hN[1] - 0.08 * HH]];
  } else if (rifle) { near = [S, [S[0] - 4 * u, S[1] + 0.42 * HH], B0]; far = mode === "march" ? swingArm(rad(30) * nearFwd) : swingArm(0); }
  else { near = swingArm(rad(-30) * nearFwd); far = mode === "march" ? swingArm(rad(30) * nearFwd) : null; }
  if (opts.hands) {
    const l1 = 0.48 * HH, l2 = 0.46 * HH, low = (a: P2, b: P2) => (a[1] > b[1] ? a : b);
    near = armIK(S, [S[0] + opts.hands[0][0] * HH, S[1] + opts.hands[0][1] * HH], l1, l2, low);
    const Sf: P2 = [S[0] - 4 * u, S[1] - 2 * u];
    far = armIK(Sf, [Sf[0] + opts.hands[1][0] * HH, Sf[1] + opts.hands[1][1] * HH], l1, l2, low);
  }
  const limb = (a: [P2, P2, P2]) => (opts.hands ? bentPts(a) : curve(a[0], a[1], a[2]));
  const skinArm = mix(skin, INK, 0.42);
  if (far) {
    if (o.vest) sleeve(p, far, shade(o.shirt ?? "#F4F1EA", 0.8), mix(skinArm, INK, 0.3), u);
    else { p.stroke(limb(far), 5.2 * u, farArm); p.dot(far[2][0], far[2][1], 5.5 * u); }
  }
  p.gradFill(tp, o.jacket, mul(o.jacket, SH_CLOTH), light);
  if (o.vest) p.clip(tp, () => {
    const beltY = torsoBot - 0.25 * HH, big = 2 * T.a;
    quilt(p, tcx - big, tcx + big, [chin + 0.3 * HH, chin + 0.52 * HH, chin + 0.72 * HH], o.jacket, u);
    p.poly([[tcx + 0.55 * T.a, chin - 0.3 * HH], [tcx + 2 * T.a, chin - 0.3 * HH], [tcx + 2 * T.a, chin + 0.55 * HH], [tcx + 0.8 * T.a, chin + 0.55 * HH]], o.shirt ?? "#F4F1EA", 1.8 * u);
    p.clip([[tcx - big, beltY], [tcx + big, beltY], [tcx + big, torsoBot + 20 * u], [tcx - big, torsoBot + 20 * u]], () => p.gradFill(tp, o.pants, mul(o.pants, SH_CLOTH), light));
    p.band([[tcx - big, beltY], [tcx + big, beltY]], "#2b211f", 3.6 * u, 0.8 * u);
  });
  else p.clip(tp, () => {
    if (o.hivis) hivisSide(p, tcx, chin, torsoBot, T.a, HH, u, o, light);
    if (o.badge) {
      p.stroke([[tcx - 2 * T.a, torsoBot - 0.26 * HH], [tcx + 2 * T.a, torsoBot - 0.26 * HH]], 4.5 * u, "#1d2235");
      const bx = tcx + 0.55 * T.a, by = chin + 0.3 * HH;
      p.poly([[bx - 5 * u, by - 6 * u], [bx + 5 * u, by - 6 * u], [bx + 5 * u, by + 2 * u], [bx, by + 7 * u], [bx - 5 * u, by + 2 * u]], "#E8C45A", 1.5 * u);
    }
    if (o.belt) p.band([[tcx - 0.65 * T.a, chin - 0.05 * HH], [tcx + 0.75 * T.a, torsoBot - 0.1 * HH]], o.belt!, 5.5 * u, 1.8 * u);
    if (o.sash) p.band([[tcx - 1.3 * T.a, torsoBot - 0.32 * HH], [tcx + 1.3 * T.a, torsoBot - 0.32 * HH]], o.sash, 0.13 * HH, 1.8 * u);
    if (!o.dress && !o.hivis) for (let i = 0; i < 3; i++) { const y = chin + 0.16 * HH + i * 0.24 * HH; p.dot(tcx + 0.8 * T.a, y, 3 * u, INK); p.dot(tcx + 0.8 * T.a, y, 2.2 * u, o.buttons ?? shade(o.jacket, 0.7)); }
  });
  p.inkRing(tp, ow, thick);
  if (o.tie) { // the power tie hangs off the chest in profile and swings with the step
    const x0 = tcx + 0.86 * T.a, y0 = chin + 0.04 * HH, sw = rad(2.5 * Math.sin(two * phase - 0.9) - lean);
    p.poly(rotPts([[x0 - 2 * u, y0], [x0 + 3 * u, y0], [x0 + 6 * u, torsoBot - 0.2 * HH], [x0 + 2 * u, torsoBot - 0.13 * HH], [x0 - 1 * u, torsoBot - 0.2 * HH]], sw, x0, y0), o.tie, 1.8 * u);
  }
  if (rifle) {
    p.band([B0, B1], "#7a4b2a", 5 * u, 1.5 * u, "round");
    p.band([lerp2(B0, B1, 0.6), B1], "#8d949c", 2.4 * u, 1.2 * u, "round");
  }
  if (opts.held) heldSide(p, opts.held, near[2], far ? far[2] : near[2], u);
  if (o.vest) sleeve(p, near, o.shirt ?? "#F4F1EA", skinArm, u);
  else { p.stroke(limb(near), 5.2 * u, armCol); p.dot(near[2][0], near[2][1], 5.5 * u); }
  // ---- head ----
  const hx = 300 + 4 * u;
  hatBehind(p, o, H, hx, hc, light, thick, ow, true);
  const hp = blobPts(hx, hc, H);
  p.shadedFill(hp, skin, mul(skin, SH_SKIN), light, H.a);
  p.inkRing(hp, ow, thick);
  hatOn(p, o, hp, H, hx, hc, light, seed, 1, true);
  if (o.hat === "slick") p.inkRing(hp, ow, thick);
  const brim = !!o.hat && o.hat !== "hair" && o.hat !== "bonnet" && o.hat !== "cap" && o.hat !== "slick";
  const shS = clamp(opts.shades ?? 0, 0, 1);
  faceSide(p, hx, hc, W, expr, lid, brim, skin, o.moustache, o.build === "stout", !!o.aviators && shadeLift(shS) < 0.1);
  if (o.aviators) aviatorsSide(p, hx, hc, H.a, H.b, W, shS);
  p.rot = null;
};

/** rope + seat + seated kid on a 700 x 2300 canvas; the pivot is design (350, 20); kid drawn at 0.92 scale */
export const swingKid = (p: Pen, o: Outfit, kick: number, expr: Expr, light = DEF_LIGHT, blink: number = 0) => {
  const rope = 1830, k = 1.1, HH = 2 * headBlob(5, BUILD[o.build ?? "adult"].a, 1).b;
  // two ropes from the pivot to the ends of a wide plank, the kid framed between them: a single rope behind the kid
  // ended at the cap and read as a hanging. Far rope behind the kid, near rope drawn over (clear of the face).
  const seat = rope + 18, x0 = 150, x1 = 550;
  p.line([[350, 20], [x0 + 16, seat + 4]], "#a07a4c", 10);
  p.poly(rrect(x0, seat, x1, seat + 36, 10), "#b5653f", 9);
  const g = p.g;
  g.save();
  g.translate(350 - 300 * k, rope + 18 - (SWING_HIP + 0.12 * HH) * k);
  g.scale(k, k);
  bodySide(new Pen(g), o, { expr, mode: "swing", pose: kick, light, seed: 5, blink });
  g.restore();
  p.line([[350, 20], [x1 - 16, seat + 4]], "#a07a4c", 10);
};

// ---------------- effects ----------------
export const fxNote = (p: Pen, kind: number, col = "#1f2a44") => {
  p.ell(70, 200, 46, 34, col, 8, 0, 360, -20);
  p.stroke([[110, 190], [110, 40]], 14);
  if (kind === 0) p.poly([[110, 40], [170, 70], [170, 110], [110, 82]], col, 8);
  else {
    p.ell(150, 170, 40, 30, col, 8, 0, 360, -20);
    p.stroke([[186, 160], [186, 20]], 14);
    p.poly([[110, 40], [186, 20], [186, 50], [110, 70]], col, 8);
  }
};

/** spark / impact star on a 500 x 500 canvas; t in 0..1 */
export const fxBurst = (p: Pen, t: number, col = "#fff3b0", rays = 10, r0 = 40, r1 = 230) => {
  const c = 250, e = 1 - (1 - t) ** 3;
  for (let i = 0; i < rays; i++) {
    const a = rad((i * 360) / rays + 7 * (i % 2)), ra = r0 + (r1 - r0) * e * (0.75 + 0.25 * (i % 2));
    p.poly([[c + r0 * 0.5 * Math.cos(a + 0.18), c + r0 * 0.5 * Math.sin(a + 0.18)], [c + ra * Math.cos(a), c + ra * Math.sin(a)],
      [c + r0 * 0.5 * Math.cos(a - 0.18), c + r0 * 0.5 * Math.sin(a - 0.18)]], col, Math.max(3, 8 * (1 - t)));
  }
  if (t < 0.5) p.ell(c, c, r0 * (1.4 - t), r0 * (1.4 - t), WHITE, 8);
};

/** water splash crown on an 800 x 800 canvas; t in 0..1 */
export const fxSplash = (p: Pen, t: number) => {
  const c = 400, size = 800, rise = Math.sin(Math.min(1, t * 1.3) * Math.PI);
  const blue = "#bfe8ff", deep = "#6cc0f0";
  if (rise > 0.02) {
    const pts: P2[] = [];
    for (let i = 0; i < 19; i++) {
      const h = (i % 2 ? 260 : 130) * rise * (0.7 + 0.3 * Math.sin(i * 1.7));
      pts.push([c - 330 + (660 * i) / 18, size - 120 - h]);
    }
    p.poly([...pts, [c + 330, size - 90], [c - 330, size - 90]], blue, 10);
    p.ell(c, size - 100, 360, 46, deep, 10);
  }
  for (let i = 0; i < 8; i++) {
    const a = rad(200 + i * 18), d = 120 + 380 * t, y = size - 160 + d * Math.sin(a) + 520 * t * t, r = 26 * (1 - t) + 6;
    if (t > 0.08 && y < size - 40) p.ell(c + d * Math.cos(a), y, r, r * 1.25, blue, 7);
  }
};

/** dust puff on a 300 x 300 canvas; t in 0..1 */
export const fxPuff = (p: Pen, t: number) => {
  for (let i = 0; i < 5; i++) {
    const a = rad(160 + i * 55), d = 40 + 70 * t, r = (34 + 20 * (i % 2)) * (1 - 0.6 * t);
    p.ell(150 + d * Math.cos(a), 180 + d * 0.45 * Math.sin(a), r, r * 0.8, `rgba(238,225,205,${(1 - t).toFixed(3)})`, 0);
  }
};

/** circling stars on a 420 x 210 canvas */
export const fxStars = (p: Pen, t: number) => {
  for (let i = 0; i < 4; i++) {
    const a = t * Math.PI * 2 + (i * Math.PI) / 2, x = 210 + 150 * Math.cos(a), y = 110 + 40 * Math.sin(a), pts: P2[] = [];
    for (let k = 0; k < 10; k++) { const r = k % 2 ? 14 : 34, b = rad(k * 36 - 90); pts.push([x + r * Math.cos(b), y + r * Math.sin(b)]); }
    p.poly(pts, "#ffd84a", 6);
  }
};

/** three jittering strain ticks on a 300 x 300 canvas */
export const fxCreak = (p: Pen, t: number) => {
  const j = 6 * Math.sin(t * 40);
  for (const a of [-30, 0, 30]) {
    const b = rad(a - 90);
    p.stroke([[150 + 70 * Math.cos(b) + j, 230 + 70 * Math.sin(b)], [150 + 100 * Math.cos(b) + 10 + j, 230 + 100 * Math.sin(b)],
      [150 + 130 * Math.cos(b) + j, 230 + 130 * Math.sin(b)]], 10);
  }
};

/** flat water ring (drawn top-down) on a 600 x 600 canvas; t in 0..1 */
export const fxRing = (p: Pen, t: number) => {
  // thin light water rings (white crest, pale blue trailing rings), thinning as they spread
  const g = p.g;
  for (let k = 0; k < 3; k++) {
    const u = t - k * 0.22;
    if (u <= 0 || u >= 1) continue;
    g.beginPath(); g.ellipse(300, 300, 60 + 230 * u, 60 + 230 * u, 0, 0, Math.PI * 2);
    g.strokeStyle = k === 0 ? "#f6fcff" : "#cfe8fa"; g.lineWidth = 9 * (1 - u) + 3; g.stroke();
  }
};

/** text-free sign on a 700 x 520 canvas: "no marching in step on the bridge". A bridge (deck + arch + piers), four
 *  identical pairs of marching legs in the same stride (in step), a bold red X over all of it. */
export const fxSign = (p: Pen) => {
  const g = p.g, RED = "#d42f2f";
  p.poly(rrect(14, 14, 686, 506, 40), "#f6ecd2", 0);
  p.poly(rrect(14, 14, 686, 506, 40), null, 14);
  // bridge: deck, stone arch underneath, two piers
  p.poly(rrect(70, 352, 630, 384, 8), "#8a5a3a", 9);
  g.beginPath(); g.moveTo(112, 470); g.quadraticCurveTo(350, 300, 588, 470);
  g.strokeStyle = INK; g.lineWidth = 16; g.lineCap = "round"; g.stroke();
  for (const x of [88, 612]) p.poly(rrect(x - 16, 384, x + 16, 470, 4), "#8a5a3a", 9);
  // four identical soldiers' legs mid-stride: same leg forward on every one = in step
  for (const x of [150, 278, 406, 534]) {
    p.poly(rrect(x - 30, 150, x + 30, 214, 14), "#357650", 9);                  // coat hem
    p.stroke([[x - 8, 210], [x + 34, 262], [x + 46, 338]], 15, INK);           // front leg
    p.stroke([[x + 6, 210], [x - 12, 274], [x - 36, 336]], 15, INK);           // back leg
    p.poly(rrect(x + 30, 330, x + 74, 350, 9), INK, 0);                          // boots point forward
    p.poly(rrect(x - 52, 328, x - 8, 348, 9), INK, 0);
  }
  // big red X
  for (const [a, b] of [[[96, 70], [604, 452]], [[604, 70], [96, 452]]] as [[number, number], [number, number]][]) {
    p.stroke([a, b], 58, "#ffffff");
    p.stroke([a, b], 42, RED);
  }
};

/** soft cartoon cloud on a 600 x 300 canvas */
export const fxCloud = (p: Pen, seed: number) => {
  const blobs: [number, number, number][] = [[150, 190, 80], [250, 150, 105], [360, 160, 95], [450, 195, 70], [300, 210, 90]];
  for (const [x, y, r] of blobs) p.ell(x + ((seed * 37) % 20) - 10, y, r, r * 0.8, "#ffffff", 0);
  p.ell(300, 235, 230, 40, "#ffffff", 0);
};

/** cast shadow on a 128 x 256 canvas: dark soft contact pool at the feet (y 205) and a softer tail that runs up the
 *  canvas = away from the sun, fading with distance; multiply colour (sRGB-encoded linear ratio), white = no change */
export const fxShadow = (p: Pen, col: string) => {
  const g = p.g;
  g.fillStyle = WHITE; g.fillRect(0, 0, 128, 256);
  g.save(); g.filter = "blur(9px)";
  const lg = g.createLinearGradient(0, 205, 0, 22);
  lg.addColorStop(0, mix(col, WHITE, 0.08)); lg.addColorStop(0.55, mix(col, WHITE, 0.3)); lg.addColorStop(1, mix(col, WHITE, 0.85));
  g.fillStyle = lg;
  g.beginPath(); g.moveTo(40, 205); g.bezierCurveTo(36, 120, 46, 50, 64, 30); g.bezierCurveTo(82, 50, 92, 120, 88, 205); g.closePath(); g.fill();
  g.fillStyle = col; g.beginPath(); g.ellipse(64, 205, 30, 17, 0, 0, Math.PI * 2); g.fill();
  g.restore();
};

/** tight contact shadow right under the feet on a 128 x 128 canvas: dark core, short fall-off (multiply colour) */
export const fxContact = (p: Pen, col: string) => {
  const g = p.g;
  g.fillStyle = WHITE; g.fillRect(0, 0, 128, 128);
  const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  for (const [r, k] of [[0, 0], [0.32, 0.02], [0.5, 0.22], [0.66, 0.58], [0.82, 0.88], [1, 1]] as const) gr.addColorStop(r, mix(col, WHITE, k));
  g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
};

/** floating wooden plank, side-on, on a 320 x 110 canvas */
export const fxPlank = (p: Pen) => {
  p.poly(rrect(14, 30, 306, 78, 10), "#a8744a", 9);
  p.line([[40, 46], [150, 44], [270, 50]], "#7d5234", 4);
  p.line([[60, 62], [200, 64], [284, 60]], "#7d5234", 4);
  p.dot(36, 54, 5, INK); p.dot(284, 54, 5, INK);
};

/** floating marching drum (no text) on a 260 x 240 canvas: white shell, red hoops, ink zig-zag cord */
export const fxDrum = (p: Pen) => {
  p.poly(rrect(40, 70, 220, 190, 16), "#f1ece0", 9);
  p.poly(rrect(32, 58, 228, 86, 12), "#c9373a", 8);
  p.poly(rrect(32, 176, 228, 204, 12), "#c9373a", 8);
  p.line([[52, 88], [82, 172], [112, 88], [142, 172], [172, 88], [202, 172]], INK, 6);
  p.ell(130, 58, 98, 18, "#f7f3ea", 8);
};

/** soft ground contact blob on a 128 x 128 canvas, multiply colour (sRGB-encoded linear ratio) in the centre */
export const fxBlob = (p: Pen, col: string) => {
  const g = p.g;
  g.fillStyle = WHITE; g.fillRect(0, 0, 128, 128);
  // soft contact shadow: flat core, then a long smooth (roughly gaussian) fall-off to white = no change
  const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  for (const [r, k] of [[0, 0], [0.5, 0.04], [0.64, 0.18], [0.76, 0.42], [0.87, 0.72], [0.95, 0.92], [1, 1]] as const) gr.addColorStop(r, mix(col, WHITE, k));
  g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
};

// ---------------- heist_001: chicken + effect cards ----------------
const FEATHER = "#F7F3EA", COMB = "#D93A2F", BEAK = "#F2B233", SHANK = "#E8902A";
export type ChickenOpts = { light?: number; blink?: number; cluck?: number; tilt?: number };
/** deadpan chicken in profile (facing screen-right) on the 600 x 1000 card, feet at y 975: bean body, neck+head egg,
 *  3-bump comb, wattle, beak (opens with `cluck`), lidded deadpan eye, stick shanks, thick-thin plum ink */
export const chicken = (p: Pen, o: ChickenOpts = {}) => {
  const { light = DEF_LIGHT, blink = 0, cluck = 0, tilt = 0 } = o;
  const thick = thickAngle(light), ow = 12, sh = mul(FEATHER, [0.84, 0.83, 0.93]);
  const r = rad(-tilt * 8), hp: P2 = [430, 520];
  const H = (q: P2[]) => rotPts(q, r, hp[0], hp[1]);
  // shanks + toes
  for (const [x, dx] of [[262, -8], [322, 6]] as const) {
    p.line([[x, 760], [x + dx, 962]], SHANK, 9, true);
    for (const [tx, ty] of [[48, 6], [28, 12], [-24, 4]] as const) p.line([[x + dx, 964], [x + dx + tx, 964 + ty]], SHANK, 8, true);
  }
  // tail (behind the body)
  const tail = chaikin([[220, 610], [150, 520], [118, 430], [150, 452], [168, 470], [150, 395], [196, 438], [214, 470], [212, 420], [252, 480], [262, 560]], 2);
  p.shadedFill(tail, FEATHER, sh, light, 90); p.inkRing(tail, ow * 0.85, thick);
  // comb behind the head, then the neck + head egg, wattle, beak, eye
  for (const [cx, cy, rr] of [[402, 258, 26], [440, 244, 28], [476, 262, 24]] as const) { const [x, y] = H([[cx, cy]])[0]; p.ell(x, y, rr, rr * 1.05, COMB, 8); }
  const head = H(blobPts(440, 400, { a: 88, b: 150, nTop: 2.0, nBot: 2.2, egg: 0.2, asym: 0.05, rot: 0, noise: 0.006, seed: 43 }));
  p.shadedFill(head, FEATHER, sh, light, 90); p.inkRing(head, ow, thick);
  const [wx, wy] = H([[510, 432]])[0]; p.ell(wx, wy, 17, 28, COMB, 7);
  const op = clamp(cluck, 0, 1) * 0.42;
  const up = H(rotPts([[512, 352], [586, 378], [512, 386]], -op, 512, 370)), lo = H(rotPts([[512, 386], [578, 392], [512, 408]], op * 0.8, 512, 390));
  if (op > 0.05) p.poly(H([[512, 372], [560, 386], [512, 396]]), MOUTH, 0);
  p.poly(lo, shade(BEAK, 0.86), 7); p.poly(up, BEAK, 7);
  const [ex, ey] = H([[472, 352]])[0];
  eye(p, eyeKind("lid", blink), ex, ey, 2.4, 1, 0.4, FEATHER);
  taper(p, H([[452, 322]])[0], H([[494, 326]])[0], 9, 5); // flat deadpan brow
  // body over the neck root, wing
  const body = blobPts(300, 650, { a: 205, b: 148, nTop: 2.1, nBot: 2.4, egg: 0.08, asym: 0.07, rot: rad(-10), noise: 0.008, seed: 41 });
  p.shadedFill(body, FEATHER, sh, light, 205); p.inkRing(body, ow, thick);
  p.stroke(curve([212, 600], [300, 712], [404, 628], 14), 6);
  for (const k of [0.35, 0.6]) p.stroke(curve(lerp2([212, 600], [404, 628], k), lerp2([250, 680], [380, 690], k), lerp2([250, 700], [360, 712], k), 6), 4);
};

/** tiny sad face for a seat on a 256 x 256 card: cream strokes with a thin ink rim (reads on dark fabric); tear 0..1 */
export const fxSadFace = (p: Pen, tear = 0) => {
  const ol = p.ol; p.ol = 4;
  const CR = "#F6EFE0";
  for (const s of [-1, 1]) {
    p.ell(128 + s * 44, 112, 11, 13, CR, 5);
    p.line([[128 + s * 26, 70], [128 + s * 62, 84]], CR, 9); // brows: inner ends up = sad
  }
  p.line(curve([86, 190], [128, 158], [170, 190], 10), CR, 10);
  if (tear > 0) { const y = 140 + 70 * tear; p.poly([[172, y - 22], [184, y], [172, y + 12], [160, y]], "#9fd4ff", 4); }
  p.ol = ol;
};

/** swinging price tag on a 640 x 640 card (room for a +-0.45 rad swing): string from the pivot (320, 24) to a
 *  manila tag; ang = swing (rad) */
export const fxTag = (p: Pen, text: string, col: string, ang: number) => {
  const g = p.g, piv: P2 = [320, 24], R = (q: P2[]) => rotPts(q, ang, piv[0], piv[1]);
  p.stroke(R([piv, [320, 196]]), 7, INK);
  const tag = R(chaikin([[320, 150], [460, 228], [460, 600], [180, 600], [180, 228]], 1));
  p.poly(tag, "#F3E2B0", 12);
  const [hx, hy] = R([[320, 212]])[0];
  p.ell(hx, hy, 17, 17, "#7a6a4a", 7);
  g.save(); g.translate(piv[0], piv[1]); g.rotate(ang);
  const size = text.length > 3 ? 78 : 104;
  g.font = `900 ${size}px "Arial Black", Impact, "Helvetica Neue", sans-serif`; g.textAlign = "center"; g.textBaseline = "middle";
  g.lineJoin = "round"; g.lineWidth = 12; g.strokeStyle = INK; g.strokeText(text, 0, 400 - 24, 250);
  g.fillStyle = col; g.fillText(text, 0, 400 - 24, 250);
  g.restore();
};

/** red "PASSENGER" rubber-stamp impression on a 760 x 300 card (double border, ink-starved speckle) */
export const fxStamp = (p: Pen) => {
  const g = p.g;
  g.save(); g.translate(380, 150); g.rotate(rad(-7));
  g.strokeStyle = STAMP_RED; g.lineJoin = "round";
  g.lineWidth = 16; g.strokeRect(-340, -105, 680, 210);
  g.lineWidth = 6; g.strokeRect(-312, -80, 624, 160);
  g.font = `900 112px "Arial Black", Impact, "Helvetica Neue", sans-serif`; g.textAlign = "center"; g.textBaseline = "middle";
  g.fillStyle = STAMP_RED; g.fillText("PASSENGER", 0, 6, 590);
  g.restore();
  g.save(); g.globalCompositeOperation = "destination-out"; g.fillStyle = "#000";
  for (let i = 0; i < 260; i++) { const x = rnd(7, i) * 760, y = rnd(9, i) * 300, rr = 1.5 + 4.5 * rnd(11, i) ** 3; g.beginPath(); g.arc(x, y, rr, 0, Math.PI * 2); g.fill(); }
  g.restore();
};

/** stack of banded cash bundles in 3/4 view on a 500 x 320 card (no symbols, no text) */
export const fxCash = (p: Pen) => {
  const TOP = "#A6D58F", SIDE = "#5E9E5A", END = "#78B56C", BAND = "#F1EAD2";
  for (let i = 0; i < 3; i++) {
    const y = 240 - i * 62, x = 70 + (i % 2) * 14;
    p.poly([[x, y], [x + 300, y], [x + 300, y + 52], [x, y + 52]], SIDE, 8);
    p.poly([[x + 300, y], [x + 380, y - 46], [x + 380, y + 6], [x + 300, y + 52]], END, 8);
    p.poly([[x, y], [x + 80, y - 46], [x + 380, y - 46], [x + 300, y]], TOP, 8);
    for (const k of [0.33, 0.66]) p.stroke([[x + 10, y + 52 * k], [x + 292, y + 52 * k]], 2.5, "#3f7a40");
    p.poly([[x + 128, y], [x + 172, y], [x + 172, y + 52], [x + 128, y + 52]], BAND, 6);
    p.poly([[x + 128, y], [x + 208, y - 46], [x + 252, y - 46], [x + 172, y]], BAND, 6);
  }
};

/** 1964 flashback: an old sepia photo card (1000 x 800) of a chicken in a slatted crate behind a painted customs line,
 *  boom barrier beside it; scalloped white border, sepia tone, vignette, scratches. No text. */
export const fxFlashback = (p: Pen) => {
  const g = p.g, X0 = 70, Y0 = 70, X1 = 930, Y1 = 690;
  p.poly(rrect(20, 20, 980, 780, 22), "#EFE6D2", 10);
  g.save(); p.path(rrect(X0, Y0, X1, Y1, 8), true); g.clip();
  // wall + floor
  g.fillStyle = "#c9b89a"; g.fillRect(X0, Y0, X1 - X0, Y1 - Y0);
  g.fillStyle = "#a99577"; g.fillRect(X0, 470, X1 - X0, Y1 - 470);
  p.stroke([[X0, 470], [X1, 470]], 6);
  // customs line on the floor (dashed, in front of the crate) + boom barrier on the right
  for (let x = X0 + 10; x < X1; x += 90) p.poly([[x, 610], [x + 60, 610], [x + 56, 632], [x - 4, 632]], "#f4ecd8", 5);
  p.poly(rrect(800, 300, 830, 600, 6), "#7d6a50", 7);
  for (let i = 0; i < 6; i++) p.poly([[830 - i * 120, 330], [830 - i * 120 - 120, 330], [830 - i * 120 - 120, 356], [830 - i * 120, 356]], i % 2 ? "#3d3225" : "#f4ecd8", 6);
  // the chicken, then the crate slats over it
  g.save(); g.translate(262, 136); g.scale(0.54, 0.54); chicken(new Pen(g), { light: DEF_LIGHT, blink: 0 }); g.restore();
  p.poly(rrect(236, 250, 664, 272, 4), "#8a6a44", 7);
  p.poly(rrect(236, 600, 664, 624, 4), "#8a6a44", 7);
  for (let x = 330; x < 600; x += 100) p.poly(rrect(x, 262, x + 16, 606, 3), "#9a7a52", 6);
  p.poly(rrect(226, 250, 252, 624, 4), "#7a5a38", 7); p.poly(rrect(648, 250, 674, 624, 4), "#7a5a38", 7);
  // sepia: colour -> hue/sat of old print, vignette, scratches
  g.globalCompositeOperation = "color"; g.fillStyle = "#9a7448"; g.fillRect(X0, Y0, X1 - X0, Y1 - Y0);
  g.globalCompositeOperation = "multiply";
  const vg = g.createRadialGradient(500, 380, 140, 500, 380, 560); vg.addColorStop(0, "#ffffff"); vg.addColorStop(1, "#7d6248");
  g.fillStyle = vg; g.fillRect(X0, Y0, X1 - X0, Y1 - Y0);
  g.globalCompositeOperation = "source-over";
  for (let i = 0; i < 9; i++) { const x = X0 + rnd(21, i) * (X1 - X0); p.stroke([[x, Y0], [x + 30 * (rnd(22, i) - 0.5), Y1]], 1.5 + 2 * rnd(23, i), "rgba(245,235,215,0.55)"); }
  g.restore();
  p.poly(rrect(X0, Y0, X1, Y1, 8), null, 5);
};

/** thick ledger book in 3/4 view on a 500 x 300 card: oxblood cover, cream page block, spine bands (no text) */
export const fxLedger = (p: Pen) => {
  const C = "#7A2A2E", CT = "#9A3A3C", PG = "#F1EAD2";
  p.poly([[40, 190], [360, 190], [360, 250], [40, 250]], PG, 8);
  for (const y of [205, 220, 235]) p.stroke([[60, y], [350, y]], 2.5, "#c9bfa3");
  p.poly([[360, 190], [460, 120], [460, 180], [360, 250]], PG, 8);
  p.poly([[40, 190], [140, 120], [460, 120], [360, 190]], CT, 8);
  p.poly([[30, 186], [40, 190], [40, 258], [30, 254]], C, 6);
  p.poly([[34, 258], [364, 258], [466, 186], [466, 178], [360, 252], [40, 252]], C, 6);
  for (const x of [0.25, 0.5, 0.75]) p.stroke([[40 + 100 * x, 190 - 70 * x], [360 + 100 * x, 190 - 70 * x]], 0.1, C);
  p.poly([[70, 168], [100, 147], [130, 147], [100, 168]], "#E8C45A", 5);
};
