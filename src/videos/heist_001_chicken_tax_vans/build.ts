// Port set builder for heist_001 ("The Seats Nobody Sat In"):
// Concrete quay, bollards, painted yard/road markings, harbour cranes, stacked containers, lamp posts,
// ro-ro cargo ship + open stern ramp, 64 generic white cargo vans with switchable parts (rear seat,
// seatbelts, rear window glass vs sliding metal panels, sliding side door), open-sided processing shed,
// messy 40-seat pile, customs booth + barrier arm, and customs desk.
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { DOCK_Y, LOC, PILE_R, PILE_TOP_Y, PortSet, VanHandle } from "./layout";
import {
  asphaltHD, concreteHD, corrugatedHD, crateWoodHD, ctex, deskWoodHD, hazardHD, hullPlateHD,
  rep, rng, seatFabricHD, vanBodyHD, vanPanelHD,
} from "./paint";
import { twoTone } from "./shade";

export type Kit = Record<string, THREE.Object3D>;
/** Foreground harbour prop GLBs relative to public/, keyed by basename ("fg_bollard", "fg_crate", "fg_pallet", "fg_cone"). */
export const KIT_FILES: string[] = [
  "heist_001/fg_bollard.glb",
  "heist_001/fg_crate.glb",
  "heist_001/fg_pallet.glb",
  "heist_001/fg_cone.glb",
];

export const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const clamp01 = (x: number) => Math.max(0, Math.min(1, x));

// ---------------- shared materials & geometry helpers ----------------
const mats = new Map<string, THREE.Material>();
export const lam = (key: string, make: () => THREE.MeshLambertMaterialParameters) => {
  let m = mats.get(key) as THREE.MeshLambertMaterial | undefined;
  if (!m) {
    m = twoTone(new THREE.MeshLambertMaterial(make()));
    mats.set(key, m);
  }
  return m;
};
const phong = (key: string, make: () => THREE.MeshPhongMaterialParameters) => {
  let m = mats.get(key) as THREE.MeshPhongMaterial | undefined;
  if (!m) {
    m = twoTone(new THREE.MeshPhongMaterial(make()), 0.3);
    mats.set(key, m);
  }
  return m;
};

const lamOf = new Map<string, THREE.MeshLambertMaterial>();
const toLambert = (m: THREE.Material) => {
  let l = lamOf.get(m.uuid);
  if (!l) {
    const s = m as THREE.MeshStandardMaterial;
    const isWood = m.name === "fgPalletWood";
    const isDarkWood = m.name === "fgPalletDark";
    // crate: mint-painted planks + cream frame (r1 deskWood read as a black block at night, Y' ~.05 at 1367/1468)
    const isCrate = m.name === "fgCratePlanks", isCrateFrame = m.name === "fgCrateFrame";
    l = twoTone(new THREE.MeshLambertMaterial({
      color: isWood ? new THREE.Color("#e8c8a2") : isDarkWood ? new THREE.Color("#c89e72") : isCrate ? new THREE.Color("#ffffff")
        : isCrateFrame ? new THREE.Color("#f2ead8") : (s.color?.clone() ?? new THREE.Color("#ffffff")),
      map: (isWood || isDarkWood) ? deskWoodHD() : (isCrate || isCrateFrame) ? crateWoodHD() : (s.map ?? null),
      side: s.side,
      alphaTest: s.alphaTest,
    }));
    lamOf.set(m.uuid, l);
  }
  return l;
};

const kitBoxes = new Map<THREE.Object3D, THREE.Box3>();
/** Clone a Kit GLB prop with two-tone Lambert materials, base at y = 0, scaled to height h (metres). */
export const kitClone = (kit: Kit, name: string, h: number): THREE.Object3D | null => {
  const o = kit[name] ?? kit[`heist_001/${name}.glb`];
  if (!o) return null;
  let box = kitBoxes.get(o);
  if (!box) { box = new THREE.Box3().setFromObject(o); kitBoxes.set(o, box); }
  const c = o.clone(true), s = h / Math.max(0.01, box.max.y - box.min.y);
  c.traverse((x) => {
    const mesh = x as THREE.Mesh;
    if (mesh.isMesh) {
      mesh.material = toLambert(Array.isArray(mesh.material) ? mesh.material[0] : mesh.material);
      mesh.castShadow = false;
      mesh.receiveShadow = true;
    }
  });
  const g = new THREE.Group();
  c.position.y = -box.min.y * s;
  c.scale.setScalar(s);
  g.add(c);
  return g;
};

const f32 = (a: THREE.BufferAttribute | THREE.InterleavedBufferAttribute) => {
  const out = new Float32Array(a.count * a.itemSize);
  for (let i = 0; i < a.count; i++) for (let k = 0; k < a.itemSize; k++) out[i * a.itemSize + k] = a.getComponent(i, k);
  return new THREE.Float32BufferAttribute(out, a.itemSize);
};

const normGeo = (geo: THREE.BufferGeometry) => {
  const src = geo.index ? geo.toNonIndexed() : geo;
  const x = new THREE.BufferGeometry();
  x.setAttribute("position", f32(src.attributes.position));
  if (src.attributes.normal) x.setAttribute("normal", f32(src.attributes.normal)); else x.computeVertexNormals();
  x.setAttribute("uv", src.attributes.uv ? f32(src.attributes.uv) : new THREE.Float32BufferAttribute(new Float32Array(src.attributes.position.count * 2), 2));
  return x;
};

const mergeSafe = (list: THREE.BufferGeometry[]) => mergeGeometries(list.map(normGeo), false);

export const quad = (a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3, d: THREE.Vector3, u1 = 1, v1 = 1, u0 = 0, v0 = 0) => {
  const g = new THREE.BufferGeometry();
  const n = new THREE.Vector3().subVectors(b, a).cross(new THREE.Vector3().subVectors(d, a)).normalize();
  g.setAttribute("position", new THREE.Float32BufferAttribute([a, b, c, a, c, d].flatMap((v) => [v.x, v.y, v.z]), 3));
  g.setAttribute("normal", new THREE.Float32BufferAttribute([0, 1, 2, 3, 4, 5].flatMap(() => [n.x, n.y, n.z]), 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute([u0, v0, u1, v0, u1, v1, u0, v0, u1, v1, u0, v1], 2));
  return g;
};

export const tri = (a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3) => {
  const g = new THREE.BufferGeometry();
  const n = new THREE.Vector3().subVectors(b, a).cross(new THREE.Vector3().subVectors(c, a)).normalize();
  g.setAttribute("position", new THREE.Float32BufferAttribute([a, b, c].flatMap((v) => [v.x, v.y, v.z]), 3));
  g.setAttribute("normal", new THREE.Float32BufferAttribute([0, 1, 2].flatMap(() => [n.x, n.y, n.z]), 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute([0, 0, 1, 0, 0.5, 1], 2));
  return g;
};

export const boxGeo = (min: THREE.Vector3, max: THREE.Vector3, tile = 0, bottom = false) => {
  const [x0, y0, z0] = [min.x, min.y, min.z], [x1, y1, z1] = [max.x, max.y, max.z];
  const t = (a: number) => (tile ? a / tile : 1);
  const w = x1 - x0, h = y1 - y0, d = z1 - z0;
  const faces = [
    quad(V(x0, y0, z1), V(x1, y0, z1), V(x1, y1, z1), V(x0, y1, z1), t(w), t(h)),
    quad(V(x1, y0, z0), V(x0, y0, z0), V(x0, y1, z0), V(x1, y1, z0), t(w), t(h)),
    quad(V(x0, y0, z0), V(x0, y0, z1), V(x0, y1, z1), V(x0, y1, z0), t(d), t(h)),
    quad(V(x1, y0, z1), V(x1, y0, z0), V(x1, y1, z0), V(x1, y1, z1), t(d), t(h)),
    quad(V(x0, y1, z1), V(x1, y1, z1), V(x1, y1, z0), V(x0, y1, z0), t(w), t(d)),
  ];
  if (bottom) faces.push(quad(V(x0, y0, z0), V(x1, y0, z0), V(x1, y0, z1), V(x0, y0, z1), t(w), t(d)));
  return mergeGeometries(faces, false);
};

export class Batch {
  private g = new Map<THREE.Material, THREE.BufferGeometry[]>();
  add(geo: THREE.BufferGeometry, mat: THREE.Material, m?: THREE.Matrix4) {
    const src = geo.index ? geo.toNonIndexed() : geo;
    const x = new THREE.BufferGeometry();
    x.setAttribute("position", f32(src.attributes.position));
    if (src.attributes.normal) x.setAttribute("normal", f32(src.attributes.normal)); else x.computeVertexNormals();
    x.setAttribute("uv", src.attributes.uv ? f32(src.attributes.uv) : new THREE.Float32BufferAttribute(new Float32Array(src.attributes.position.count * 2), 2));
    if (m) x.applyMatrix4(m);
    const l = this.g.get(mat);
    if (l) l.push(x); else this.g.set(mat, [x]);
  }
  build(parent: THREE.Object3D, cast = true) {
    for (const [mat, list] of this.g) {
      const mesh = new THREE.Mesh(mergeGeometries(list, false), mat);
      mesh.castShadow = cast; mesh.receiveShadow = true; mesh.matrixAutoUpdate = false;
      parent.add(mesh);
    }
    this.g.clear();
  }
}

const beamGeo = (a: THREE.Vector3, b: THREE.Vector3, w: number, d = w) => {
  const g = new THREE.BoxGeometry(w, a.distanceTo(b), d);
  const m = new THREE.Matrix4().compose(
    a.clone().add(b).multiplyScalar(0.5),
    new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), b.clone().sub(a).normalize()),
    V(1, 1, 1),
  );
  return g.applyMatrix4(m);
};

const M4 = (x: number, y: number, z: number, ry = 0, sx = 1, sy = sx, sz = sx) =>
  new THREE.Matrix4().compose(V(x, y, z), new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), ry), V(sx, sy, sz));

/** Non-square CanvasTexture (#6574b8..#8d9cdb) so shade.ts uWinGlow lights booth & bridge windows at night. */
const glowWinTex = () => ctex("portGlowWin", 256, 192, (g) => {
  const gr = g.createLinearGradient(0, 0, 0, 192);
  gr.addColorStop(0, "#8d9cdb"); gr.addColorStop(1, "#5761a8");
  g.fillStyle = gr; g.fillRect(0, 0, 256, 192);
  g.fillStyle = "rgba(255,255,255,0.42)";
  g.save(); g.translate(80, 96); g.rotate(Math.PI / 4); g.fillRect(-10, -140, 16, 280); g.restore();
  g.save(); g.translate(145, 96); g.rotate(Math.PI / 4); g.fillRect(-5, -140, 8, 280); g.restore();
  g.strokeStyle = "rgba(46,52,68,0.65)"; g.lineWidth = 6; g.strokeRect(3, 3, 250, 186);
});

