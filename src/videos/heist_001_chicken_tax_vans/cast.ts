// heist_001 cast as lit flat sprites in the 3D harbour. Each frame every character asks for a drawing (a key + a draw
// call); the pool keeps one canvas per distinct drawing. Characters are yaw-only billboards shaded by cardShade()
// (scene tint, bright floor, side gradient toward the sun, painted crescent in the drawing); standing ones get a soft
// multiply contact blob. Effects are unlit cards. Cards, effects and blobs live on the NOINK layer so the world ink
// pass never outlines their quads.
// Contract (BRIEF.md): stage(id, f, cam) with the ABSOLUTE frame f; who is on stage per beat follows layout SHOTS[].cast.
// Every action is timed to the voice through findWord() / SHOTS / the sync points in layout.ts; no typed frame numbers.
import * as THREE from "three";
import {
  Pen, bodyFront, bodySide, chicken, BROCK, BROCK_SEED, PAJAMAS, WORKERS, CUSTOMS, fxShadow, fxContact, fxBurst, fxSadFace,
  fxTag, fxStamp, fxCash, fxFlashback, fxLedger, Outfit, Expr, FrontOpts, SideOpts,
} from "./toon";
import { SHOTS, LOC, DOCK_Y, V3, Light, findWord, SHADES_UP_AT, SLAM_PANEL, SLAM_LEDGER, CLUCK_AT, PILE_R, PILE_TOP_Y, PILE_CLEAR, inspectVanFrom } from "./layout";
import { NOINK } from "./ink";
import { cardShade, blobMaterial, CARD_K } from "./cardshade";

export const FPS = 30;
const clamp01 = (x: number) => Math.max(0, Math.min(1, x));
const smooth = (x: number) => { const u = clamp01(x); return u * u * (3 - 2 * u); };

// ---------------- canvas pool ----------------
type Entry = { cv: HTMLCanvasElement; tex: THREE.CanvasTexture; w: number; h: number };
export type Req = { key: string; w: number; h: number; k: number; draw: (p: Pen) => void; tex?: THREE.CanvasTexture };
const makeEntry = (w: number, h: number): Entry => {
  const cv = document.createElement("canvas");
  cv.width = w; cv.height = h;
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
  return { cv, tex, w, h };
};
export class Pool {
  private live = new Map<string, Entry>();
  private free: Entry[] = [];
  private reqs: Req[] = [];
  req(key: string, w: number, h: number, k: number, draw: (p: Pen) => void) {
    const r: Req = { key: `${w}x${h}|${key}`, w, h, k, draw };
    this.reqs.push(r);
    return r;
  }
  flush() {
    const want = new Map<string, Req[]>();
    for (const r of this.reqs) { const l = want.get(r.key); if (l) l.push(r); else want.set(r.key, [r]); }
    for (const [key, e] of this.live) if (!want.has(key)) { this.live.delete(key); this.free.push(e); }
    for (const [key, rs] of want) {
      let e = this.live.get(key);
      if (!e) {
        const r = rs[0], i = this.free.findIndex((x) => x.w === r.w && x.h === r.h);
        e = i >= 0 ? this.free.splice(i, 1)[0] : makeEntry(r.w, r.h);
        const g = e.cv.getContext("2d")!;
        g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, e.w, e.h); g.setTransform(r.k, 0, 0, r.k, 0, 0);
        r.draw(new Pen(g));
        e.tex.needsUpdate = true;
        this.live.set(key, e);
      }
      for (const r of rs) r.tex = e.tex;
    }
    this.reqs = [];
  }
}

// ---------------- sprite meshes ----------------
const blank = (() => { const c = document.createElement("canvas"); c.width = c.height = 2; return new THREE.CanvasTexture(c); })();
export const SU = 0.00216; // metres per design unit: 1000 units = 2.16 m
const BODY = (() => { const g = new THREE.PlaneGeometry(600 * SU, 1000 * SU); g.translate(0, (975 - 500) * SU, 0); return g; })();
const CARD = new THREE.PlaneGeometry(1, 1);
/** world roots that hold actors (to find the scene's sun when world.ts does not pass it) */
const ROOTS = new Set<THREE.Object3D>();

/** lit flat character: cardShade() material, receives shadows (dims to the bright floor only), casts its silhouette
 *  when world.ts says so (golden / night). Drawn after the contact blobs (renderOrder 1). */