// ---------------- rear bench seat (ONE model shared by every van and LOC.PILE) ----------------
// 3-place van rear bench: 3 upholstered seat cushions + 3 backrest panels (tilted back) + 3 headrests on chrome posts,
// navy fabric with light piping on every panel edge (seatFabricHD), steel legs/rails/hinge brackets underneath.
// Local frame: origin on the floor under the seat centre, +z = the front (knees side), 1.33 m wide, 1.0 m tall.
/** seat-cushion top surface above the seat origin (the beat-14 chicken stands on this of the pile's crown seat) */
export const SEAT_TOP = 0.30;
/** [w, h, d, cx, cy, cz, tiltX, roundRadius, fabric?] */
type SeatPart = [number, number, number, number, number, number, number, number, boolean];
const SEAT_PARTS: SeatPart[] = (() => {
  const P: SeatPart[] = [];
  const BACK_TILT = -0.14;
  for (const sx of [-0.445, 0, 0.445]) {
    P.push([0.43, 0.15, 0.49, sx, 0.225, 0.025, 0, 0.05, true]);           // seat cushion
    P.push([0.43, 0.50, 0.14, sx, 0.55, -0.17, BACK_TILT, 0.05, true]);     // backrest panel
    P.push([0.27, 0.15, 0.10, sx, 0.935, -0.225, BACK_TILT, 0.045, true]);  // headrest
    for (const px of [-0.065, 0.065]) P.push([0.022, 0.11, 0.022, sx + px, 0.815, -0.215, BACK_TILT, 0, false]); // posts
  }
  for (const z of [-0.17, 0.17]) P.push([1.24, 0.04, 0.04, 0, 0.13, z, 0, 0, false]);          // front/rear rails
  for (const x of [-0.56, 0.56]) {
    P.push([0.04, 0.04, 0.38, x, 0.13, 0, 0, 0, false]);                                     // side rails
    for (const z of [-0.17, 0.17]) {
      P.push([0.04, 0.13, 0.04, x, 0.065, z, 0, 0, false]);                                  // legs
      P.push([0.11, 0.016, 0.11, x, 0.008, z, 0, 0, false]);                                 // floor feet
    }
  }
  for (const x of [-0.675, 0.675]) P.push([0.022, 0.17, 0.11, x, 0.31, -0.16, 0, 0, false]); // backrest hinge brackets
  return P;
})();
const partMatrix = (p: SeatPart) =>
  new THREE.Matrix4().compose(V(p[3], p[4], p[5]), new THREE.Quaternion().setFromAxisAngle(V(1, 0, 0), p[6]), V(1, 1, 1));

type SeatCache = { cushion: THREE.BufferGeometry; frame: THREE.BufferGeometry; cushionMat: THREE.Material; frameMat: THREE.Material };
let seatCache: SeatCache | null = null;
const getSeatCache = (): SeatCache => {
  if (seatCache) return seatCache;
  const cParts: THREE.BufferGeometry[] = [];
  const fParts: THREE.BufferGeometry[] = [];
  for (const p of SEAT_PARTS) {
    const g = p[7] > 0 ? new RoundedBoxGeometry(p[0], p[1], p[2], 2, p[7]) : new THREE.BoxGeometry(p[0], p[1], p[2]);
    g.applyMatrix4(partMatrix(p));
    (p[8] ? cParts : fParts).push(g);
  }
  seatCache = {
    cushion: mergeSafe(cParts),
    frame: mergeSafe(fParts),
    // own twoTone with a low shade lift: the full additive lift turns any dark albedo lavender (r1: #593d87 on a #695393 quay)
    cushionMat: (() => { const m = twoTone(new THREE.MeshLambertMaterial({ map: seatFabricHD() }), 0.35); m.name = "seatFabricNavy"; return m; })(),
    frameMat: phong("seatSteel", () => ({ color: "#9aa3b2", specular: "#d8dee8", shininess: 40 })),
  };
  return seatCache;
};

const makeBenchSeat = () => {
  const sc = getSeatCache();
  const g = new THREE.Group();
  const cm = new THREE.Mesh(sc.cushion, sc.cushionMat);
  const fm = new THREE.Mesh(sc.frame, sc.frameMat);
  cm.castShadow = cm.receiveShadow = true;
  fm.castShadow = fm.receiveShadow = true;
  g.add(cm, fm);
  return g;
};

/** Solid sample points of the bench (seat-local, ~11 cm grid through every part) used to settle seats on the pile. */
const seatSamples = (() => {
  let pts: THREE.Vector3[] | null = null;
  return () => {
    if (pts) return pts;
    pts = [];
    for (const p of SEAT_PARTS) {
      const m = partMatrix(p);
      const n = (s: number) => Math.max(2, Math.ceil(s / 0.11) + 1);
      const [nx, ny, nz] = [n(p[0]), n(p[1]), n(p[2])];
      for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) for (let k = 0; k < nz; k++)
        pts.push(V((i / (nx - 1) - 0.5) * p[0], (j / (ny - 1) - 0.5) * p[1], (k / (nz - 1) - 0.5) * p[2]).applyMatrix4(m));
    }
    return pts;
  };
})();