export class Actor {
  mesh: THREE.Mesh; mat: THREE.MeshLambertMaterial; dmat: THREE.MeshDepthMaterial; r: Req | null = null;
  constructor(parent: THREE.Object3D, geo: THREE.BufferGeometry = BODY) {
    this.mat = cardShade(new THREE.MeshLambertMaterial({ map: blank, alphaTest: 0.5, side: THREE.DoubleSide }));
    this.mat.alphaToCoverage = false; // A2C + MSAA left 1 px sky-depth seams on blurred far cards (POST)
    this.dmat = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: blank, alphaTest: 0.5, side: THREE.DoubleSide });
    this.mesh = new THREE.Mesh(geo, this.mat);
    this.mesh.customDepthMaterial = this.dmat;
    // rim width is in output pixels: tell the card shader the render height (1920 = 1080 x 1920 frame)
    this.mesh.onBeforeRender = (r) => { const rt = r.getRenderTarget(); CARD_K.uPx.value = (rt ? rt.height : r.domElement.height) / 1920; };
    this.mesh.castShadow = false; this.mesh.receiveShadow = true; this.mesh.visible = false;
    this.mesh.rotation.order = "YXZ"; this.mesh.renderOrder = 1; this.mesh.layers.set(NOINK);
    parent.add(this.mesh);
    ROOTS.add(parent);
  }
  bind() { const t = this.r?.tex; if (t) { this.mat.map = t; this.dmat.map = t; } }
}
/** unlit effect card: hard cut-out (ink drawings), soft see-through (dust, mist) or a multiply ground blob */
export class Fx {
  mesh: THREE.Mesh; mat: THREE.MeshBasicMaterial; soft: THREE.MeshBasicMaterial; blob: THREE.MeshBasicMaterial; r: Req | null = null;
  constructor(parent: THREE.Object3D) {
    this.mat = new THREE.MeshBasicMaterial({ map: blank, alphaTest: 0.5, side: THREE.DoubleSide });
    this.mat.alphaToCoverage = false;
    this.soft = new THREE.MeshBasicMaterial({ map: blank, transparent: true, depthWrite: false, side: THREE.DoubleSide });
    this.blob = blobMaterial(blank);
    this.mesh = new THREE.Mesh(CARD, this.mat);
    this.mesh.visible = false; this.mesh.layers.set(NOINK);
    parent.add(this.mesh);
  }
  use(soft: boolean) { this.mesh.material = soft ? this.soft : this.mat; }
  bind() {
    const t = this.r?.tex;
    if (!t) return;
    if (this.r!.key.includes("|blob|")) {
      // no mipmaps: at grazing views the mip chain averages the blob with its white surround and it fades out
      if (t.generateMipmaps) { t.generateMipmaps = false; t.minFilter = THREE.LinearFilter; t.needsUpdate = true; }
      this.blob.map = t; this.mesh.material = this.blob; this.mesh.renderOrder = 0.5;
    }
    else { this.mat.map = t; this.soft.map = t; this.mesh.renderOrder = 0; }
  }
}

// ---------------- placements ----------------
export type Place = {
  key: string; draw: (p: Pen) => void; x: number; y: number; z: number;
  scale?: number; mirror?: boolean; yaw?: number; geo?: "body"; roll?: number; size?: [number, number, number];
};
/** unlit effect card. flat = lying on the ground plane; rot = roll about the view axis (or about y when flat) */
export type FxPlace = { key: string; cw: number; ch: number; draw: (p: Pen) => void; x: number; y: number; z: number; w: number; h: number; flat?: boolean; rot?: number; soft?: boolean };
/** sun = world direction TOWARD the sun (optional: when absent the scene's shadow-casting light is used) */
export type CamInfo = { pos: THREE.Vector3; right: THREE.Vector3; sun?: THREE.Vector3 };
export type Stage = { places: Place[]; fx: FxPlace[] };

const hh = (i: number, s = 0) => { const v = Math.sin(i * 127.1 + s * 311.7) * 43758.5453; return v - Math.floor(v); };
const q = (v: number, n = 120) => Math.round(v * n) / n;
/** drawing resolution by distance: [canvas w, h, scale from the 600 x 1000 design]; sized for the 1440 x 2560 final */
const tier = (d: number): [number, number, number] =>
  d < 3.2 ? [1800, 3000, 3.0] : d < 6.5 ? [1080, 1800, 1.8] : d < 16 ? [480, 800, 0.8] : [240, 400, 0.4];

// ---------------- anchors (exported so world / cam can frame and align props; metres, y up) ----------------
const add = (a: V3, x: number, y: number, z: number): V3 => [a[0] + x, a[1] + y, a[2] + z];
/** hero van (build.ts): nose toward +x (rotation.y = PI/2), sliding door on the -z face over local z -0.92..+0.24,
 *  i.e. world x HERO_VAN-0.92..+0.24; this is the door opening centre at ground level (world x 31.66, z 7.05). */
export const HERO_DOOR: V3 = add(LOC.HERO_VAN, -0.34, 0, -0.95);
/** -z rear quarter window (local z -2.18..-0.92, glass y 1.03..1.67) that the metal panel slaps over in beat 4 */
export const HERO_REAR_WIN: V3 = add(LOC.HERO_VAN, -1.55, 1.35, -0.97);
/** desk top height at LOC.DESK (build.ts tabletop y 0.72..0.78) */
export const DESK_TOP_Y = DOCK_Y + 0.78;
/** pile anchors follow layout's envelope (PILE_R / PILE_TOP_Y / PILE_CLEAR), never the current mesh */
const PILE_DIR: [number, number] = (() => { const x = -0.01, z = -1, l = Math.hypot(x, z); return [x / l, z / l]; })(); // toward the beat 7-9 cameras (-z)
const BROCK_PILE_D = PILE_CLEAR + 0.17;
export const SPOT = {
  /** beat 1/3/4: worker at the rear edge of the side door, working into the van */
  door: add(HERO_DOOR, 0.82, 0, -0.32),
  /** beat 1: Brock in the foreground, camera side of the van */
  brockVan: add(HERO_DOOR, -0.95, 0, -3.6),
  /** beat 3: Brock watching from the bay floor */
  brockBay: add(HERO_DOOR, -2.3, 0, -2.4),
  /** beat 4: worker pressing the panel over the rear window */
  panel: add(HERO_REAR_WIN, -0.1, -1.35, -0.55),
  /** beat 2: marshal beside the ramp foot and a walker on the quay, both >= 2 m clear of the ramp-van lanes (world.ts:
   *  vans end at RAMP x + (i-2)*3.4, i.e. lanes x 3.65..12.35 relative -4.35..+4.35 incl. the 0.95 m half width) */
  marshal: add(LOC.RAMP, 6.6, 0, 3.0),
  walker: add(LOC.RAMP, -6.5, 0, 6.5),
  /** beats 7-9: Brock on the camera side of the pile, PILE_CLEAR + 0.17 = 2.57 m from LOC.PILE */
  brockPile: add(LOC.PILE, PILE_DIR[0] * BROCK_PILE_D, 0, PILE_DIR[1] * BROCK_PILE_D),
  /** beat 6: the sad-face card on the hero seat's backrest (build.ts PILE_HERO_SEAT, upright, facing -z) */
  sad: add(LOC.PILE, 0.43, 1.08, -0.93),
  /** beat 10: officer on the camera (-z) side of LOC.INSPECT_VAN, just ahead of the sliding-door window, peeking back
   *  into the rear seat (van nose +x, rear seat at INSPECT_VAN x - 0.35) */
  officerVan: add(LOC.INSPECT_VAN, 0.3, 0, -1.45),
  /** beat 11: Brock in the gate lane in front of the booth (booth z 22.4-24.4, barrier lane z 17.5-21.8) */
  brockGate: add(LOC.CUSTOMS, -0.5, 0, -1.4),
  /** beat 12: officer behind the desk, Brock in front of it */
  officerDesk: add(LOC.DESK, 0.45, 0, 0.7),
  brockDesk: add(LOC.DESK, -1.15, 0, -0.8),
  /** beat 13: the sepia card centred over LOC.FLASHBACK (x/z; centre 1.4 m up so its 2 m height clears the ground);
   *  beat 14: the chicken's feet on the envelope top */
  flashback: add(LOC.FLASHBACK, 0, 1.4, 0),
  chicken: [LOC.PILE[0], PILE_TOP_Y, LOC.PILE[2]] as V3,
};

// ---------------- light ----------------
const SUN = new THREE.Vector3(0.5, 0.75, -0.4).normalize();
const tmp = new THREE.Vector3();
let LNAME: Light = "day";
const sunOf = (root: THREE.Object3D) => {
  let s: THREE.DirectionalLight | null = null;
  root.traverse((o) => { if (!s && o instanceof THREE.DirectionalLight && o.castShadow) s = o; });
  return s as THREE.DirectionalLight | null;
};
/** the sun of the world that is calling: the attached root whose sun target sits on this camera's view axis */
const findSun = (cam: CamInfo, out: THREE.Vector3) => {
  if (cam.sun) return out.copy(cam.sun).normalize();
  let best: THREE.DirectionalLight | null = null, err = Infinity;
  for (const r of ROOTS) {
    if (!r.parent) continue;
    const s = sunOf(r);
    if (!s) continue;
    const d = tmp.copy(s.target.position).sub(cam.pos), e = Math.abs(d.dot(cam.right)) / (d.length() || 1);
    if (e < err) { err = e; best = s; }
  }
  return best ? out.copy(best.position).sub(best.target.position).normalize() : out;
};
/** canvas angle the sun comes FROM on an upright card facing the camera, in 45-degree steps (small texture cache) */
const light2D = (cam: CamInfo, mirror: boolean) => {
  const sx = SUN.dot(cam.right) * (mirror ? -1 : 1), sy = -SUN.y;
  return Math.round(Math.atan2(sy, sx) / (Math.PI / 4)) * (Math.PI / 4);
};
/** profile drawings face screen-right; mirror when the world point `to` lies screen-left of `from` */
const facesLeft = (cam: CamInfo, from: V3, to: V3) => (to[0] - from[0]) * cam.right.x + (to[2] - from[2]) * cam.right.z < 0;
/** screen side (+1 right / -1 left) of `to` seen from `from` */
const sideOf = (cam: CamInfo, from: V3, to: V3) => (facesLeft(cam, from, to) ? -1 : 1);

// ---------------- life: blinks and reaction timing ----------------
/** reference expression and action changes land 0-3 f before the word onset */
const LEAD = 2;
/** word onset in beat `beat` (frames), minus the reaction lead */
const cue = (w: string, beat: number, n = 0) => findWord(w, n, beat) - LEAD;
/** eyelid 0 open .. 1 shut. Reference: gaps 0.5-2.3 s, 4-frame blink half / shut / shut / half, plus a blink across
 *  every expression swap (the shut frames hide the swap) */
const LID = [0.5, 1, 1, 0.5];
const lidAt = (f0: number, i: number, swaps: number[] = []) => {
  const f = Math.round(f0);
  for (const fs of swaps) { const k = f - fs + 1; if (k >= 0 && k < 4) return LID[k]; }
  let s = Math.round(-60 * hh(i, 9));
  for (let n = 0; s <= f && n < 800; n++) {
    const k = f - s;
    if (k >= 0 && k < 4) return LID[k];
    s += Math.round(15 + 54 * hh(i * 31 + n, 13)); // next blink 0.5-2.3 s later
  }
  return 0;
};
const fkey = (o: object) => JSON.stringify(o, (_k, v) => (typeof v === "number" ? q(v) : v));
/** 0 -> 1 over `n` frames starting at frame a */
const ramp = (f: number, a: number, n: number) => smooth((f - a) / n);
/** 1-frame-accurate pulse: 0 before a, 1 for a..a+hold, eased back to 0 over `rel` frames */
const pulse = (f: number, a: number, att: number, hold: number, rel: number) =>
  f < a - att ? 0 : f < a ? smooth((f - (a - att)) / att) : f < a + hold ? 1 : 1 - smooth((f - a - hold) / rel);