// ---------------- generic small white cargo van (no logo, no badge, no text) ----------------
type VanCache = {
  body: THREE.BufferGeometry; trim: THREE.BufferGeometry; chrome: THREE.BufferGeometry;
  lightsF: THREE.BufferGeometry; lightsR: THREE.BufferGeometry; frontGlass: THREE.BufferGeometry;
  interior: THREE.BufferGeometry; doorBody: THREE.BufferGeometry; doorTrim: THREE.BufferGeometry;
  doorGlass: THREE.BufferGeometry; doorPanel: THREE.BufferGeometry;
  rearGlass: THREE.BufferGeometry; rearPanels: THREE.BufferGeometry[];
  belts: THREE.BufferGeometry; buckles: THREE.BufferGeometry; latch: THREE.BufferGeometry;
  mats: Record<string, THREE.Material>;
};
let vanCache: VanCache | null = null;
const getVanCache = (): VanCache => {
  if (vanCache) return vanCache;
  const bodyP: THREE.BufferGeometry[] = [];
  const trimP: THREE.BufferGeometry[] = [];
  const chromeP: THREE.BufferGeometry[] = [];
  const lfP: THREE.BufferGeometry[] = [];
  const lrP: THREE.BufferGeometry[] = [];
  const fgP: THREE.BufferGeometry[] = [];
  const intP: THREE.BufferGeometry[] = [];
  const dBodyP: THREE.BufferGeometry[] = [];
  const dTrimP: THREE.BufferGeometry[] = [];
  const dGlassP: THREE.BufferGeometry[] = [];
  const dPanelP: THREE.BufferGeometry[] = [];
  const rgP: THREE.BufferGeometry[] = [];
  const rpList: THREE.BufferGeometry[] = [];

  const pushBox = (arr: THREE.BufferGeometry[], x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, rx = 0, ry = 0) => {
    const g = boxGeo(V(-(x1 - x0) / 2, -(y1 - y0) / 2, -(z1 - z0) / 2), V((x1 - x0) / 2, (y1 - y0) / 2, (z1 - z0) / 2), 1.5, true);
    if (rx) g.rotateX(rx);
    if (ry) g.rotateY(ry);
    g.translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
    arr.push(g);
  };

  // Wheels (4 smooth 36-segment cylinders) + silver hubcaps
  for (const [wx, wz] of [[-0.81, 1.32], [0.81, 1.32], [-0.81, -1.32], [0.81, -1.32]] as const) {
    const tire = new THREE.CylinderGeometry(0.32, 0.32, 0.22, 36);
    tire.rotateZ(Math.PI / 2);
    tire.translate(wx, 0.32, wz);
    trimP.push(tire);
    const rim = new THREE.CylinderGeometry(0.185, 0.185, 0.235, 24);
    rim.rotateZ(Math.PI / 2);
    rim.translate(wx, 0.32, wz);
    chromeP.push(rim);
  }

  // Lower bumpers, sill guards, grille, headlights, taillights, blank plate, mirrors
  pushBox(trimP, -0.93, 0.93, 0.24, 0.48, 2.02, 2.22); // front bumper
  pushBox(trimP, -0.93, 0.93, 0.24, 0.48, -2.22, -2.02); // rear bumper
  pushBox(trimP, -0.62, 0.62, 0.50, 0.78, 2.13, 2.20); // generic slatted radiator grille (no oval/badge)
  for (const gy of [0.57, 0.64, 0.71]) pushBox(chromeP, -0.56, 0.56, gy, gy + 0.025, 2.19, 2.215);
  for (const sx of [-1, 1]) {
    pushBox(lfP, sx > 0 ? 0.60 : -0.87, sx > 0 ? 0.87 : -0.60, 0.56, 0.78, 2.08, 2.20); // headlights
    pushBox(lrP, sx > 0 ? 0.74 : -0.89, sx > 0 ? 0.89 : -0.74, 0.62, 1.24, -2.21, -2.14); // taillights
    pushBox(trimP, sx > 0 ? 0.89 : -0.95, sx > 0 ? 0.95 : -0.89, 0.52, 0.61, -2.06, -0.94); // rear side trim
    pushBox(trimP, sx > 0 ? 0.89 : -0.95, sx > 0 ? 0.95 : -0.89, 0.52, 0.61, 0.26, 1.00); // front door trim
    pushBox(trimP, sx > 0 ? 0.90 : -1.04, sx > 0 ? 1.04 : -0.90, 1.12, 1.28, 1.02, 1.15); // side mirror housing
    pushBox(trimP, sx > 0 ? 0.86 : -0.93, sx > 0 ? 0.93 : -0.86, 1.14, 1.20, 1.05, 1.12); // mirror arm
  }
  pushBox(trimP, -0.95, -0.89, 0.52, 0.61, -0.92, 0.24); // left-side middle trim (fixed side)
  pushBox(chromeP, -0.24, 0.24, 0.34, 0.45, 2.215, 2.225); // blank front plate
  pushBox(chromeP, -0.58, -0.10, 0.64, 0.75, -2.205, -2.195); // blank rear plate

  // Main body shell: floor, sloped hood, cab, roof, left wall (window cutouts), right wall (sliding door cutout at z = -0.92..+0.24)
  pushBox(bodyP, -0.89, 0.89, 0.34, 0.42, -2.16, 2.06); // underfloor pan
  pushBox(bodyP, -0.89, 0.89, 0.42, 0.96, 1.42, 2.16); // lower nose
  // Sloped hood top
  const hood = quad(V(-0.88, 0.94, 2.16), V(0.88, 0.94, 2.16), V(0.88, 1.12, 1.38), V(-0.88, 1.12, 1.38));
  bodyP.push(hood);
  pushBox(bodyP, -0.89, 0.89, 0.42, 1.08, 1.02, 1.44); // cowl/fender block
  // Windshield + A-pillars (raked from z = 1.40, y = 1.10 to z = 0.88, y = 1.84)
  for (const sx of [-1, 1]) {
    bodyP.push(beamGeo(V(sx * 0.82, 1.08, 1.38), V(sx * 0.80, 1.84, 0.88), 0.12, 0.12));
    pushBox(bodyP, sx > 0 ? 0.78 : -0.90, sx > 0 ? 0.90 : -0.78, 0.42, 1.05, 0.24, 1.38); // front cab door lower
    pushBox(bodyP, sx > 0 ? 0.78 : -0.90, sx > 0 ? 0.90 : -0.78, 1.05, 1.72, 0.24, 0.35); // B-pillar
    pushBox(bodyP, sx > 0 ? 0.78 : -0.90, sx > 0 ? 0.90 : -0.78, 1.66, 1.84, 0.24, 0.92); // front door header
    // Front door window glass
    fgP.push(quad(
      V(sx * 0.84, 1.05, sx > 0 ? 0.35 : 1.24),
      V(sx * 0.84, 1.05, sx > 0 ? 1.24 : 0.35),
      V(sx * 0.82, 1.66, sx > 0 ? 0.88 : 0.35),
      V(sx * 0.82, 1.66, sx > 0 ? 0.35 : 0.88),
    ));
  }
  // Windshield glass
  fgP.push(quad(V(-0.76, 1.10, 1.38), V(0.76, 1.10, 1.38), V(0.74, 1.80, 0.90), V(-0.74, 1.80, 0.90)));

  // Clean two-stepped roof (no overlapping cylinders -> zero dotted ink artifacts)
  pushBox(bodyP, -0.89, 0.89, 1.76, 1.88, -2.18, 0.90);
  pushBox(bodyP, -0.78, 0.78, 1.88, 1.93, -2.12, 0.82);

  // Left wall (-x, solid fixed side with two rear window cutouts: -0.86..+0.16 and -1.96..-1.04)
  pushBox(bodyP, -0.90, -0.78, 0.42, 1.04, -2.18, 0.24); // lower wall
  pushBox(bodyP, -0.90, -0.78, 1.66, 1.80, -2.18, 0.24); // upper rail
  pushBox(bodyP, -0.90, -0.78, 1.04, 1.66, -1.04, -0.86); // C-pillar
  pushBox(bodyP, -0.90, -0.78, 1.04, 1.66, -2.18, -1.96); // D-pillar
  pushBox(bodyP, -0.90, -0.78, 1.04, 1.66, 0.16, 0.24);   // B-pillar extension

  // Right wall (+x, camera side on HERO_VAN): OPEN sliding doorway at z = -0.92..+0.24; rear quarter panel at z = -2.18..-0.92
  pushBox(bodyP, 0.78, 0.90, 0.42, 1.04, -2.18, -0.92); // rear quarter lower
  pushBox(bodyP, 0.78, 0.90, 1.66, 1.80, -2.18, -0.92); // rear quarter upper
  pushBox(bodyP, 0.78, 0.90, 1.04, 1.66, -1.04, -0.92); // C-pillar
  pushBox(bodyP, 0.78, 0.90, 1.04, 1.66, -2.18, -1.96); // D-pillar
  pushBox(trimP, 0.89, 0.93, 1.00, 1.04, -1.96, -0.92); // exposed sliding door track rail

  // Rear barn doors (z = -2.18, twin doors with window cutouts)
  pushBox(bodyP, -0.88, 0.88, 0.42, 1.06, -2.19, -2.08); // lower rear doors
  pushBox(bodyP, -0.88, 0.88, 1.64, 1.80, -2.19, -2.08); // upper rear header
  pushBox(bodyP, -0.10, 0.10, 1.06, 1.64, -2.19, -2.08); // center split stile
  pushBox(bodyP, -0.88, -0.74, 1.06, 1.64, -2.19, -2.08); // left corner pillar
  pushBox(bodyP, 0.74, 0.88, 1.06, 1.64, -2.19, -2.08); // right corner pillar
  pushBox(trimP, -0.015, 0.015, 0.43, 1.78, -2.20, -2.185); // center door seam
  pushBox(trimP, 0.05, 0.14, 0.82, 0.96, -2.21, -2.185); // rear door handle

  // Interior floor mat, front seats, dashboard, steering wheel, wheel wells inside cargo bay
  pushBox(intP, -0.78, 0.78, 0.415, 0.435, -2.08, 1.38); // interior floor
  pushBox(intP, -0.78, 0.78, 0.68, 1.04, 0.98, 1.38);    // dashboard
  const wheel = new THREE.TorusGeometry(0.16, 0.024, 8, 18);
  wheel.rotateX(0.5);
  wheel.translate(0.38, 0.98, 0.92);
  intP.push(wheel);
  for (const fx of [-0.42, 0.42]) {
    pushBox(intP, fx - 0.22, fx + 0.22, 0.44, 0.58, 0.42, 0.86); // front seat base
    pushBox(intP, fx - 0.21, fx + 0.21, 0.58, 1.18, 0.38, 0.50, -0.12); // front seat back
    pushBox(intP, fx - 0.12, fx + 0.12, 1.18, 1.34, 0.34, 0.44); // front headrest
  }
  for (const sx of [-1, 1]) pushBox(intP, sx > 0 ? 0.58 : -0.78, sx > 0 ? 0.78 : -0.58, 0.42, 0.68, -1.68, -0.96); // interior rear wheel arches

  // Sliding side door (+x side, z = -0.92..+0.24)
  pushBox(dBodyP, 0.81, 0.90, 0.42, 1.04, -0.91, 0.23); // door lower panel
  pushBox(dBodyP, 0.81, 0.90, 1.66, 1.78, -0.91, 0.23); // door upper header
  pushBox(dBodyP, 0.81, 0.90, 1.04, 1.66, -0.91, -0.81); // rear stile
  pushBox(dBodyP, 0.81, 0.90, 1.04, 1.66, 0.13, 0.23);   // front stile
  pushBox(dTrimP, 0.89, 0.95, 0.52, 0.61, -0.91, 0.23);  // rubbing strip on door
  pushBox(dTrimP, 0.89, 0.94, 0.88, 0.96, 0.04, 0.16);   // door handle
  // Sliding door window glass + metal blanking panel
  dGlassP.push(quad(V(0.855, 1.04, -0.81), V(0.855, 1.04, 0.13), V(0.855, 1.66, 0.13), V(0.855, 1.66, -0.81)));
  dGlassP.push(quad(V(0.85, 1.04, 0.13), V(0.85, 1.04, -0.81), V(0.85, 1.66, -0.81), V(0.85, 1.66, 0.13)));
  pushBox(dPanelP, 0.835, 0.915, 1.03, 1.67, -0.82, 0.14);

  // Rear windows (glass + metal blanking panels):
  // 0: +x rear quarter, 1: -x rear quarter, 2: -x forward rear window, 3 & 4: rear barn door windows
  const addRearWin = (x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, nx: number, nz: number) => {
    const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
    if (nx !== 0) {
      rgP.push(quad(V(cx, y0, z0), V(cx, y0, z1), V(cx, y1, z1), V(cx, y1, z0)));
      rgP.push(quad(V(cx, y0, z1), V(cx, y0, z0), V(cx, y1, z0), V(cx, y1, z1)));
    } else {
      rgP.push(quad(V(x0, y0, cz), V(x1, y0, cz), V(x1, y1, cz), V(x0, y1, cz)));
      rgP.push(quad(V(x1, y0, cz), V(x0, y0, cz), V(x0, y1, cz), V(x1, y1, cz)));
    }
    const g = new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0);
    g.translate(cx, (y0 + y1) / 2, cz);
    rpList.push(g);
  };
  addRearWin(0.82, 0.91, 1.03, 1.67, -1.97, -1.03, 1, 0);   // +x rear quarter
  addRearWin(-0.91, -0.82, 1.03, 1.67, -1.97, -1.03, -1, 0); // -x rear quarter
  addRearWin(-0.91, -0.82, 1.03, 1.67, -0.87, 0.17, -1, 0);  // -x opposite sliding door
  addRearWin(-0.75, -0.10, 1.05, 1.65, -2.20, -2.10, 0, -1); // rear left door
  addRearWin(0.10, 0.75, 1.05, 1.65, -2.20, -2.10, 0, -1);   // rear right door

  // Seat belts (diagonal webbing + buckle stalks + red release buttons)
  const beltP: THREE.BufferGeometry[] = [];
  const buckP: THREE.BufferGeometry[] = [];
  const latP: THREE.BufferGeometry[] = [];
  for (const bx of [-0.46, 0.46]) {
    const sx = Math.sign(bx);
    // Shoulder belt from upper pillar down diagonally across seat backrest to hip anchor
    beltP.push(beamGeo(V(sx * 0.74, 1.46, -0.56), V(bx - sx * 0.16, 0.66, -0.26), 0.055, 0.02));
    // Lap strap + buckle stalk
    beltP.push(beamGeo(V(bx + sx * 0.14, 0.64, -0.28), V(bx - sx * 0.16, 0.66, -0.22), 0.055, 0.02));
    beltP.push(beamGeo(V(bx - sx * 0.18, 0.44, -0.26), V(bx - sx * 0.18, 0.66, -0.22), 0.03, 0.02));
    const b1 = new THREE.BoxGeometry(0.055, 0.065, 0.035);
    b1.translate(bx - sx * 0.18, 0.67, -0.20);
    buckP.push(b1);
    const l1 = new THREE.BoxGeometry(0.045, 0.045, 0.025);
    l1.translate(bx - sx * 0.18, 0.65, -0.185);
    latP.push(l1);
  }

  vanCache = {
    body: mergeSafe(bodyP),
    trim: mergeSafe(trimP),
    chrome: mergeSafe(chromeP),
    lightsF: mergeSafe(lfP),
    lightsR: mergeSafe(lrP),
    frontGlass: mergeSafe(fgP),
    interior: mergeSafe(intP),
    doorBody: mergeSafe(dBodyP),
    doorTrim: mergeSafe(dTrimP),
    doorGlass: mergeSafe(dGlassP),
    doorPanel: mergeSafe(dPanelP),
    rearGlass: mergeSafe(rgP),
    rearPanels: rpList,
    belts: mergeSafe(beltP),
    buckles: mergeSafe(buckP),
    latch: mergeSafe(latP),
    mats: {
      body: lam("vanBody", () => ({ map: vanBodyHD() })),
      panel: lam("vanPanel", () => ({ map: vanPanelHD() })),
      trim: lam("vanTrim", () => ({ color: "#424856" })),
      chrome: phong("vanChrome", () => ({ color: "#c2c8d2", specular: "#e8ecf2", shininess: 45 })),
      lightF: lam("vanHeadlight", () => ({ color: "#f3ecd8" })),
      lightR: lam("vanTaillight", () => ({ color: "#cc443c" })),
      glass: twoTone(new THREE.MeshLambertMaterial({ color: "#6892d4", transparent: true, opacity: 0.48, depthWrite: false, side: THREE.DoubleSide })),
      interior: lam("vanInt", () => ({ color: "#686e7c" })),
      belt: lam("vanBelt", () => ({ color: "#323746" })),
      buckleRed: lam("vanBuckleRed", () => ({ color: "#db4838" })),
    },
  };
  return vanCache;
};

const makeVan = (): VanHandle => {
  const vc = getVanCache();
  const root = new THREE.Group();
  const m = (g: THREE.BufferGeometry, mat: THREE.Material, cast = true) => {
    const mesh = new THREE.Mesh(g, mat);
    mesh.castShadow = cast; mesh.receiveShadow = true;
    return mesh;
  };
  root.add(
    m(vc.body, vc.mats.body),
    m(vc.trim, vc.mats.trim),
    m(vc.chrome, vc.mats.chrome),
    m(vc.lightsF, vc.mats.lightF),
    m(vc.lightsR, vc.mats.lightR),
    m(vc.frontGlass, vc.mats.glass, false),
    m(vc.interior, vc.mats.interior),
  );

  // Sliding side door
  const doorGroup = new THREE.Group();
  const doorGlass = m(vc.doorGlass, vc.mats.glass, false);
  const doorPanel = m(vc.doorPanel, vc.mats.panel);
  doorPanel.visible = false;
  doorGroup.add(m(vc.doorBody, vc.mats.body), m(vc.doorTrim, vc.mats.trim), doorGlass, doorPanel);
  root.add(doorGroup);

  // Rear glass vs sliding metal blanking panels
  const rearGlass = m(vc.rearGlass, vc.mats.glass, false);
  const panelsGroup = new THREE.Group();
  const panelMeshes = vc.rearPanels.map((g) => {
    const pm = m(g, vc.mats.panel);
    panelsGroup.add(pm);
    return pm;
  });
  panelsGroup.visible = false;
  root.add(rearGlass, panelsGroup);

  // Rear bench seat & seatbelts
  const seatGroup = makeBenchSeat();
  seatGroup.position.set(0, 0.42, -0.35);
  const beltsGroup = new THREE.Group();
  beltsGroup.add(m(vc.belts, vc.mats.belt), m(vc.buckles, vc.mats.buckleRed), m(vc.latch, vc.mats.chrome));
  root.add(seatGroup, beltsGroup);

  return {
    root,
    setRearSeat(on: boolean) {
      seatGroup.visible = on;
    },
    setBelts(on: boolean) {
      beltsGroup.visible = on;
    },
    setPanels(k: number) {
      const t = clamp01(k);
      const showGlass = t < 0.99;
      const showPanels = t > 0.01;
      rearGlass.visible = showGlass;
      doorGlass.visible = showGlass;
      panelsGroup.visible = showPanels;
      doorPanel.visible = showPanels;
      if (showPanels) {
        const dropY = (1 - t) * 0.46;
        const out = (1 - t) * 0.04;
        doorPanel.position.set(out, dropY, 0);
        // 0: +x quarter, 1: -x quarter, 2: -x forward, 3 & 4: rear doors
        panelMeshes[0].position.set(out, dropY, 0);
        panelMeshes[1].position.set(-out, dropY, 0);
        panelMeshes[2].position.set(-out, dropY, 0);
        panelMeshes[3].position.set(0, dropY, -out);
        panelMeshes[4].position.set(0, dropY, -out);
      }
    },
    setDoorOpen(k: number) {
      const t = clamp01(k);
      const pop = Math.sin(Math.min(1, t * 3.5) * (Math.PI / 2)) * 0.08;
      doorGroup.position.set(t > 0.001 ? pop : 0, 0, -0.96 * t);
    },
  };
};

// ---------------- ro-ro cargo ship (~70 m hull, superstructure, open stern ramp) ----------------
const buildShip = (lampBulbs: THREE.Mesh[]) => {
  const ship = new THREE.Group();
  ship.position.set(...LOC.SHIP); // [-10, 0, -18]
  const b = new Batch();

  const lowerM = lam("shipLower", () => ({ map: rep(hullPlateHD("lower", "#9e4338", true), 8, 1) }));
  const upperM = lam("shipUpper", () => ({ map: rep(hullPlateHD("upper", "#364863", true), 8, 1.5) }));
  const deckM = lam("shipDeck", () => ({ color: "#6a7574" }));
  const whiteM = lam("shipWhite", () => ({ color: "#edeae2" }));
  const trimM = lam("shipTrim", () => ({ color: "#454c5c" }));
  const winM = lam("shipWin", () => ({ map: glowWinTex() }));
  const orangeM = lam("shipLifeboat", () => ({ color: "#df6034" }));
  const funnelM = lam("shipFunnel", () => ({ color: "#c24436" }));
  const rampM = lam("shipRamp", () => ({ color: "#58606e" }));
  const hazM = lam("shipRampHaz", () => ({ map: rep(hazardHD("ramp", "#e0a02c", "#3b404c"), 4, 1) }));

  // Smooth lofted hull stations: [x, halfWidth] from bow (-36) to stern (+36) -> 72 m total
  const stations: [number, number][] = [
    [-36, 0.25], [-33, 2.5], [-28, 5.2], [-21, 7.2], [-12, 7.8], [10, 7.8], [24, 7.7], [32, 7.4], [36, 7.0],
  ];
  const buildHullBand = (y0: number, y1: number, mat: THREE.Material, insetTop = 0) => {
    for (let i = 0; i < stations.length - 1; i++) {
      const [x0, w0] = stations[i], [x1, w1] = stations[i + 1];
      const t0 = Math.max(0.2, w0 - insetTop), t1 = Math.max(0.2, w1 - insetTop);
      // Port (-z) and Starboard (+z) shell plates
      b.add(quad(V(x0, y0, w0), V(x1, y0, w1), V(x1, y1, t1), V(x0, y1, t0), (x1 - x0) / 8, (y1 - y0) / 4), mat);
      b.add(quad(V(x1, y0, -w1), V(x0, y0, -w0), V(x0, y1, -t0), V(x1, y1, -t1), (x1 - x0) / 8, (y1 - y0) / 4), mat);
    }
    // Stern transom
    const [xs, ws] = stations[stations.length - 1], ts = ws - insetTop;
    b.add(quad(V(xs, y0, ws), V(xs, y0, -ws), V(xs, y1, -ts), V(xs, y1, ts), (ws * 2) / 8, (y1 - y0) / 4), mat);
  };
  buildHullBand(-0.6, 2.2, lowerM, 0.2);
  buildHullBand(2.2, 7.6, upperM, 0);

  // Weather deck + white boot stripe + bulwark rail
  for (let i = 0; i < stations.length - 1; i++) {
    const [x0, w0] = stations[i], [x1, w1] = stations[i + 1];
    b.add(quad(V(x0, 7.6, w0), V(x1, 7.6, w1), V(x1, 7.6, -w1), V(x0, 7.6, -w0)), deckM);
    b.add(quad(V(x0, 2.1, w0 + 0.04), V(x1, 2.1, w1 + 0.04), V(x1, 2.35, w1 + 0.04), V(x0, 2.35, w0 + 0.04)), whiteM);
    b.add(quad(V(x1, 2.1, -w1 - 0.04), V(x0, 2.1, -w0 - 0.04), V(x0, 2.35, -w0 - 0.04), V(x1, 2.35, -w1 - 0.04)), whiteM);
    b.add(beamGeo(V(x0, 8.2, w0 - 0.1), V(x1, 8.2, w1 - 0.1), 0.14), whiteM);
    b.add(beamGeo(V(x0, 8.2, -w0 + 0.1), V(x1, 8.2, -w1 + 0.1), 0.14), whiteM);
  }
  // Bulbous bow nose + anchor pocket
  const bowBulb = new THREE.SphereGeometry(1.4, 14, 10);
  bowBulb.scale(2.2, 1.0, 0.85);
  b.add(bowBulb, lowerM, M4(-34.6, 0.6, 0));
  b.add(new THREE.CylinderGeometry(0.35, 0.35, 0.5, 10).rotateX(Math.PI / 2), trimM, M4(-30.5, 5.2, 5.5));

  // Aft superstructure block (x_local = 10..31, y = 7.6..15.6)
  b.add(boxGeo(V(10, 7.6, -6.4), V(31, 10.6, 6.4), 4, true), whiteM);
  b.add(boxGeo(V(13, 10.6, -5.8), V(29, 13.4, 5.8), 4, true), whiteM);
  b.add(boxGeo(V(14.5, 13.4, -7.9), V(20.5, 15.6, 7.9), 4, true), whiteM); // bridge + wings (closed underside)
  b.add(boxGeo(V(14.3, 15.6, -8.1), V(20.7, 16.0, 8.1), 4, true), trimM);
  // Superstructure window bands (glow at night)
  b.add(quad(V(14.48, 14.0, 7.92), V(14.48, 14.0, -7.92), V(14.48, 15.1, -7.92), V(14.48, 15.1, 7.92), 4, 1), winM);
  b.add(quad(V(15.0, 14.0, 7.92), V(20.0, 14.0, 7.92), V(20.0, 15.1, 7.92), V(15.0, 15.1, 7.92), 2, 1), winM);
  b.add(quad(V(13.5, 11.4, 5.82), V(28.5, 11.4, 5.82), V(28.5, 12.6, 5.82), V(13.5, 12.6, 5.82), 5, 1), winM);
  b.add(quad(V(10.5, 8.4, 6.42), V(30.5, 8.4, 6.42), V(30.5, 9.6, 6.42), V(10.5, 9.6, 6.42), 6, 1), winM);

  // Funnel + radar mast + lifeboat + deck vents
  b.add(new THREE.CylinderGeometry(1.5, 1.9, 4.4, 14).scale(1.3, 1, 0.85), funnelM, M4(24.5, 15.6, 0));
  b.add(new THREE.CylinderGeometry(1.52, 1.52, 1.0, 14).scale(1.3, 1, 0.85), trimM, M4(24.5, 17.8, 0));
  b.add(new THREE.CylinderGeometry(0.14, 0.28, 6.2, 8), trimM, M4(17.5, 19.1, 0));
  b.add(boxGeo(V(17.3, 20.6, -2.4), V(17.7, 20.8, 2.4)), trimM);
  const boat = new THREE.CapsuleGeometry(0.85, 2.8, 6, 12);
  boat.rotateZ(Math.PI / 2);
  b.add(boat, orangeM, M4(23.5, 11.3, 6.3));

  // Starboard stern quarter garage portal & open stern ramp landing at LOC.RAMP ([8, 2.0, -5] -> local [18, 2.0, 13])
  b.add(boxGeo(V(15.3, 3.8, 7.6), V(15.9, 7.5, 8.2)), trimM);
  b.add(boxGeo(V(20.1, 3.8, 7.6), V(20.7, 7.5, 8.2)), trimM);
  b.add(boxGeo(V(15.3, 7.2, 7.6), V(20.7, 7.7, 8.3)), hazM);
  b.add(boxGeo(V(15.8, 3.9, 5.2), V(20.2, 7.2, 7.6)), trimM); // dark cargo garage bay backdrop
  // Sloping steel stern ramp from (18, 4.0, 7.5) down to (18, 2.02, 13.2) -> passes through LOC.RAMP (z_local = 13)
  const rampLen = Math.hypot(5.8, 2.0), rampSlope = Math.atan2(2.0, 5.8);
  const rampM4 = new THREE.Matrix4().compose(
    V(18, 3.01, 10.35),
    new THREE.Quaternion().setFromAxisAngle(V(1, 0, 0), rampSlope),
    V(1, 1, 1),
  );
  b.add(boxGeo(V(-2.3, -0.18, -rampLen / 2), V(2.3, 0.0, rampLen / 2), 2), rampM, rampM4);
  for (const sx of [-2.35, 2.35]) {
    b.add(boxGeo(V(sx - 0.14, 0.0, -rampLen / 2), V(sx + 0.14, 0.36, rampLen / 2), 2), hazM, rampM4);
    b.add(beamGeo(V(18 + sx, 7.1, 8.0), V(18 + sx, 2.5, 12.3), 0.07), trimM); // ramp suspension stays
  }
  for (let i = 0; i < 8; i++) {
    const u = (i + 0.5) / 8 - 0.5;
    b.add(boxGeo(V(-2.1, -0.01, u * rampLen - 0.04), V(2.1, 0.04, u * rampLen + 0.04)), trimM, rampM4);
  }

  // Mooring lines from ship bow/stern to quay bollards (quay edge z_local = +12, bollards at z_local = +12.8)
  const ropeM = lam("mooringRope", () => ({ color: "#c2b08a" }));
  for (const [sx, sy, sz, bx, bz] of [
    [-26, 6.8, 6.2, -32, 12.8], [-22, 6.8, 6.8, -18, 12.8], [26, 6.8, 7.6, 32, 12.8], [32, 6.8, 7.2, 46, 12.8],
  ] as const) {
    b.add(beamGeo(V(sx, sy, sz), V(bx, DOCK_Y + 0.35, bz), 0.065), ropeM);
  }

  b.build(ship);

  // Garage portal interior work light bulb
  const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.18, 8, 6), new THREE.MeshBasicMaterial({ color: "#fff2cc" }));
  bulb.name = "portLampBulb";
  bulb.position.set(18, 6.9, 7.4);
  ship.add(bulb);
  lampBulbs.push(bulb);

  return ship;
};