type Who = { i: number; o: Outfit; okey: string };
/** one character drawing in the 600 x 1000 design space, sized by distance, lit from the scene's sun.
 *  flip (0..1, beat 11 card swap) squeezes the drawing horizontally about the card centre. */
const person = (cam: CamInfo, who: Who, x: number, y: number, z: number, view: { side: boolean; mirror: boolean }, fo: FrontOpts, so: SideOpts, scale = 1, flip = 1): Place => {
  const d = cam.pos.distanceTo(tmp.set(x, y + 1.2, z)) / scale;
  const [w, h, k] = tier(d);
  const mirror = view.mirror, light = light2D(cam, mirror), seed = fo.seed ?? ((who.i * 5 + 3) % 7) + 1;
  const f2: FrontOpts = { ...fo, light, seed }, s2: SideOpts = { ...so, light, seed: so.seed ?? seed };
  const fl = q(Math.max(0.04, flip), 30);
  const key = (view.side ? `S|${who.okey}|${fkey(s2)}` : `F|${who.okey}|${fkey(f2)}`) + (fl < 1 ? `|fl${fl}` : "");
  return {
    key, x, y, z, scale, mirror,
    draw: (p) => {
      if (fl < 1) { p.g.save(); p.g.translate(300, 0); p.g.scale(fl, 1); p.g.translate(-300, 0); }
      if (view.side) bodySide(p, who.o, s2); else bodyFront(p, who.o, f2);
      if (fl < 1) p.g.restore();
    },
    size: [w, h, k],
  };
};

/** ground shadow under a standing card: a TIGHT contact pool right under the feet so nobody floats, plus by day
 *  (cards cast no real shadow) a lighter soft tail stretched AWAY from the sun. Golden/night: world casts card shadows. */
/** multiply colours (linear ratio). flashback (beat 13, 1964): warm sepia brown, no violet, so the old-print look holds */
const CONTACT: Record<Light, [number, number, number]> = { day: [0.2, 0.21, 0.33], golden: [0.24, 0.2, 0.33], night: [0.14, 0.14, 0.34], flashback: [0.36, 0.27, 0.18] };
const TAIL: [number, number, number] = [0.42, 0.44, 0.62];
const toSrgb = (v: number) => { const c = clamp01(v); return c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055; };
const hexOf = (c: [number, number, number], k: number) => "#" + c.map((v) => Math.round(255 * toSrgb(1 - (1 - v) * k)).toString(16).padStart(2, "0")).join("");
const blob = (out: Stage, x: number, y: number, z: number, sc = 1, k = 1) => {
  const hl = Math.hypot(SUN.x, SUN.z) || 1, ox = -SUN.x / hl, oz = -SUN.z / hl, rot = Math.atan2(-ox, -oz);
  if (LNAME === "day") {
    const el = Math.asin(Math.min(0.99, Math.max(0.1, SUN.y)));
    const len = Math.min(2.4, Math.max(0.5, 1.6 / Math.tan(el))) * sc, h = len + 0.55 * sc, c = 0.3 * h; // feet at v = .2 of the card
    const tc = hexOf(TAIL, k);
    out.fx.push({ key: `blob|shadow|${tc}`, cw: 128, ch: 256, draw: (p) => fxShadow(p, tc), x: x + ox * c, y: y + 0.018, z: z + oz * c,
      w: 0.72 * sc, h, flat: true, rot });
  }
  const cc = hexOf(CONTACT[LNAME], k);
  out.fx.push({ key: `blob|contact|${cc}`, cw: 128, ch: 128, draw: (p) => fxContact(p, cc), x: x + ox * 0.03 * sc, y: y + 0.022, z: z + oz * 0.03 * sc,
    w: 0.52 * sc, h: 0.4 * sc, flat: true, rot });
};