// ---------------- port props (cranes, containers, lamp posts, shed, booth, barrier, desk, pile) ----------------
const addCrane = (b: Batch, x: number, z: number, ry: number) => {
  const redM = lam("craneRed", () => ({ color: "#cf5638" }));
  const steelM = lam("craneSteel", () => ({ color: "#4e647d" }));
  const darkM = lam("craneDark", () => ({ color: "#3d4452" }));
  const cabWinM = lam("craneWin", () => ({ map: glowWinTex() }));
  const M = M4(x, DOCK_Y, z, ry);

  // Portal gantry legs
  for (const lx of [-2.4, 2.4]) for (const lz of [-2.2, 2.2]) {
    b.add(beamGeo(V(lx, 0, lz), V(lx * 0.65, 8.2, lz * 0.65), 0.42), redM, M);
    b.add(boxGeo(V(lx - 0.35, 0, lz - 0.45), V(lx + 0.35, 0.55, lz + 0.45)), darkM, M);
  }
  b.add(boxGeo(V(-2.0, 7.8, -1.9), V(2.0, 8.7, 1.9)), steelM, M); // gantry deck
  b.add(boxGeo(V(-1.7, 8.7, -2.6), V(1.7, 11.4, 2.0)), redM, M); // machinery house
  b.add(boxGeo(V(-0.9, 9.0, -3.5), V(0.9, 10.6, -2.5)), steelM, M); // counterweight
  // Operator cab
  b.add(boxGeo(V(1.5, 9.2, 0.8), V(2.7, 11.2, 2.4)), redM, M);
  b.add(quad(V(1.6, 9.6, 2.42), V(2.6, 9.6, 2.42), V(2.6, 10.9, 2.42), V(1.6, 10.9, 2.42)), cabWinM, M);
  // Boom + jib cables + hanging hook
  b.add(beamGeo(V(0, 11.2, 0.5), V(0, 24.5, 14.5), 0.55), redM, M);
  b.add(beamGeo(V(0, 11.4, -1.2), V(0, 15.2, -0.5), 0.45), steelM, M); // A-frame mast
  b.add(beamGeo(V(0, 15.2, -0.5), V(0, 24.5, 14.5), 0.08), darkM, M);
  b.add(beamGeo(V(0, 24.5, 14.5), V(0, 15.0, 14.5), 0.07), darkM, M);
  b.add(boxGeo(V(-0.6, 14.5, 13.8), V(0.6, 15.1, 15.2)), steelM, M);
};

const addContainer = (b: Batch, x: number, y: number, z: number, ry: number, len: number, key: string, col: string) => {
  const mat = lam("cont_" + key, () => ({ map: rep(corrugatedHD(key, col), len / 3, 1) }));
  const frameM = lam("contFrame_" + key, () => ({ color: col }));
  const M = M4(x, y, z, ry);
  const hl = len / 2, hw = 1.22, h = 2.59;
  b.add(boxGeo(V(-hw, 0.05, -hl), V(hw, h - 0.05, hl), 2.6, true), mat, M);
  for (const sx of [-hw, hw]) for (const sz of [-hl, hl]) {
    b.add(boxGeo(V(sx - 0.07, 0, sz - 0.07), V(sx + 0.07, h, sz + 0.07)), frameM, M);
  }
};

const addLampPost = (b: Batch, bulbs: THREE.Mesh[], root: THREE.Group, x: number, z: number, ry: number, doubleArm = false) => {
  const poleM = lam("lampPole", () => ({ color: "#7c8594" }));
  const hoodM = lam("lampHood", () => ({ color: "#434a58" }));
  const M = M4(x, DOCK_Y, z, ry);
  b.add(new THREE.CylinderGeometry(0.08, 0.14, 8.2, 10).translate(0, 4.1, 0), poleM, M);
  b.add(new THREE.CylinderGeometry(0.22, 0.25, 0.55, 10).translate(0, 0.275, 0), hoodM, M);
  const dirs = doubleArm ? [-1, 1] : [1];
  for (const d of dirs) {
    b.add(beamGeo(V(0, 8.0, 0), V(0, 8.5, d * 1.45), 0.09), poleM, M);
    b.add(boxGeo(V(-0.22, 8.42, d * 1.35 - 0.35), V(0.22, 8.62, d * 1.35 + 0.35)), hoodM, M);
    const bulb = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.08, 0.52), new THREE.MeshBasicMaterial({ color: "#f6f0d8" }));
    bulb.name = "portLampBulb";
    const wp = V(0, 8.40, d * 1.35).applyMatrix4(M);
    bulb.position.copy(wp);
    bulb.rotation.y = ry;
    root.add(bulb);
    bulbs.push(bulb);
  }
};

const buildShed = (b: Batch, bulbs: THREE.Mesh[], root: THREE.Group) => {
  // Open-sided processing shed at LOC.BAY = [34, DOCK_Y, 8]:
  // x: 27..41 (14 m), z: 2.5..13.5 (11 m); open on -x entrance & -z camera side so HERO_VAN at [32,2,8] is unobstructed
  const [cx, y0, cz] = LOC.BAY;
  const steelM = lam("shedSteel", () => ({ color: "#49596e" }));
  const roofM = lam("shedRoof", () => ({ map: rep(corrugatedHD("shedRoof", "#667488"), 4, 2), side: THREE.DoubleSide }));
  const wallM = lam("shedWall", () => ({ map: rep(corrugatedHD("shedWall", "#8a95a6"), 4, 1.2) }));
  const yellowM = lam("shedYellow", () => ({ color: "#dfa32e" }));
  const redM = lam("toolRed", () => ({ color: "#c94638" }));
  const panelBlankM = lam("shedPanelBlank", () => ({ color: "#e0e5ec" })); // own key: "vanPanel" here hid the van panel texture
  const floorM = lam("bayPad", () => ({ map: rep(concreteHD("bayConcrete"), 3.5, 2.8) }));

  // Bay pad + hazard entrance stripes
  b.add(boxGeo(V(cx - 7.3, y0 - 0.02, cz - 5.8), V(cx + 7.3, y0 + 0.015, cz + 5.8), 4), floorM);
  b.add(quad(V(cx - 7.3, y0 + 0.018, cz + 5.3), V(cx + 7.3, y0 + 0.018, cz + 5.3), V(cx + 7.3, y0 + 0.018, cz - 5.3), V(cx - 7.3, y0 + 0.018, cz - 5.3)), floorM);
  for (const bz of [cz - 5.5, cz + 5.5]) b.add(boxGeo(V(cx - 7.3, y0 + 0.016, bz - 0.14), V(cx + 7.3, y0 + 0.022, bz + 0.14)), yellowM);

  const eaveY = y0 + 4.5, ridgeY = y0 + 5.85;
  // Steel columns: ONLY corners on -z side (x=27,41), plus center column on +z back side
  for (const [px, pz] of [
    [cx - 6.8, cz - 5.3], [cx + 6.8, cz - 5.3],
    [cx - 6.8, cz + 5.3], [cx, cz + 5.3], [cx + 6.8, cz + 5.3],
  ] as const) {
    b.add(boxGeo(V(px - 0.15, y0, pz - 0.15), V(px + 0.15, eaveY, pz + 0.15)), steelM);
    b.add(boxGeo(V(px - 0.24, y0, pz - 0.24), V(px + 0.24, y0 + 0.28, pz + 0.24)), yellowM);
  }
  // Eave girders + pitched trusses at x = cx-6.8, cx, cx+6.8
  b.add(boxGeo(V(cx - 7.0, eaveY - 0.34, cz - 5.42), V(cx + 7.0, eaveY, cz - 5.18)), steelM);
  b.add(boxGeo(V(cx - 7.0, eaveY - 0.34, cz + 5.18), V(cx + 7.0, eaveY, cz + 5.42)), steelM);
  for (const tx of [cx - 6.8, cx, cx + 6.8]) {
    b.add(beamGeo(V(tx, eaveY - 0.1, cz - 5.3), V(tx, eaveY - 0.1, cz + 5.3), 0.18), steelM);
    b.add(beamGeo(V(tx, eaveY, cz - 5.5), V(tx, ridgeY, cz), 0.18), steelM);
    b.add(beamGeo(V(tx, eaveY, cz + 5.5), V(tx, ridgeY, cz), 0.18), steelM);
    b.add(beamGeo(V(tx, eaveY - 0.1, cz), V(tx, ridgeY, cz), 0.14), steelM);
    for (const s of [-1, 1]) b.add(beamGeo(V(tx, eaveY - 0.1, cz + s * 2.65), V(tx, (eaveY + ridgeY) / 2, cz + s * 2.65), 0.12), steelM);
  }
  // Corrugated pitched roof
  const rSlope = Math.hypot(5.8, 1.35);
  b.add(quad(V(cx - 7.4, eaveY - 0.04, cz - 5.8), V(cx + 7.4, eaveY - 0.04, cz - 5.8), V(cx + 7.4, ridgeY + 0.06, cz), V(cx - 7.4, ridgeY + 0.06, cz), 4, rSlope / 4), roofM);
  b.add(quad(V(cx + 7.4, eaveY - 0.04, cz + 5.8), V(cx - 7.4, eaveY - 0.04, cz + 5.8), V(cx - 7.4, ridgeY + 0.06, cz), V(cx + 7.4, ridgeY + 0.06, cz), 4, rSlope / 4), roofM);
  // Back (+z) & East (+x) corrugated upper cladding (keeps -x and -z wide open for cameras)
  b.add(boxGeo(V(cx - 6.9, y0 + 1.4, cz + 5.25), V(cx + 6.9, eaveY - 0.2, cz + 5.40), 3), wallM);
  b.add(boxGeo(V(cx + 6.75, y0 + 1.4, cz - 5.3), V(cx + 6.92, eaveY - 0.2, cz + 5.3), 3), wallM);

  // Back-wall processing props: tool chest, stack of metal window-blank panels on rack, safety bollards at -x entrance
  b.add(boxGeo(V(cx + 2.0, y0, cz + 3.8), V(cx + 3.4, y0 + 1.05, cz + 4.55)), redM); // tool chest
  b.add(boxGeo(V(cx + 4.0, y0, cz + 3.6), V(cx + 5.2, y0 + 0.15, cz + 4.6)), steelM); // panel rack base
  for (let i = 0; i < 6; i++) {
    b.add(boxGeo(V(cx + 4.1 + i * 0.16, y0 + 0.15, cz + 3.7), V(cx + 4.18 + i * 0.16, y0 + 0.85, cz + 4.5)), panelBlankM);
  }
  for (const bz of [cz - 4.7, cz + 4.7]) {
    b.add(new THREE.CylinderGeometry(0.11, 0.11, 1.05, 10), yellowM, M4(cx - 7.2, y0 + 0.525, bz));
  }
  // Suspended high-bay work lights
  for (const lx of [cx - 3.6, cx, cx + 3.6]) {
    b.add(beamGeo(V(lx, eaveY + 0.3, cz), V(lx, eaveY - 0.35, cz), 0.05), steelM);
    b.add(new THREE.ConeGeometry(0.32, 0.24, 12, 1, true), steelM, M4(lx, eaveY - 0.42, cz));
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.14, 8, 6), new THREE.MeshBasicMaterial({ color: "#fff2cf" }));
    bulb.name = "portLampBulb";
    bulb.position.set(lx, eaveY - 0.50, cz);
    root.add(bulb);
    bulbs.push(bulb);
  }
};

// ---------------- seat pile: 40 benches settled into a heap inside the layout envelope ----------------
// Envelope (layout.ts): every seat inside PILE_R of LOC.PILE; the crown seat (index 39) sits upright over LOC.PILE facing
// the camera side (-z) with its cushion top exactly at PILE_TOP_Y (the beat-14 chicken stands on it). Seats are dropped one
// by one onto a height field (settled, not floating); the reveal order of setCount = the drop order, so the heap grows bottom-up.
type SeatPose = { pos: THREE.Vector3; quat: THREE.Quaternion };
const PILE_TOP = PILE_TOP_Y - DOCK_Y;
const yawQ = (a: number) => new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), a);
/** crown seat: upright, facing -z, cushion centre right over LOC.PILE at PILE_TOP_Y */
const PILE_CROWN: SeatPose = { pos: V(0, PILE_TOP - SEAT_TOP, 0.025), quat: yawQ(Math.PI) };
/** beat-6 hero seat: upright, facing the camera (-z), front-right of the heap with a clear view of its backrest */
export const PILE_HERO_SEAT = { index: 3, x: 0.42, z: -1.0 };
const PALLETS: [number, number, number, number][] = [[-1.6, -0.1, -0.75, 0.75], [0.1, 1.6, -0.75, 0.75]];
const PALLET_H = 0.12;

export const pileLayout = (seed = 40) => {
  const C = 0.08, O = 2.0, N = Math.round((2 * O) / C);
  const H = new Float32Array(N * N);
  const cell = (x: number, z: number) => {
    const i = Math.floor((x + O) / C), k = Math.floor((z + O) / C);
    return i < 0 || k < 0 || i >= N || k >= N ? -1 : i * N + k;
  };
  for (let i = 0; i < N; i++) for (let k = 0; k < N; k++) {
    const x = -O + (i + 0.5) * C, z = -O + (k + 0.5) * C;
    if (PALLETS.some(([x0, x1, z0, z1]) => x >= x0 && x <= x1 && z >= z0 && z <= z1)) H[i * N + k] = PALLET_H;
  }
  const crownLegY = PILE_CROWN.pos.y;
  const limit = (x: number, z: number, cap: number) => {
    const r = Math.hypot(x, z);
    if (r > PILE_R - 0.02) return -1;
    if (Math.abs(x) < 0.74 && z > -0.30 && z < 0.36) return crownLegY + 0.02;      // under the crown seat
    if (z > -0.20 && z < 0.75 && Math.abs(x) < 0.8) return crownLegY + 0.25;       // behind/around the crown, stays below its backrest
    if (x > PILE_HERO_SEAT.x - 0.8 && x < PILE_HERO_SEAT.x + 0.8 && z < PILE_HERO_SEAT.z - 0.30) return -1; // hero seat's front kept clear
    return cap * (1.45 - 0.32 * Math.max(0, r - 0.8));
  };
  const pts = seatSamples();
  const r = rng(seed);
  const U = (a: number, b: number) => a + (b - a) * r();
  const rot = pts.map(() => V(0, 0, 0));
  const need = new Float32Array(pts.length);
  /** Settle one bench at (x, z) with rotation quat. It sits as high as it would rest cleanly on the heap, but never above
   *  the envelope: when the envelope caps it lower, it nests into the benches below (that overlap hides inside the heap;
   *  40 full-size benches cannot fill a 1.8 m x 1.6 m envelope without it). */
  const fit = (quat: THREE.Quaternion, x: number, z: number, cap: number | null) => {
    let sumY = 0, yClean = -Infinity, yMax = Infinity;
    for (let n = 0; n < pts.length; n++) {
      const q = rot[n].copy(pts[n]).applyQuaternion(quat);
      const c = cell(x + q.x, z + q.z);
      if (c < 0) return null;
      need[n] = H[c] - q.y;
      yClean = Math.max(yClean, need[n]);
      sumY += q.y;
      if (cap !== null) {
        const lim = limit(x + q.x, z + q.z, cap);
        if (lim < 0) return null;
        yMax = Math.min(yMax, lim - q.y);
      }
    }
    const y = Math.min(yClean - 0.02, yMax);
    let buried = 0;
    for (let n = 0; n < pts.length; n++) if (need[n] > y + 0.04) buried++;
    const low = new Map<number, number>();
    for (const q of rot) {
      const c = cell(x + q.x, z + q.z);
      low.set(c, Math.min(low.get(c) ?? Infinity, y + q.y));
    }
    let gap = 0;
    for (const [c, v] of low) gap += Math.max(0, v - H[c]);
    return { y, gap: gap / low.size, cy: y + sumY / pts.length, buried: buried / pts.length };
  };
  const drop = (pose: SeatPose) => {
    for (const p of pts) {
      const q = p.clone().applyQuaternion(pose.quat).add(pose.pos);
      const c = cell(q.x, q.z);
      if (c >= 0) H[c] = Math.max(H[c], q.y);
    }
  };
  const poses: SeatPose[] = [], nests: number[] = [];
  for (let i = 0; i < 39; i++) {
    if (i === PILE_HERO_SEAT.index) {
      const quat = yawQ(Math.PI + 0.06), { x, z } = PILE_HERO_SEAT;
      const f = fit(quat, x, z, null)!;
      const pose = { pos: V(x, f.y, z), quat };
      poses.push(pose); nests.push(1); drop(pose); continue;
    }
    let bur = 0;
    const tr = i < 15 ? 1.05 : i < 28 ? 0.7 : 0.3;
    let best: { pose: SeatPose; s: number } | null = null;
    const cap = 0.5 + 0.5 * Math.min(1, i / 30); // the envelope opens upward as the pile grows -> visible growth 0..40
    for (let t = 0; t < 240; t++) {
      const a = U(0, Math.PI * 2), rr = Math.max(0, tr + U(-0.3, 0.3));
      const x = Math.cos(a) * rr, z = Math.sin(a) * rr;
      const fam = r();
      const [rx, rz] =
        fam < 0.44 ? [U(-0.12, 0.12), U(-0.12, 0.12)]                         // upright
        : fam < 0.74 ? [-Math.PI / 2 + U(-0.3, 0.2), U(-0.15, 0.15)]          // on its back, cushion front up
        : fam < 0.92 ? [U(-0.95, -0.45), U(-0.15, 0.15)]                      // tipped back, leaning
        : [U(-0.2, 0.2), (r() < 0.5 ? -1 : 1) * U(1.2, 1.45)];               // on its side
      const yaw = r() < 0.7 ? Math.atan2(x, z) + U(-0.5, 0.5) : U(0, Math.PI * 2); // mostly fronts facing out
      const quat = yawQ(yaw).multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, 0, rz)));
      const f = fit(quat, x, z, cap);
      if (!f || f.buried > 0.75) continue;
      const s = f.cy + 1.4 * f.gap + 1.5 * f.buried + 0.5 * Math.abs(rr - tr) + U(0, 0.05);
      if (!best || s < best.s) { best = { pose: { pos: V(x, f.y, z), quat }, s }; bur = f.buried; }
    }
    if (best) nests.push(+bur.toFixed(2));
    if (!best) { const pose = { pos: V(0, -5, 0), quat: yawQ(0) }; poses.push(pose); nests.push(0); continue; }
    poses.push(best.pose); drop(best.pose);
  }
  // crown: report how well it is supported (legs rest on the heap within a few cm)
  const crownFit = fit(PILE_CROWN.quat, PILE_CROWN.pos.x, PILE_CROWN.pos.z, null)!;
  poses.push(PILE_CROWN);
  return { poses, nests, crownRestY: crownFit.y + 0.02, crownY: PILE_CROWN.pos.y, crownGap: crownFit.gap, heights: H, N, C, O };
};