// ---------------- Brock Margin (studio mascot) ----------------
export type BrockPose = {
  /** 0 = aviators down .. 1 = pushed up (animate over 6-10 f for the "You see..." gag; see brockShades) */
  shades?: number; expr?: Expr; look?: number; facing?: -1 | 0 | 1;
  /** phone 0 = glancing at it in front of the chest .. 1 = at the ear; omit for no phone */
  phone?: number; pocket?: boolean; mode?: "stand" | "stroll" | "march"; tilt?: number; headTilt?: number;
  /** walking direction on the ground (for front / side view choice); default toward -z */
  dir?: [number, number]; scale?: number;
  /** outfit (default BROCK; PAJAMAS for the beat-11 swap), hand targets (see FrontOpts.hands), nod 0..1 */
  outfit?: Outfit; hands?: FrontOpts["hands"]; nod?: number;
  /** card flip width 0..1 (1 = flat to camera) */
  flip?: number; mirror?: boolean;
};
/** the aviator push-up as a function of frame: 0 before f0, eased to 1 over `frames` (default 8) */
export const brockShades = (f: number, f0: number, frames = 8) => smooth((f - f0) / frames);
/** place Brock as a lit front card with his contact shadow; blinks and idle sway from the frame f */
export const placeBrock = (cam: CamInfo, f: number, out: Stage, x: number, y: number, z: number, pose: BrockPose = {}) => {
  const { shades = 0, expr = "neutral", look = 0, facing = 0, phone, pocket = true, mode = "stand", tilt = 0, headTilt = 0, scale = 1,
    outfit = BROCK, hands, nod = 0, flip = 1, mirror = false } = pose;
  const t = f / FPS, phase = q(mode === "stand" ? (t * 0.35) % 1 : (t * 0.7) % 1, 60);
  const blink = shades < 0.05 ? 0 : lidAt(f, 501);
  const fo: FrontOpts = { mode, phase, expr, look, facing, blink, tilt, headTilt, shades: q(shades, 30), pocket, seed: BROCK_SEED,
    prop: phone === undefined ? null : ["phone", q(phone, 30)], hands, nod: q(nod, 30) };
  const so: SideOpts = { mode: "stand", phase, expr, blink, shades: q(shades, 30), seed: BROCK_SEED };
  const okey = outfit === PAJAMAS ? "brockpj" : "brock";
  out.places.push(person(cam, { i: 501, o: outfit, okey }, x, y, z, { side: false, mirror }, fo, so, scale, flip));
  blob(out, x, y, z, 1.05 * scale);
};

// ---------------- dock workers + customs officer ----------------
type Work = { kind: "front"; fo: FrontOpts } | { kind: "side"; to: V3; so: SideOpts };
const workerAt = (cam: CamInfo, f: number, out: Stage, i: number, o: Outfit, okey: string, at: V3, w: Work, scale = 1) => {
  const blink = lidAt(f, 300 + i);
  if (w.kind === "front") out.places.push(person(cam, { i, o, okey }, at[0], at[1], at[2], { side: false, mirror: false }, { mode: "stand", blink, ...w.fo }, {}, scale));
  else out.places.push(person(cam, { i, o, okey }, at[0], at[1], at[2], { side: true, mirror: facesLeft(cam, at, w.to) }, {}, { mode: "stand", blink, ...w.so }, scale));
  blob(out, at[0], at[1], at[2], scale);
};
const W = (v: number) => ({ o: WORKERS[v % 3], okey: `w${v % 3}` });
/** worker poses (side view unless noted); k = the pose's own 0..1 parameter */
const unbolt = (f: number): SideOpts => ({ lean: 26 + 2 * Math.sin(f * 0.45), crouch: 0.4, hands: [[0.78, 0.22], [0.7, 0.1]], held: { kind: "wrench", k: q(f * 0.45 % (Math.PI * 2), 12) } });
const lift = (k: number): SideOpts => ({ lean: 26 - 34 * k, crouch: 0.4 * (1 - k), hands: [[0.78 - 0.3 * k, 0.22 + 0.02 * k], [0.7 - 0.3 * k, 0.12 + 0.1 * k]], held: k > 0.12 ? { kind: "seat" } : null });
const snip = (open: number): SideOpts => ({ lean: 16, crouch: 0.2, hands: [[0.64, 0.02], [0.56, 0.12 - 0.08 * open]], held: { kind: "cutters", k: q(open, 10) } });
const carry = (f: number, speed = 1.1): SideOpts => ({ mode: "march", phase: q(((f / FPS) * speed / 1.4) % 1, 30), stomp: 0.55, stride: 0.7, lean: 6, hands: [[0.42, 0.42], [0.36, 0.38]], held: { kind: "seat" } });

// ---------------- the cast by beat ----------------
const S = (id: number) => SHOTS[id - 1];