const buildSeatPile = () => {
  const pileRoot = new THREE.Group();
  pileRoot.position.set(...LOC.PILE);
  const b = new Batch();
  const woodM = lam("palletWood", () => ({ map: deskWoodHD() }));
  const hazM = lam("pileMark", () => ({ color: "#dfb040" }));
  for (const [x0, x1, z0, z1] of PALLETS) b.add(boxGeo(V(x0, 0, z0), V(x1, PALLET_H, z1), 1.5), woodM);
  // painted yellow keep-out ring on the quay just outside the envelope (16 dashes)
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    b.add(boxGeo(V(-0.16, 0.004, -0.06), V(0.16, 0.012, 0.06)), hazM,
      new THREE.Matrix4().compose(V(Math.cos(a) * (PILE_R + 0.12), 0, Math.sin(a) * (PILE_R + 0.12)), yawQ(-a + Math.PI / 2), V(1, 1, 1)));
  }
  b.build(pileRoot);

  const seats = pileLayout().poses.map((p) => {
    const s = makeBenchSeat();
    s.position.copy(p.pos);
    s.quaternion.copy(p.quat);
    s.visible = false;
    pileRoot.add(s);
    return s;
  });
  return {
    root: pileRoot,
    setCount(n: number) {
      const c = Math.max(0, Math.min(seats.length, Math.round(n)));
      for (let i = 0; i < seats.length; i++) seats[i].visible = i < c;
    },
  };
};

const buildCustomsAndDesk = (b: Batch, bulbs: THREE.Mesh[], root: THREE.Group) => {
  // Customs gate at LOC.CUSTOMS = [62, DOCK_Y, 20]: booth at z=23.4, barrier spanning lane z=17.5..21.8, canopy over lane
  const [cx, y0, cz] = LOC.CUSTOMS;
  const boothM = lam("boothWall", () => ({ color: "#e5decb" }));
  const trimM = lam("boothTrim", () => ({ color: "#435874" }));
  const curbM = lam("boothCurb", () => ({ map: concreteHD("boothCurb") }));
  const winM = lam("boothWin", () => ({ map: glowWinTex() }));
  const hazM = lam("barrierArm", () => ({ map: rep(hazardHD("barrier", "#d84438", "#f0ede6"), 3, 1) }));
  const pedM = lam("barrierPed", () => ({ color: "#d8882c" }));
  const ironM = lam("customsIron", () => ({ color: "#3d4350" }));

  // Curb island & booth cabin at z = 23.4
  const bz = cz + 3.4;
  b.add(boxGeo(V(cx - 1.8, y0, bz - 1.3), V(cx + 1.8, y0 + 0.16, bz + 1.3), 2), curbM);
  b.add(boxGeo(V(cx - 1.4, y0 + 0.16, bz - 1.0), V(cx + 1.4, y0 + 1.15, bz + 1.0)), boothM); // lower booth
  b.add(boxGeo(V(cx - 1.4, y0 + 2.45, bz - 1.0), V(cx + 1.4, y0 + 2.75, bz + 1.0)), trimM); // booth fascia
  for (const sx of [-1.4, 1.4]) for (const sz of [-1.0, 1.0]) {
    b.add(boxGeo(V(cx + sx - 0.1, y0 + 1.15, bz + sz - 0.1), V(cx + sx + 0.1, y0 + 2.45, bz + sz + 0.1)), boothM);
  }
  b.add(boxGeo(V(cx - 1.28, y0 + 1.15, bz - 0.88), V(cx + 1.28, y0 + 2.45, bz + 0.88)), winM); // booth wraparound windows

  // Checkpoint canopy spanning lane (z = 16.5..24.7)
  b.add(boxGeo(V(cx - 2.4, y0 + 3.55, cz - 3.6), V(cx + 2.4, y0 + 4.05, cz + 4.7)), trimM);
  b.add(boxGeo(V(cx - 2.45, y0 + 3.9, cz - 3.65), V(cx + 2.45, y0 + 4.08, cz + 4.75)), boothM);
  for (const pz of [cz - 3.3, cz + 4.4]) {
    b.add(boxGeo(V(cx - 0.18, y0, pz - 0.18), V(cx + 0.18, y0 + 3.58, pz + 0.18)), trimM);
  }
  const cBulb = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.08, 0.35), new THREE.MeshBasicMaterial({ color: "#fff4d6" }));
  cBulb.name = "portLampBulb";
  cBulb.position.set(cx, y0 + 3.52, cz);
  root.add(cBulb);
  bulbs.push(cBulb);

  // Stop line on road before barrier
  b.add(boxGeo(V(cx - 1.6, y0 + 0.008, cz - 3.1), V(cx - 1.25, y0 + 0.015, cz + 1.8)), boothM);

  // Barrier arm handle ahead of canopy edge ([cx - 3.0, DOCK_Y, cz + 1.8]) so raised arm clears canopy roof
  const barrierRoot = new THREE.Group();
  barrierRoot.position.set(cx - 3.0, y0, cz + 1.8);
  const ped = new THREE.Mesh(boxGeo(V(-0.22, 0, -0.22), V(0.22, 1.05, 0.22)), pedM);
  const base = new THREE.Mesh(boxGeo(V(-0.28, 0, -0.28), V(0.28, 0.12, 0.28)), ironM);
  ped.castShadow = ped.receiveShadow = base.castShadow = base.receiveShadow = true;
  barrierRoot.add(ped, base);

  const pivot = new THREE.Group();
  pivot.position.set(0, 0.92, 0);
  const arm = new THREE.Mesh(boxGeo(V(-0.04, -0.06, -3.6), V(0.04, 0.06, 0.55), 1.2, true), hazM);
  const cw = new THREE.Mesh(boxGeo(V(-0.10, -0.11, 0.32), V(0.10, 0.11, 0.68)), ironM);
  arm.castShadow = arm.receiveShadow = cw.castShadow = cw.receiveShadow = true;
  pivot.add(arm, cw);
  barrierRoot.add(pivot);
  root.add(barrierRoot);

  // Port customs office building backdrop behind booth & desk (frames Beat 10-13 instead of empty horizon)
  const offWallM = lam("offWall", () => ({ color: "#dfd8c8" }));
  const offRoofM = lam("offRoof", () => ({ map: rep(corrugatedHD("offRoof", "#5c6c80"), 5, 2) }));
  b.add(boxGeo(V(cx - 2, y0, cz + 9.0), V(cx + 14, y0 + 4.4, cz + 15.0), 4), offWallM);
  b.add(boxGeo(V(cx - 2.3, y0 + 4.35, cz + 8.7), V(cx + 14.3, y0 + 4.75, cz + 15.3), 4, true), offRoofM);
  for (let wx = cx; wx <= cx + 11; wx += 3.6) {
    b.add(quad(V(wx, y0 + 1.4, cz + 8.98), V(wx + 2.2, y0 + 1.4, cz + 8.98), V(wx + 2.2, y0 + 3.0, cz + 8.98), V(wx, y0 + 3.0, cz + 8.98)), winM);
  }

  // Customs office desk at LOC.DESK = [66, DOCK_Y, 24]
  const [dx, dy, dz] = LOC.DESK;
  const woodM = lam("deskWood", () => ({ map: deskWoodHD() }));
  const deskMetalM = lam("deskMetal", () => ({ color: "#525f6e" }));
  const brassM = phong("deskBrass", () => ({ color: "#cfa54a", specular: "#ffe69e", shininess: 40 }));
  const shadeGreenM = lam("lampShadeGreen", () => ({ color: "#3d7a52" }));

  b.add(boxGeo(V(dx - 0.95, dy + 0.72, dz - 0.45), V(dx + 0.95, dy + 0.78, dz + 0.45), 1.8, true), woodM); // tabletop
  b.add(boxGeo(V(dx - 0.90, dy, dz - 0.40), V(dx - 0.46, dy + 0.72, dz + 0.40)), deskMetalM); // left drawer pedestal
  b.add(boxGeo(V(dx + 0.46, dy, dz - 0.40), V(dx + 0.90, dy + 0.72, dz + 0.40)), deskMetalM); // right drawer pedestal
  b.add(boxGeo(V(dx - 0.46, dy + 0.16, dz + 0.35), V(dx + 0.46, dy + 0.72, dz + 0.40)), deskMetalM); // modesty back panel
  for (const px of [dx - 0.68, dx + 0.68]) for (const py of [dy + 0.20, dy + 0.42, dy + 0.61]) {
    b.add(boxGeo(V(px - 0.10, py - 0.015, dz - 0.425), V(px + 0.10, py + 0.015, dz - 0.40)), brassM);
  }
  // Small banker's desk lamp on far right corner (center tabletop stays clean for Beat 12 ledger/cash)
  b.add(new THREE.CylinderGeometry(0.08, 0.10, 0.04, 12), brassM, M4(dx + 0.74, dy + 0.80, dz + 0.25));
  b.add(new THREE.CylinderGeometry(0.018, 0.018, 0.30, 8), brassM, M4(dx + 0.74, dy + 0.96, dz + 0.25));
  b.add(new THREE.CylinderGeometry(0.06, 0.09, 0.14, 10).rotateZ(Math.PI / 2), shadeGreenM, M4(dx + 0.70, dy + 1.12, dz + 0.25));
  const dBulb = new THREE.Mesh(new THREE.SphereGeometry(0.045, 8, 6), new THREE.MeshBasicMaterial({ color: "#fff2c2" }));
  dBulb.name = "portLampBulb";
  dBulb.position.set(dx + 0.70, dy + 1.07, dz + 0.25);
  root.add(dBulb);
  bulbs.push(dBulb);

  return {
    root: barrierRoot,
    setOpen(k: number) {
      pivot.rotation.x = clamp01(k) * 1.32;
    },
  };
};