const beat1 = (f: number, cam: CamInfo, out: Stage) => {
  // worker ratchets the seat bolts through the side door; a yank back on "rip"; Brock smirks in the foreground
  const rip = pulse(f, cue("rip", 1), 3, 5, 8);
  const so = unbolt(f);
  workerAt(cam, f, out, 1, W(0).o, W(0).okey, SPOT.door, { kind: "side", to: HERO_DOOR, so: { ...so, lean: (so.lean ?? 0) - 30 * rip } });
  placeBrock(cam, f, out, ...SPOT.brockVan, { expr: "smile", shades: 0, headTilt: -3 * rip });
};
const beat2 = (f: number, cam: CamInfo, out: Stage) => {
  // marshal waves the vans off the ramp (front view, wave arm outside the head); a second worker walks the quay
  const wv = q(Math.sin((f / FPS) * 7.5), 12);
  workerAt(cam, f, out, 2, W(1).o, W(1).okey, SPOT.marshal, { kind: "front", fo: { wave: wv, expr: "neutral", facing: 0 } });
  const t = (f - S(2).a) / FPS, at = add(SPOT.walker, -1.0 * t, 0, 0); // walks away from the lanes (-x)
  workerAt(cam, f, out, 3, W(2).o, W(2).okey, at, { kind: "side", to: add(at, -1, 0, 0), so: { mode: "march", phase: q((t * 1.0 / 1.4) % 1, 30), stomp: 0.55, stride: 0.6 } });
};
const beat3 = (f: number, cam: CamInfo, out: Stage) => {
  // reach in until the van's seat flag drops (layout heroVanAt), then lift the seat out and step back with it
  const s = S(3), seatOff = Math.ceil(s.a + (s.b - s.a) * 0.5);
  const k = ramp(f, seatOff - 1, 10), back = ramp(f, seatOff + 6, 24);
  const at = add(SPOT.door, 0.05 * back, 0, -0.75 * back);
  const so = k <= 0 ? unbolt(f) : lift(k);
  workerAt(cam, f, out, 1, W(0).o, W(0).okey, at, { kind: "side", to: HERO_DOOR, so: { ...so, held: k <= 0 ? null : so.held } });
  // Brock nods on "pull" and "out"
  const nod = Math.max(pulse(f, cue("pull", 3), 4, 3, 6), pulse(f, cue("out", 3), 4, 3, 6));
  placeBrock(cam, f, out, ...SPOT.brockBay, { expr: "smile", shades: 0, nod, facing: 1 });
};
const beat4 = (f: number, cam: CamInfo, out: Stage) => {
  // bolt cutters close on "seat" / "belts" / "too"; the panel worker slaps the metal over the window on SLAM_PANEL()
  // jaws close over 4 f to shut ON the cue (2 f before the word), stay shut 3 f, reopen over 6 f
  let open = 1;
  for (const c of [cue("seat", 4), cue("belts", 4), cue("too", 4)]) {
    const n = f - c;
    if (n >= -4 && n < 0) open = Math.min(open, 1 - smooth((n + 4) / 4));
    else if (n >= 0 && n < 3) open = 0;
    else if (n >= 3 && n < 9) open = Math.min(open, smooth((n - 3) / 6));
  }
  const belts = f < S(4).a + (S(4).b - S(4).a) * 0.35 + 2;
  workerAt(cam, f, out, 1, W(0).o, W(0).okey, SPOT.door, { kind: "side", to: HERO_DOOR, so: snip(belts ? open : 0.6) });
  const slam = SLAM_PANEL(), n = f - slam;
  // hands wind back 6 f, strike ON the slam frame, stay pressed
  // (hands stay at chest height, below the chin: never across the face)
  const reach = n < -6 ? 0.35 : n < 0 ? 0.35 - 0.35 * smooth((n + 6) / 6) : 1;
  const press: [[number, number], [number, number]] = [[0.42 + 0.38 * reach, 0.3 - 0.28 * reach], [0.36 + 0.38 * reach, 0.36 - 0.26 * reach]];
  workerAt(cam, f, out, 4, W(1).o, W(1).okey, SPOT.panel, { kind: "side", to: HERO_REAR_WIN, so: { lean: 8 + 10 * reach, hands: press, crouch: 0 } });
  if (n >= 0 && n < 6) {
    const u = q((n + 2) / 8, 30); // already open on the slam frame
    const tc = tmp.set(cam.pos.x - HERO_REAR_WIN[0], 0, cam.pos.z - HERO_REAR_WIN[2]).normalize(); // a little toward the lens: clear of the van skin
    out.fx.push({ key: `burst${u}`, cw: 500, ch: 500, draw: (p) => fxBurst(p, u, "#fff3b0", 10, 40, 230), x: HERO_REAR_WIN[0] + tc.x * 0.25, y: HERO_REAR_WIN[1] + 0.15, z: HERO_REAR_WIN[2] + tc.z * 0.25, w: 1.4, h: 1.4 });
  }
  // a carrier walks a seat to the pile behind them
  const t = (f - S(4).a) / FPS, at = add(HERO_DOOR, -1.6 - 1.1 * t, 0, -1.9);
  workerAt(cam, f, out, 2, W(2).o, W(2).okey, at, { kind: "side", to: add(at, -1, 0, 0), so: carry(f) });
};
const xyz = (v: V3) => ({ x: v[0], y: v[1], z: v[2] });
const beat6 = (f: number, cam: CamInfo, out: Stage) => {
  // sad face pops onto the seat on "car" (seat), a tear on "ride"
  const a = cue("car", 6);
  if (f < a) return;
  const pop = Math.min(1, (f - a + 1) / 3), over = 1 + 0.18 * Math.max(0, 1 - Math.abs(f - a - 3) / 3);
  const tear = q(ramp(f, cue("ride", 6), 14), 15);
  const blinkK = lidAt(f, 77);
  const s = 0.4 * pop * over; // fills most of the hero seat backrest (~0.45 m wide) without overhang
  out.fx.push({ key: `sad${tear}|${blinkK}`, cw: 256, ch: 256, draw: (p) => { fxSadFace(p, tear); }, ...xyz(add(SPOT.sad, 0, 0, -0.04)), w: s, h: s * (blinkK >= 1 ? 0.9 : 1) });
};
const BROCK_PILE_FACE = (cam: CamInfo) => sideOf(cam, SPOT.brockPile, LOC.PILE as V3);
const beat7 = (f: number, cam: CamInfo, out: Stage) => {
  // leaning on the pile, laughing: body tilts toward the pile, the near hand planted on the pile top, laugh shake
  const sd = BROCK_PILE_FACE(cam), shake = 2.2 * Math.sin(f * 1.9);
  placeBrock(cam, f, out, ...SPOT.brockPile, {
    expr: "laugh", shades: 0, tilt: 9, headTilt: q(shake, 4), hands: [null, [0.44, 0.5]], mirror: sd < 0,
  });
};
const beat8 = (f: number, cam: CamInfo, out: Stage) => {
  // "Wait." stern to camera, hands on hips (elbows out)
  const st = f >= cue("Wait", 8);
  placeBrock(cam, f, out, ...SPOT.brockPile, st
    ? { expr: "stern", shades: 0, hands: [[-0.1, 0.7], [0.1, 0.7]] }
    : { expr: "laugh", shades: 0, tilt: 9, hands: [null, [0.44, 0.5]], mirror: BROCK_PILE_FACE(cam) < 0 });
};
const tagSwing = (f: number, a: number) => {
  const n = f - a;
  return n < 0 ? null : { drop: 1 - smooth(n / 6), ang: q(0.38 * Math.exp(-n / 22) * Math.cos(n * 0.32), 40) };
};
const beat9 = (f: number, cam: CamInfo, out: Stage) => {
  // aviators up from SHADES_UP_AT() (shock), then a knowing smirk; price tags drop in and swing on the numbers
  const up = SHADES_UP_AT(), sh = brockShades(f, up);
  const expr: Expr = f < up ? "stern" : f < cue("America", 9) ? "shock" : "smile";
  placeBrock(cam, f, out, ...SPOT.brockPile, { expr, shades: sh });
  const R = cam.right, B = SPOT.brockPile, tw = tmp.set(B[0] - cam.pos.x, 0, B[2] - cam.pos.z).normalize().clone();
  const tags: [string, string, number, number][] = [["25%", "#C9302A", cue("twenty-five", 9), -0.4], ["2.5%", "#2E8B57", cue("half", 9), 0.4]];
  for (const [txt, col, a, s] of tags) {
    const sw = tagSwing(f, a);
    if (!sw) continue;
    out.fx.push({ key: `tag${txt}|${sw.ang}`, cw: 640, ch: 640, draw: (p) => fxTag(p, txt, col, sw.ang),
      x: B[0] + R.x * s - 0.25 * tw.x, y: B[1] + 1.5 + 0.6 * sw.drop, z: B[2] + R.z * s - 0.25 * tw.z, w: 0.8, h: 0.8 });
  }
};
const beat10 = (f: number, cam: CamInfo, out: Stage) => {
  // officer peeks at the back seat (lean grows on "back seat"), then stamps the clipboard ON "passenger"
  const st = findWord("passenger", 0, 10), n = f - st;
  const peek = ramp(f, cue("back", 10), 8) * (1 - ramp(f, st - 8, 5));
  const raise = n < -8 ? 0 : n < -2 ? smooth((n + 8) / 6) : n < 0 ? 1 - smooth((n + 2) / 2) : 0;
  const hands: [[number, number], [number, number]] = [[0.42 + 0.06 * raise, 0.36 - 0.42 * raise], [0.36, 0.38]];
  const so: SideOpts = { lean: 10 + 16 * peek, hands, held: { kind: "clipstamp", k: n >= 0 ? 1 : 0 }, expr: n >= 0 ? "stern" : "neutral" };
  // peek target: the van's rear seat through the sliding-door glass (the van is parked there from inspectVanFrom())
  const seat = add(LOC.INSPECT_VAN, -0.35, 0, 0), to = f >= inspectVanFrom() ? seat : add(SPOT.officerVan, 0, 0, 1);
  workerAt(cam, f, out, 9, CUSTOMS, "cust", SPOT.officerVan, { kind: "side", to, so });
  if (n >= 0) {
    // the stamp impression, big enough to read at phone size, slapped onto the clipboard: 3 f overshoot then hold
    // R2 #6: sized to the camera distance so it spans >= 32 % of the frame width at any fov <= 45 deg
    // (0.32 x 2 d tan 22.5 x 9/16 = 0.149 d), never smaller than 0.95 m; centred on the clipboard, face-on
    const s = 1 + 0.35 * Math.max(0, 1 - n / 3), mir = facesLeft(cam, SPOT.officerVan, seat) ? -1 : 1;
    const at = add(SPOT.officerVan, 0, 1.05, 0);
    const R = cam.right, tw = tmp.copy(cam.pos).sub(new THREE.Vector3(...at)).setY(0).normalize();
    const d = cam.pos.distanceTo(new THREE.Vector3(...at)), W0 = Math.max(0.95, STAMP_FRAC * d);
    out.fx.push({ key: "stamp", cw: 760, ch: 300, draw: fxStamp, x: at[0] + R.x * 0.32 * mir + tw.x * 0.35, y: at[1] + 0.1 * W0, z: at[2] + R.z * 0.32 * mir + tw.z * 0.35, w: W0 * s, h: W0 * 0.395 * s });
  }
};
/** stamp width per metre of camera distance (see beat10) */
export const STAMP_FRAC = 0.149;
const beat11 = (f: number, cam: CamInfo, out: Stage) => {
  // suit -> pajamas: a 6-frame card flip, edge-on 3 f before "pajamas" lands, so the new card faces camera on the word
  const pj = cue("pajamas", 11), a = pj - 6, u = clamp01((f - a) / 6);
  const flip = Math.abs(Math.cos(Math.PI * u)), swapped = u >= 0.5;
  placeBrock(cam, f, out, ...SPOT.brockGate, { expr: swapped ? "smile_closed" : "smile", shades: 1, outfit: swapped ? PAJAMAS : BROCK, flip });
};
const beat12 = (f: number, cam: CamInfo, out: Stage) => {
  // officer slams the ledger ON SLAM_LEDGER(); Brock nervous (hand tugging his collar); cash slides across on "pay"
  const L = SLAM_LEDGER(), n = f - L;
  const up = n < -7 ? 0 : n < 0 ? smooth((n + 7) / 7) : 0;
  // hands up and out (elbows outside, clear of the face) for 7 f, then down flat on the desk ON the slam frame
  const hands: [[number, number], [number, number]] = n < -7 ? [[-0.12, 0.62], [0.12, 0.62]]
    : n < 0 ? [[-0.1 - 0.25 * up, 0.66 - 0.7 * up], [0.1 + 0.25 * up, 0.66 - 0.7 * up]] : [[-0.02, 0.66], [0.02, 0.66]];
  workerAt(cam, f, out, 9, CUSTOMS, "cust", SPOT.officerDesk, { kind: "front", fo: { expr: "stern", hands } }, 1);
  placeBrock(cam, f, out, ...SPOT.brockDesk, { expr: "nervous", shades: 1, hands: [null, [-0.3, 0.3 + 0.03 * Math.sin(f * 0.8)]], headTilt: q(1.5 * Math.sin(f * 0.9), 4) });
  const R = cam.right, D = LOC.DESK;
  // ledger: falls the last 4 f onto the desk top, lands ON the slam frame, then lies there
  if (n >= -4) {
    const drop = n < 0 ? (-n / 4) ** 2 : 0;
    const at = add(D, R.x * 0.25, DESK_TOP_Y - DOCK_Y + 0.16 + 0.6 * drop, R.z * 0.25 + 0.05);
    out.fx.push({ key: "ledger", cw: 500, ch: 300, draw: fxLedger, ...xyz(at), w: 0.62, h: 0.372 });
    if (n >= 0 && n < 6) { const uu = q((n + 2) / 8, 30); out.fx.push({ key: `burst${uu}`, cw: 500, ch: 500, draw: (p) => fxBurst(p, uu), ...xyz(add(at, 0, 0.02, -0.06)), w: 1.0, h: 1.0 }); }
  }
  // cash: slides from Brock's side to the officer's side over 10 f from "pay"
  const c0 = cue("pay", 12), k = ramp(f, c0, 10), bs = sideOf(cam, D as V3, SPOT.brockDesk);
  if (f >= c0 - 20) {
    const sx = bs * (0.55 - 1.0 * k), at = add(D, R.x * sx, DESK_TOP_Y - DOCK_Y + 0.13, R.z * sx - 0.25);
    out.fx.push({ key: "cash", cw: 500, ch: 320, draw: fxCash, ...xyz(at), w: 0.42, h: 0.27 });
  }
};
const beat13 = (f: number, cam: CamInfo, out: Stage) => {
  // the sepia 1964 card settles in (scale + roll) over the crossfade
  const k = ramp(f, S(13).a, 12);
  const s = 0.9 + 0.1 * k;
  out.fx.push({ key: "flash1964", cw: 1000, ch: 800, draw: fxFlashback, ...xyz(SPOT.flashback), w: 2.5 * s, h: 2.0 * s, rot: q(0.07 - 0.1 * k, 60) });
};
const beat14 = (f: number, cam: CamInfo, out: Stage) => {
  // deadpan chicken on the pile: blinks once on "fight", head tilts on "chicken", clucks on CLUCK_AT()
  const C = SPOT.chicken, cl = CLUCK_AT() - LEAD;
  const cluck = pulse(f, cl, 2, 6, 5), tilt = Math.max(pulse(f, cue("chicken", 14), 3, 6, 6) * 0.6, cluck);
  const blinkF = cue("fight", 14), bk = f - blinkF >= 0 && f - blinkF < 4 ? LID[f - blinkF] : 0;
  const mirror = cam.right.x * 1 + cam.right.z * 0 < 0; // faces world +x on screen-right when the camera allows
  const light = light2D(cam, mirror), d = cam.pos.distanceTo(tmp.set(C[0], C[1] + 0.3, C[2]));
  const sc = 0.34, [w, h, k] = tier(d / sc);
  const ck = q(cluck, 10), tk = q(tilt, 10);
  out.places.push({ key: `chk|${ck}|${tk}|${bk}|${q(light)}`, x: C[0], y: C[1], z: C[2], scale: sc, mirror,
    draw: (p) => chicken(p, { light, blink: bk, cluck: ck, tilt: tk }), size: [w, h, k] });
  blob(out, C[0], C[1], C[2], 0.45);
};

/** extra stage callbacks (a sandbox or a short can add cast to any shot without editing stage()) */
export const STAGE_EXTRA: ((id: number, f: number, cam: CamInfo, out: Stage) => void)[] = [];
const BEAT: Record<number, (f: number, cam: CamInfo, out: Stage) => void> = {
  1: beat1, 2: beat2, 3: beat3, 4: beat4, 6: beat6, 7: beat7, 8: beat8, 9: beat9, 10: beat10, 11: beat11, 12: beat12, 13: beat13, 14: beat14,
};

/** everything with a face (and every fx card) in shot `id` at absolute frame f */
export const stage = (id: number, f: number, cam: CamInfo): Stage => {
  const out: Stage = { places: [], fx: [] };
  LNAME = S(id).light;
  findSun(cam, SUN);
  BEAT[id]?.(f, cam, out);
  for (const fn of STAGE_EXTRA) fn(id, f, cam, out);
  return out;
};