// ---------------- main entry: buildPort(kit) ----------------
export const buildPort = (_kit: Kit): PortSet => {
  const root = new THREE.Group();
  const staticBatch = new Batch();
  const lampBulbs: THREE.Mesh[] = [];

  // 1. Concrete quay slab, asphalt yard/road, quay wall, fenders, painted markings, bollards
  const concreteM = lam("quayConcrete", () => ({ map: concreteHD() }));
  const asphaltM = lam("portAsphalt", () => ({ map: asphaltHD() }));
  const wallM = lam("quayWall", () => ({ map: concreteHD("quayWall") }));
  const copeM = lam("quayCope", () => ({ color: "#d6cfc2" }));
  const fenderM = lam("quayFender", () => ({ color: "#383d48" }));
  const lineWhiteM = lam("lineWhite", () => ({ color: "#eae8e0" }));
  const lineYellowM = lam("lineYellow", () => ({ color: "#e0af38" }));
  const bollardM = phong("bollard", () => ({ color: "#3d424f", specular: "#828a99", shininess: 35 }));

  // Waterfront concrete apron: x [-140..140], z [-6..10] at y = DOCK_Y
  staticBatch.add(quad(V(-140, DOCK_Y, 10), V(140, DOCK_Y, 10), V(140, DOCK_Y, -6), V(-140, DOCK_Y, -6), 70, 4), concreteM);
  // Asphalt yard & exit road: x [-140..140], z [10..95]
  staticBatch.add(quad(V(-140, DOCK_Y, 95), V(140, DOCK_Y, 95), V(140, DOCK_Y, 10), V(-140, DOCK_Y, 10), 46.6, 14.1), asphaltM);
  // Outer port apron extending to horizon so no void appears at wide/high angles
  staticBatch.add(quad(V(-600, DOCK_Y - 0.02, 600), V(600, DOCK_Y - 0.02, 600), V(600, DOCK_Y - 0.02, -6), V(-600, DOCK_Y - 0.02, -6), 200, 101), asphaltM);

  // Quay vertical wall at z = -6 (y = -1..DOCK_Y), concrete coping, rubber fenders & bollards
  staticBatch.add(quad(V(-600, -1, -6), V(600, -1, -6), V(600, DOCK_Y, -6), V(-600, DOCK_Y, -6), 300, 1), wallM);
  staticBatch.add(boxGeo(V(-240, DOCK_Y - 0.10, -6.05), V(240, DOCK_Y + 0.06, -5.65), 4), copeM);
  for (let x = -112; x <= 112; x += 7) {
    if (x >= 4 && x <= 12) continue; // clear for stern ramp at x=8
    staticBatch.add(boxGeo(V(x - 0.18, 0.2, -6.22), V(x + 0.18, DOCK_Y - 0.05, -6.02)), fenderM);
  }
  for (let x = -56; x <= 70; x += 14) {
    if (x >= 2 && x <= 14) continue;
    staticBatch.add(new THREE.CylinderGeometry(0.16, 0.21, 0.44, 12), bollardM, M4(x, DOCK_Y + 0.22, -5.25));
    staticBatch.add(new THREE.CylinderGeometry(0.24, 0.22, 0.12, 12), bollardM, M4(x, DOCK_Y + 0.48, -5.25));
  }

  // Painted quay yellow safety edge + road dashes + YARD parking grid lines
  staticBatch.add(boxGeo(V(-120, DOCK_Y + 0.005, -5.52), V(4.8, DOCK_Y + 0.012, -5.32)), lineYellowM);
  staticBatch.add(boxGeo(V(11.2, DOCK_Y + 0.005, -5.52), V(120, DOCK_Y + 0.012, -5.32)), lineYellowM);
  for (let x = -4; x <= 58; x += 4.5) {
    staticBatch.add(boxGeo(V(x, DOCK_Y + 0.005, 19.88), V(x + 2.2, DOCK_Y + 0.012, 20.12)), lineWhiteM);
  }
  // YARD grid markings (10 cols x 6 rows at 2.6 m x 6 m pitch around LOC.YARD = [-30, 2, 26])
  const [yx, yy, yz] = LOC.YARD;
  for (let row = 0; row <= 6; row++) {
    const gz = yz + (row - 3) * 6.0;
    staticBatch.add(boxGeo(V(yx - 13.2, yy + 0.005, gz - 0.06), V(yx + 13.2, yy + 0.012, gz + 0.06)), lineWhiteM);
  }
  for (let col = 0; col <= 10; col++) {
    const gx = yx + (col - 5) * 2.6;
    staticBatch.add(boxGeo(V(gx - 0.05, yy + 0.005, yz - 18.0), V(gx + 0.05, yy + 0.012, yz + 18.0)), lineWhiteM);
  }

  // 2. Harbour cranes & stacked shipping containers (background depth, clear of sightlines)
  addCrane(staticBatch, -58, -1.8, 0.25);
  addCrane(staticBatch, -88, -1.8, -0.15);
  addCrane(staticBatch, 52, -1.8, 0.1);

  const pal: [string, string][] = [
    ["red", "#b84d3a"], ["teal", "#387c84"], ["ochre", "#d49b3e"], ["blue", "#426296"], ["sage", "#4f7f58"],
  ];
  const stack = (x: number, z: number, ry: number, len: number, hCount: number, seed: number) => {
    for (let k = 0; k < hCount; k++) {
      const [key, col] = pal[(seed + k) % pal.length];
      addContainer(staticBatch, x, DOCK_Y + k * 2.59, z, ry, len, key, col);
    }
  };
  // West container stacks
  stack(-62, 16, 0, 12.2, 3, 0); stack(-65, 16, 0, 12.2, 2, 2);
  stack(-62, 31, 0, 12.2, 3, 3); stack(-65, 31, 0, 12.2, 3, 1);
  stack(-54, 38, Math.PI / 2, 12.2, 2, 4);
  // North/back container wall behind yard & bay (tightly stacked, no horizon slits)
  for (let i = 0; i < 7; i++) stack(-42 + i * 12.6, 51, Math.PI / 2, 12.2, 2 + (i % 2), i);
  for (let i = 0; i < 6; i++) stack(-36 + i * 12.6, 54, Math.PI / 2, 12.2, 3 - (i % 2), i + 2);
  // Mid-quay container stack behind pile/right of yard
  stack(16, 33, 0, 12.2, 2, 1); stack(19, 33, 0, 12.2, 3, 0);
  // East dock stacks beyond customs
  stack(78, 12, 0, 12.2, 3, 3); stack(81, 12, 0, 12.2, 2, 4);

  // 3. Port lamp posts (clear of RAMP and HERO_VAN sightlines)
  for (const lx of [-48, -24, 22, 46]) addLampPost(staticBatch, lampBulbs, root, lx, -4.7, Math.PI);
  for (const lx of [-48, -16, 16, 48, 72]) addLampPost(staticBatch, lampBulbs, root, lx, 31.5, 0, true);

  // 4. Processing shed (BAY), customs booth + barrier (CUSTOMS), desk (DESK)
  buildShed(staticBatch, lampBulbs, root);
  const barrier = buildCustomsAndDesk(staticBatch, lampBulbs, root);
  staticBatch.build(root);

  // 5. Ro-ro cargo ship + open stern ramp
  const ship = buildShip(lampBulbs);
  root.add(ship);

  // 6. Seat pile at LOC.PILE
  const pile = buildSeatPile();
  root.add(pile.root);

  // 7. Generic white cargo vans:
  //    [0] HERO_VAN in the BAY (facing +x into shed so +x sliding side door faces -z camera!)
  //    [1..3] ramp vans rolling off LOC.RAMP heading +z
  //    [4..63] YARD grid (10 cols x 6 rows at 2.6 m x 6 m pitch)
  const vans: VanHandle[] = [];
  const hero = makeVan();
  hero.root.position.set(...LOC.HERO_VAN);
  hero.root.rotation.y = Math.PI / 2;
  root.add(hero.root);
  vans.push(hero);

  for (let i = 1; i <= 3; i++) {
    const rv = makeVan();
    rv.root.position.set(LOC.RAMP[0], LOC.RAMP[1], LOC.RAMP[2] + (i - 1) * 5.2);
    rv.root.rotation.y = 0; // heading +z off the stern ramp
    root.add(rv.root);
    vans.push(rv);
  }

  for (let row = 0; row < 6; row++) {
    for (let col = 0; col < 10; col++) {
      const yv = makeVan();
      const vx = LOC.YARD[0] + (col - 4.5) * 2.6;
      const vz = LOC.YARD[2] + (row - 2.5) * 6.0;
      yv.root.position.set(vx, LOC.YARD[1], vz);
      yv.root.rotation.y = Math.PI; // parked nose-in toward -z quay
      yv.setPanels(1);
      yv.setRearSeat(false);
      yv.setBelts(false);
      root.add(yv.root);
      vans.push(yv);
    }
  }

  return { root, ship, vans, pile, barrier };
};
