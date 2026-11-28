// Harbour world for heist_001: sky, clouds, sun/moon, open sea water (y=0, z<-6), distant port skyline/hills,
// PortSet from buildPort(kit) driven by layout.ts state (heroVanAt, rampVanAt, pileCount, barrierAt), night sodium
// quay lamps + booth/shed accents, and character/fx cards from cast.ts. update(id, f, cam, scene) returns focus.
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { staticFile } from "remotion";
import { Kit, KIT_FILES, buildPort, kitClone } from "./build";
import { waterNear, waterFar, cloudHD } from "./paint";
import { LIGHTS, LOOK, LightPreset, LightKey } from "./lights";
import { TONE, CHAR, LFB, twoTone, untone } from "./shade";
import { NOINK } from "./ink";
import { Pool, Actor, Fx, stage } from "./cast";
import { DOCK_Y, LOC, NIGHT_AT, PortSet, SHOTS, ShotDef, V3, barrierAt, heroVanAt, inspectVanFrom, pileCount, rampVanAt } from "./layout";
import { camAt, FOREGROUND } from "./story";

const FPS = 30;
const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

// ---------------- assets ----------------
let kitP: Promise<Kit> | null = null;
export const loadKit = () => {
  if (!kitP) {
    const loader = new GLTFLoader();
    kitP = Promise.all(
      KIT_FILES.map((p) => {
        const stem = p.split("/").pop()!.replace(/\.glb$/i, "");
        return loader.loadAsync(staticFile(p)).then((g) => [p, stem, g.scene] as const).catch(() => [p, stem, null] as const);
      })
    ).then((list) => {
      const kit: Kit = {};
      for (const [p, stem, s] of list) if (s) { kit[stem] = s; if (p !== stem) kit[p] = s; }
      return kit;
    });
  }
  return kitP;
};

// ---------------- helpers ----------------
const ctexLocal = (w: number, h: number, draw: (g: CanvasRenderingContext2D) => void) => {
  const cv = document.createElement("canvas");
  cv.width = w; cv.height = h;
  draw(cv.getContext("2d")!);
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  t.needsUpdate = true;
  return t;
};
const discTex = () => ctexLocal(128, 128, (g) => {
  const gr = g.createRadialGradient(64, 64, 58, 64, 64, 64);
  gr.addColorStop(0, "rgba(255,255,255,1)"); gr.addColorStop(1, "rgba(255,255,255,0)");
  g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
});
const haloTex = () => ctexLocal(256, 256, (g) => {
  const im = g.createImageData(256, 256);
  for (let y = 0; y < 256; y++) for (let x = 0; x < 256; x++) {
    const u = Math.hypot(x - 127.5, y - 127.5) / 128;
    const a = (0.55 * Math.exp(-((u / 0.25) ** 2)) + 0.35 * Math.exp(-((u / 0.6) ** 2))) * (1 - Math.min(1, Math.max(0, (u - 0.8) / 0.2)));
    const i = (y * 256 + x) * 4;
    im.data[i] = im.data[i + 1] = im.data[i + 2] = 255;
    im.data[i + 3] = Math.round(255 * Math.min(1, a));
  }
  g.putImageData(im, 0, 0);
});

type Ray = { o: THREE.Vector3; d: THREE.Vector3; len: number; core: boolean };
/** Every camera sight-line across all 14 shots: centre, sides, top, bottom (world dressing avoids blocking them). */
const sightLines = (): Ray[] => {
  const out: Ray[] = [];
  for (const s of SHOTS) for (let f = s.a; f < s.b; f += 4) {
    const c = camAt(s.id, Math.max(0, f)), o = V(...c.pos), look = V(...c.look);
    const fw = look.clone().sub(o), len = fw.length();
    if (len < 1e-4) continue;
    fw.normalize();
    const rt = fw.clone().cross(V(0, 1, 0)).normalize(), up = rt.clone().cross(fw);
    const ty = Math.tan((c.fov * Math.PI) / 360), tx = ty * (9 / 16);
    for (const [sx, sy] of [[0, 0], [-0.55, 0], [0.55, 0], [0, 0.55], [0, -0.35]])
      out.push({ o, d: fw.clone().addScaledVector(rt, sx * tx).addScaledVector(up, sy * ty), len, core: sx === 0 && sy === 0 });
  }
  return out;
};
const boxBlocked = (rays: Ray[], x: number, y0: number, z: number, hx: number, y1: number, hz: number, coreOnly = false) =>
  rays.some(({ o, d, len, core }) => {
    if (coreOnly && !core) return false;
    let t0 = 0, t1 = len;
    for (const [oo, dd, a, b2] of [[o.x, d.x, x - hx, x + hx], [o.y, d.y, y0, y1], [o.z, d.z, z - hz, z + hz]]) {
      if (Math.abs(dd) < 1e-9) { if (oo < a || oo > b2) return false; continue; }
      const ta = (a - oo) / dd, tb = (b2 - oo) / dd;
      t0 = Math.max(t0, Math.min(ta, tb)); t1 = Math.min(t1, Math.max(ta, tb));
      if (t0 > t1) return false;
    }
    return t0 <= t1;
  });

/** per-shot sun overrides when a shot benefits from clearer side/front modelling (streams into open -x/-z bay in Beats 1,3,4) */
const SUN_SHOT: Record<number, { az?: number; el?: number }> = {
  1: { az: 125, el: 22 }, 2: { az: 65, el: 44 }, 3: { az: -140, el: 22 }, 4: { az: 125, el: 22 }, 5: { az: 80, el: 50 },
};

const seedRng = (seed: number) => {
  let s = (seed * 9301 + 49297) % 233280 || 1;
  return () => { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; };
};

export class World {
  root = new THREE.Group();
  private port: PortSet;
  private pool = new Pool();
  private actors: Actor[] = [];
  private fxs: Fx[] = [];
  private hemi: THREE.HemisphereLight; private sun: THREE.DirectionalLight; private fill: THREE.DirectionalLight;
  private sky: THREE.Mesh; private skyMat: THREE.ShaderMaterial;
  private fog = new THREE.Fog("#b8d0ec", 35, 340);
  private WU: Record<string, THREE.IUniform>;
  private sunDisc: THREE.Sprite; private sunHalo: THREE.Sprite;
  private sunCache = new Map<number, THREE.Vector3>();
  private cloudMaps: Record<LightKey, THREE.Texture[]>;
  private nightAccents = new THREE.Group();
  private skylineGroup = new THREE.Group();
  private flashbackGroup = new THREE.Group();
  private waterMesh: THREE.Mesh;
  private apron: THREE.Mesh;
  private portBulbs: { mat: THREE.MeshBasicMaterial; day: THREE.Color }[] = [];
  private fgs: { o: THREE.Object3D; a: number; b: number }[] = [];
  private clouds: THREE.Mesh[] = [];
  private frustum = new THREE.Frustum();
  private m4 = new THREE.Matrix4(); private v = new THREE.Vector3(); private sph = new THREE.Sphere();

  constructor(kit: Kit) {
    const R = this.root;
    // ---- sky + sun/moon + clouds ----
    this.skyMat = new THREE.ShaderMaterial({
      uniforms: { c0: { value: new THREE.Color() }, c1: { value: new THREE.Color() }, c2: { value: new THREE.Color() },
        c3: { value: new THREE.Color() }, c4: { value: new THREE.Color() }, e: { value: new THREE.Vector4() } },
      vertexShader: "varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
      fragmentShader: `uniform vec3 c0, c1, c2, c3, c4; uniform vec4 e; varying vec3 vP;
        void main(){ float el = asin(clamp(normalize(vP).y, -1.0, 1.0));
          vec3 c = mix(c0, c1, smoothstep(0.0, e.x, el));
          c = mix(c, c2, smoothstep(e.x, e.y, el));
          c = mix(c, c3, smoothstep(e.y, e.z, el));
          c = mix(c, c4, smoothstep(e.z, e.w, el));
          gl_FragColor = vec4(c, 1.0); }`,
      side: THREE.BackSide, depthWrite: false, fog: false,
    });
    this.sky = new THREE.Mesh(new THREE.SphereGeometry(1100, 48, 24), this.skyMat);
    this.sky.renderOrder = -1; this.sky.frustumCulled = false; this.sky.layers.set(NOINK);
    R.add(this.sky);

    this.sunDisc = new THREE.Sprite(new THREE.SpriteMaterial({ map: discTex(), color: new THREE.Color(6.0, 4.4, 2.4), fog: false, depthWrite: false }));
    this.sunHalo = new THREE.Sprite(new THREE.SpriteMaterial({ map: haloTex(), color: new THREE.Color(1, 1, 1), fog: false, depthWrite: false, depthTest: true,
      transparent: true, blending: THREE.AdditiveBlending }));
    this.sunDisc.renderOrder = -0.5; this.sunHalo.renderOrder = 5;
    for (const m of [this.sunDisc, this.sunHalo]) { m.frustumCulled = false; m.layers.set(NOINK); R.add(m); }

    this.hemi = new THREE.HemisphereLight("#dcecff", "#b49a78", 0.55);
    this.sun = new THREE.DirectionalLight("#fff3e0", 2.8);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(4096, 4096);
    this.fill = new THREE.DirectionalLight("#9fb8ff", 0.0);
    R.add(this.hemi, this.sun, this.sun.target, this.fill, this.fill.target);

    this.cloudMaps = {
      day: [0, 1, 2, 3].map((k) => cloudHD(k, LOOK.day.cloud)),
      golden: [0, 1, 2, 3].map((k) => cloudHD(k, LOOK.golden.cloud)),
      night: [0, 1, 2, 3].map((k) => cloudHD(k, LOOK.night.cloud)),
      flashback: [0, 1, 2, 3].map((k) => cloudHD(k, LOOK.flashback.cloud)),
    };
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * Math.PI * 2 + 0.3, d = 620 + (i % 3) * 60;
      const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({
        map: this.cloudMaps.day[i % 4], color: new THREE.Color(1.1, 1.1, 1.1), transparent: true, depthWrite: false, fog: false,
      }));
      const w = 140 + (i % 4) * 32;
      m.position.set(Math.cos(a) * d, 115 + (i % 4) * 36, Math.sin(a) * d);
      m.scale.set(w, w / 2, 1);
      m.layers.set(NOINK);
      this.clouds.push(m); R.add(m);
    }

    // ---- open sea / harbour water (y = 0, z < -6) + deep concrete apron skirt below quay ----
    const wNear = waterNear(), wFar = waterFar();
    for (const t of [wNear, wFar]) { t.colorSpace = THREE.NoColorSpace; t.anisotropy = 16; t.needsUpdate = true; }
    this.WU = {
      wNearC: { value: new THREE.Color() }, wMidC: { value: new THREE.Color() }, wFarC: { value: new THREE.Color() },
      wCrest: { value: new THREE.Color() }, wTrough: { value: new THREE.Color() }, wGlint: { value: new THREE.Color() },
      wShade: { value: new THREE.Vector3(0.5, 0.56, 0.72) }, wNearTex: { value: wNear }, wFarTex: { value: wFar }, wTime: { value: 0 },
    };
    const waterM = new THREE.MeshLambertMaterial({ color: 0xffffff });
    waterM.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, this.WU);
      sh.vertexShader = sh.vertexShader
        .replace("#include <common>", "#include <common>\nvarying vec3 vWP;")
        .replace("#include <project_vertex>", "#include <project_vertex>\nvWP = (modelMatrix * vec4(transformed, 1.0)).xyz;");
      sh.fragmentShader = sh.fragmentShader
        .replace("#include <common>", WATER_DECL)
        .replace("#include <map_fragment>", WATER_COL)
        .replace("#include <lights_fragment_begin>", "float sunVis = 1.0;\n" + LFB)
        .replace("#include <lights_fragment_end>", "#include <lights_fragment_end>\n  reflectedLight.directDiffuse = diffuseColor.rgb * mix(wShade, vec3(1.0), sunVis);\n  reflectedLight.indirectDiffuse = vec3(0.0);");
    };
    waterM.customProgramCacheKey = () => "harbourWater1";
    this.waterMesh = new THREE.Mesh(quadUp(-900, 900, -900, -6, 1, 1, 0), waterM);
    this.waterMesh.receiveShadow = true;
    this.waterMesh.layers.set(NOINK); // keep water surface free of edge-ink noise; ship/quay silhouette ink still outlines against water
    R.add(this.waterMesh);

    // Lower apron skirt beneath buildPort's quay slab (y = DOCK_Y - 0.08) so distant views never hit void
    const apronM = twoTone(new THREE.MeshLambertMaterial({ color: "#b6b1a6" }));
    this.apron = new THREE.Mesh(quadUp(-900, 900, -6, 900, 1, 1, DOCK_Y - 0.08), apronM);
    this.apron.receiveShadow = true;
    R.add(this.apron);

    // ---- PortSet (quay, ship, vans, seat pile, customs booth/desk/barrier) ----
    this.port = buildPort(kit);
    R.add(this.port.root);

    // ---- sight-line culling & distant harbour skyline / coastal hills / night accents / flashback stage ----
    const rays = sightLines();
    this.buildSkylineAndHills(R, rays);
    this.buildNightAccents(R, rays);
    this.buildFlashbackBackdrop(R);

    // ---- optional near foreground framing props from story.ts ----
    for (const fg of FOREGROUND) {
      const o = kitClone(kit, fg.kit, fg.s ?? 1);
      if (!o) continue;
      o.position.set(...fg.pos); o.rotation.y = fg.yaw ?? 0;
      o.visible = false;
      this.fgs.push({ o, a: fg.a, b: fg.b });
      R.add(o);
    }
  }

  private buildSkylineAndHills(R: THREE.Group, rays: Ray[]) {
    const r = seedRng(1964);
    const hillMat = twoTone(new THREE.MeshLambertMaterial({ color: "#6a846e" }));
    const farHillMat = twoTone(new THREE.MeshLambertMaterial({ color: "#798c84" }));
    const bldgMats = ["#8e99a8", "#a89d8e", "#768396", "#b87a6a", "#65798e"].map(
      (c) => twoTone(new THREE.MeshLambertMaterial({ color: c }))
    );
    const craneMat = twoTone(new THREE.MeshLambertMaterial({ color: "#c45a45" }));

    const skyGroup = this.skylineGroup;
    const nearFb = (x: number, z: number) => Math.hypot(x - LOC.FLASHBACK[0], z - LOC.FLASHBACK[2]) < 120;
    const addBox = (x: number, y0: number, z: number, w: number, h: number, d: number, m: THREE.Material) => {
      if (nearFb(x, z) || boxBlocked(rays, x, y0, z, w * 0.5, y0 + h, d * 0.5)) return;
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
      mesh.position.set(x, y0 + h * 0.5, z);
      mesh.castShadow = false; mesh.receiveShadow = true;
      skyGroup.add(mesh);
    };

    // Distant port skyline across the shipping channel (z ~ -210 .. -320)
    for (let x = -280; x <= 280; x += 26) {
      const z = -220 - r() * 70;
      const w = 14 + r() * 16, h = 10 + r() * 24, d = 14 + r() * 14;
      addBox(x + (r() - 0.5) * 8, 0, z, w, h, d, bldgMats[Math.floor(r() * bldgMats.length)]);
      if (r() < 0.35) {
        // distant gantry crane silhouette across the bay
        addBox(x, 0, z + 18, 2.5, 28 + r() * 10, 2.5, craneMat);
        addBox(x, 26, z + 18, 18, 2.2, 2.2, craneMat);
      }
    }
    // Coastal hills behind the bay (z ~ -360 .. -500)
    for (let i = 0; i < 16; i++) {
      const x = -420 + i * 56 + (r() - 0.5) * 20, z = -390 - r() * 90;
      const rad = 55 + r() * 50, h = 28 + r() * 34;
      if (boxBlocked(rays, x, 0, z, rad, h, rad)) continue;
      const hill = new THREE.Mesh(new THREE.ConeGeometry(rad, h, 7), i % 2 ? hillMat : farHillMat);
      hill.position.set(x, h * 0.45, z);
      hill.scale.set(1.5, 1, 0.8);
      skyGroup.add(hill);
    }

    // Landward industrial skyline & hills behind the yard / bay / customs (z ~ +140 .. +340)
    for (let x = -280; x <= 280; x += 24) {
      const z = 145 + r() * 95;
      const w = 14 + r() * 18, h = 10 + r() * 26, d = 14 + r() * 14;
      addBox(x + (r() - 0.5) * 10, DOCK_Y, z, w, h, d, bldgMats[Math.floor(r() * bldgMats.length)]);
    }
    for (let i = 0; i < 14; i++) {
      const x = -380 + i * 58 + (r() - 0.5) * 20, z = 300 + r() * 90;
      const rad = 50 + r() * 45, h = 24 + r() * 30;
      if (nearFb(x, z) || boxBlocked(rays, x, DOCK_Y, z, rad, DOCK_Y + h, rad)) continue;
      const hill = new THREE.Mesh(new THREE.ConeGeometry(rad, h, 7), i % 2 ? hillMat : farHillMat);
      hill.position.set(x, DOCK_Y + h * 0.45, z);
      hill.scale.set(1.4, 1, 0.8);
      skyGroup.add(hill);
    }
    R.add(skyGroup);
  }

  private buildFlashbackBackdrop(R: THREE.Group) {
    const [fx, fy, fz] = LOC.FLASHBACK;
    this.flashbackGroup.visible = false;
    const paperTex = ctexLocal(512, 512, (g) => {
      const r = seedRng(1964);
      const gr = g.createLinearGradient(0, 0, 0, 512);
      gr.addColorStop(0, "#d7be98"); gr.addColorStop(0.65, "#e2cba4"); gr.addColorStop(1, "#c7ab80");
      g.fillStyle = gr; g.fillRect(0, 0, 512, 512);
      for (let i = 0; i < 18; i++) {
        const x = r() * 512, y = r() * 512, rad = 45 + r() * 110;
        const rg = g.createRadialGradient(x, y, 0, x, y, rad);
        const warm = r() < 0.5 ? "168,132,88" : "248,236,210";
        rg.addColorStop(0, `rgba(${warm},0.08)`); rg.addColorStop(1, `rgba(${warm},0)`);
        g.fillStyle = rg; g.fillRect(x - rad, y - rad, rad * 2, rad * 2);
      }
    });
    const floorTex = ctexLocal(512, 512, (g) => {
      const r = seedRng(64);
      g.fillStyle = "#b7986c"; g.fillRect(0, 0, 512, 512);
      for (let i = 0; i < 16; i++) {
        const x = r() * 512, y = r() * 512, rad = 40 + r() * 100;
        const rg = g.createRadialGradient(x, y, 0, x, y, rad);
        rg.addColorStop(0, r() < 0.5 ? "rgba(120,90,56,0.10)" : "rgba(220,192,148,0.08)");
        rg.addColorStop(1, "rgba(0,0,0,0)");
        g.fillStyle = rg; g.fillRect(x - rad, y - rad, rad * 2, rad * 2);
      }
    });
    const wallM = twoTone(new THREE.MeshLambertMaterial({ map: paperTex }));
    const floorM = twoTone(new THREE.MeshLambertMaterial({ map: floorTex }));

    const floor = new THREE.Mesh(quadUp(fx - 70, fx + 70, fz - 70, fz + 70, 4, 4, fy + 0.01), floorM);
    floor.receiveShadow = true; floor.layers.set(NOINK);

    const wall = new THREE.Mesh(new THREE.PlaneGeometry(140, 54), wallM);
    wall.position.set(fx, fy + 25, fz + 10);
    wall.receiveShadow = true; wall.layers.set(NOINK);

    const leftWall = new THREE.Mesh(new THREE.PlaneGeometry(140, 54), wallM);
    leftWall.position.set(fx - 55, fy + 25, fz); leftWall.rotation.y = Math.PI / 2; leftWall.layers.set(NOINK);

    const rightWall = new THREE.Mesh(new THREE.PlaneGeometry(140, 54), wallM);
    rightWall.position.set(fx + 55, fy + 25, fz); rightWall.rotation.y = -Math.PI / 2; rightWall.layers.set(NOINK);

    this.flashbackGroup.add(floor, wall, leftWall, rightWall);
    R.add(this.flashbackGroup);
  }

  private buildNightAccents(R: THREE.Group, rays: Ray[]) {
    this.nightAccents.visible = false;
    const poleMat = twoTone(new THREE.MeshLambertMaterial({ color: "#283048" }));
    const poleG = new THREE.CylinderGeometry(0.11, 0.16, 6.8, 6);
    const armG = new THREE.BoxGeometry(1.4, 0.12, 0.14);
    const bulbG = new THREE.SphereGeometry(0.22, 10, 8);
    // Warm amber-sodium HDR bulb (> 1.0 triggers bloom) + soft amber halo
    const sodiumBulbM = new THREE.MeshBasicMaterial({ color: new THREE.Color(4.2, 2.5, 0.85), fog: true });
    const sodiumHaloM = new THREE.SpriteMaterial({
      map: haloTex(), color: new THREE.Color("#f29d4b"), transparent: true,
      blending: THREE.AdditiveBlending, depthWrite: false, depthTest: true, fog: true,
    });
    const winGlowM = new THREE.MeshBasicMaterial({ color: new THREE.Color(2.9, 1.85, 0.68), fog: true });

    const addSodiumLamp = (x: number, z: number, armDir = 1, h = 6.8) => {
      if (boxBlocked(rays, x, DOCK_Y, z, 0.5, DOCK_Y + h + 0.4, 0.5, true)) return;
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.10, 0.15, h, 6), poleMat);
      pole.position.set(x, DOCK_Y + h * 0.5, z);
      const arm = new THREE.Mesh(armG, poleMat);
      arm.position.set(x, DOCK_Y + h - 0.05, z + armDir * 0.6);
      arm.rotation.y = Math.PI / 2;
      const bx = x, by = DOCK_Y + h - 0.18, bz = z + armDir * 1.15;
      const bulb = new THREE.Mesh(bulbG, sodiumBulbM);
      bulb.position.set(bx, by, bz); bulb.layers.set(NOINK);
      const halo = new THREE.Sprite(sodiumHaloM);
      halo.position.set(bx, by, bz); halo.scale.setScalar(3.4); halo.renderOrder = 5; halo.layers.set(NOINK);
      this.nightAccents.add(pole, arm, bulb, halo);
    };

    // Quay apron sodium lamps along z = -4.6 and quay road lamps along yard/bay/customs
    for (let x = -72; x <= 84; x += 24) addSodiumLamp(x, -4.6, 1);
    for (const [x, z] of [[-42, 10], [-14, 10], [16, 10], [48, 10], [56, 26], [72, 26], [-10, 22]]) addSodiumLamp(x, z, -1);
    // Pile-area yard sodium lamp (framed beside the seat pile in Beats 9 & 14)
    addSodiumLamp(-6.8, 24.2, -1, 4.6);

    // Upgrade buildPort's own lamp bulbs with warm additive halos at night
    this.port.root.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh || m.name !== "portLampBulb") return;
      const mat = m.material as THREE.MeshBasicMaterial;
      this.portBulbs.push({ mat, day: mat.color.clone() });
      const wp = new THREE.Vector3();
      m.getWorldPosition(wp);
      const halo = new THREE.Sprite(sodiumHaloM);
      halo.position.copy(wp); halo.scale.setScalar(3.0); halo.renderOrder = 5; halo.layers.set(NOINK);
      this.nightAccents.add(halo);
    });

    // Warm lit distant yard-office window on the container wall behind LOC.PILE (visible in night shots 9/14)
    if (!boxBlocked(rays, -1.6, DOCK_Y + 3.2, 49.4, 1.2, DOCK_Y + 4.4, 0.4, true)) {
      const yWin = new THREE.Mesh(new THREE.PlaneGeometry(2.0, 0.95), winGlowM);
      yWin.position.set(-1.6, DOCK_Y + 3.8, 49.4); yWin.rotation.y = Math.PI; yWin.layers.set(NOINK);
      const yHalo = new THREE.Sprite(sodiumHaloM);
      yHalo.position.set(-1.6, DOCK_Y + 3.8, 49.3); yHalo.scale.setScalar(3.2); yHalo.renderOrder = 5; yHalo.layers.set(NOINK);
      this.nightAccents.add(yWin, yHalo);
    }

    // Warm lit shed bay work-lights (BAY) and customs booth/desk window/lamp glow (CUSTOMS, DESK)
    const bayBulb = new THREE.Mesh(new THREE.SphereGeometry(0.18, 8, 8), sodiumBulbM);
    bayBulb.position.set(LOC.BAY[0], DOCK_Y + 4.8, LOC.BAY[2]); bayBulb.layers.set(NOINK);
    const bayHalo = new THREE.Sprite(sodiumHaloM);
    bayHalo.position.copy(bayBulb.position); bayHalo.scale.setScalar(3.2); bayHalo.renderOrder = 5; bayHalo.layers.set(NOINK);
    this.nightAccents.add(bayBulb, bayHalo);

    // Lit booth window panes at CUSTOMS (slightly offset outside booth wall at [62, DOCK_Y, 20])
    if (!boxBlocked(rays, LOC.CUSTOMS[0], DOCK_Y + 1.2, LOC.CUSTOMS[2] - 1.6, 0.8, DOCK_Y + 2.4, 0.4, true)) {
      const win = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 0.9), winGlowM);
      win.position.set(LOC.CUSTOMS[0], DOCK_Y + 1.75, LOC.CUSTOMS[2] - 1.52);
      win.rotation.y = Math.PI; win.layers.set(NOINK);
      const boothHalo = new THREE.Sprite(sodiumHaloM);
      boothHalo.position.set(LOC.CUSTOMS[0], DOCK_Y + 1.75, LOC.CUSTOMS[2] - 1.56);
      boothHalo.scale.setScalar(2.4); boothHalo.renderOrder = 5; boothHalo.layers.set(NOINK);
      this.nightAccents.add(win, boothHalo);
    }

    // Warm banker's lamp glow over DESK ([66, DOCK_Y, 24])
    const deskBulb = new THREE.Mesh(new THREE.SphereGeometry(0.12, 8, 8), sodiumBulbM);
    deskBulb.position.set(LOC.DESK[0] + 0.55, DOCK_Y + 1.22, LOC.DESK[2] - 0.15); deskBulb.layers.set(NOINK);
    const deskHalo = new THREE.Sprite(sodiumHaloM);
    deskHalo.position.copy(deskBulb.position); deskHalo.scale.setScalar(1.8); deskHalo.renderOrder = 5; deskHalo.layers.set(NOINK);
    this.nightAccents.add(deskBulb, deskHalo);

    R.add(this.nightAccents);
  }

  /** camera-relative sun, frozen per shot: the shot's mean view direction turned by az toward screen right, lifted by el */
  private shotSun(id: number, s: ShotDef, light: LightKey, L: LightPreset) {
    let v = this.sunCache.get(id);
    if (v) return v;
    let fx = 0, fz = 0;
    for (let f = s.a; f < s.b; f += 3) {
      const c = camAt(id, f), x = c.look[0] - c.pos[0], z = c.look[2] - c.pos[2], n = Math.hypot(x, z) || 1;
      fx += x / n; fz += z / n;
    }
    const n = Math.hypot(fx, fz) || 1; fx /= n; fz /= n;
    const ss = s as ShotDef & { sunAz?: number; sunEl?: number };
    const over = light === "day" ? SUN_SHOT[id] : undefined;
    const az = THREE.MathUtils.degToRad(ss.sunAz ?? over?.az ?? L.az);
    const el = THREE.MathUtils.degToRad(ss.sunEl ?? over?.el ?? L.el);
    const hx = fx * Math.cos(az) - fz * Math.sin(az), hz = fz * Math.cos(az) + fx * Math.sin(az);
    v = new THREE.Vector3(hx * Math.cos(el), Math.sin(el), hz * Math.cos(el)).normalize();
    this.sunCache.set(id, v);
    return v;
  }

  private actor(i: number) { while (this.actors.length <= i) this.actors.push(new Actor(this.root)); return this.actors[i]; }
  private fx(i: number) { while (this.fxs.length <= i) this.fxs.push(new Fx(this.root)); return this.fxs[i]; }

  update(id: number, f: number, cam: THREE.PerspectiveCamera, scene: THREE.Scene) {
    const t = f / FPS, s = SHOTS[id - 1];
    // Night starts exactly at NIGHT_AT() (beat 9); beat 13 uses the 1964 flashback preset
    const rawLight = f < NIGHT_AT() && id === 9 ? "golden" : s.light;
    const light: LightKey = (rawLight as string) === "flashback" || id === 13 ? "flashback" : rawLight;
    const L = LIGHTS[light], K = LOOK[light];

    // ---- camera ----
    const c = camAt(id, f);
    cam.position.set(...c.pos); cam.up.set(0, 1, 0); cam.lookAt(...c.look); cam.rotateZ(c.roll);
    cam.fov = c.fov; cam.near = 0.2; cam.far = 1500; cam.updateProjectionMatrix(); cam.updateMatrixWorld();
    const focus = V(...c.look), dist = cam.position.distanceTo(focus);
    cam.layers.enable(NOINK);

    // ---- light rig: camera-relative sun frozen per shot, two-tone uniforms, shadow fit ----
    const sunDir = this.shotSun(id, s, light, L);
    this.hemi.color.set(L.sky); this.hemi.groundColor.set(L.ground); this.hemi.intensity = L.hemiI;
    this.sun.color.set(L.sunCol); this.sun.intensity = L.sunI;
    let Rr = THREE.MathUtils.clamp(dist * 1.15 + 10, 14, 95);
    if (light === "golden" || light === "night") Rr = Math.max(Rr, 32);
    this.sun.position.copy(focus).addScaledVector(sunDir, 220); this.sun.target.position.copy(focus);
    const sc = this.sun.shadow.camera;
    sc.left = -Rr; sc.right = Rr; sc.top = Rr; sc.bottom = -Rr; sc.near = 20; sc.far = 480; sc.updateProjectionMatrix();
    this.sun.shadow.bias = L.bias; this.sun.shadow.normalBias = L.normalBias * (Rr / 12);
    this.fill.intensity = 0;

    TONE.uLitCol.value.set(...L.lit); TONE.uShadeCol.value.set(...L.shade); TONE.uShadeLift.value.set(...L.lift);
    TONE.uLambert.value = L.lambert; TONE.uSideK.value = L.sideK; TONE.uTerm.value = L.term;
    TONE.uBounce.value.set(...K.bounce); TONE.uSat.value = K.sat;
    TONE.uWinGlow.value = light === "night" ? 1.0 : 0.0;
    CHAR.uCharTint.value.set(...L.charTint); CHAR.uCharShade.value = L.charShade; CHAR.uGrad.value = L.charGrad;
    CHAR.uBodyGrad.value = L.bodyGrad; CHAR.uSideTint.value.set(...L.sideTint);

    // ---- sky, fog, sun/moon disc + halo, clouds ----
    const su = this.skyMat.uniforms;
    K.sky.c.forEach((h, i) => untone(h, su["c" + i].value));
    const e = K.sky.e.map((deg) => THREE.MathUtils.degToRad(deg));
    su.e.value.set(e[1], e[2], e[3], e[4]);
    this.sky.position.copy(cam.position);
    untone(L.fog, this.fog.color); this.fog.near = L.fogNear; this.fog.far = L.fogFar;
    scene.fog = this.fog; scene.background = null;

    const isFb = light === "flashback";
    this.port.root.visible = !isFb;
    this.skylineGroup.visible = !isFb;
    this.waterMesh.visible = !isFb;
    this.apron.visible = !isFb;
    this.flashbackGroup.visible = isFb;

    this.nightAccents.visible = light === "night";
    for (const b of this.portBulbs) {
      if (light === "night") b.mat.color.setRGB(4.2, 2.5, 0.85);
      else b.mat.color.copy(b.day);
    }
    const showDisc = light === "golden" || light === "night";
    this.sunDisc.visible = this.sunHalo.visible = showDisc;
    if (showDisc) {
      this.sunDisc.position.copy(cam.position).addScaledVector(sunDir, 900);
      this.sunDisc.scale.setScalar(2 * 900 * Math.tan(THREE.MathUtils.degToRad(light === "night" ? 1.5 : 1.7)));
      const sc2 = (this.sunDisc.material as THREE.SpriteMaterial).color;
      if (light === "night") sc2.setRGB(4.0, 4.4, 5.6); else sc2.setRGB(6.0, 4.4, 2.4);
      this.sunHalo.position.copy(this.sunDisc.position);
      this.sunHalo.scale.setScalar(2 * 900 * Math.tan(THREE.MathUtils.degToRad(light === "night" ? 12 : 24)));
      (this.sunHalo.material as THREE.SpriteMaterial).color.set(L.sunDisc).multiplyScalar(light === "night" ? 0.72 : 1.3);
    }
    for (let i = 0; i < this.clouds.length; i++) {
      const m = this.clouds[i], mat = m.material as THREE.MeshBasicMaterial;
      m.visible = !isFb;
      m.lookAt(cam.position.x, m.position.y, cam.position.z);
      mat.map = this.cloudMaps[light][i % 4];
    }

    // ---- harbour water colours (on-screen targets, tone-map-inverted) ----
    const W = this.WU, wc = K.water;
    untone(wc.near, W.wNearC.value); untone(wc.mid, W.wMidC.value); untone(wc.far, W.wFarC.value);
    untone(wc.crest, W.wCrest.value); untone(wc.trough, W.wTrough.value); untone(wc.glint, W.wGlint.value);
    W.wShade.value.set(...wc.shade); W.wTime.value = t;

    // ---- foreground framing objects ----
    for (const g of this.fgs) g.o.visible = !isFb && f >= g.a && f < g.b && g.a < s.b && g.b > s.a;

    // ---- PortSet dynamic handles (layout.ts contract) ----
    const hv = heroVanAt(f), hero = this.port.vans[0];
    if (hero) {
      hero.setDoorOpen(hv.door);
      hero.setRearSeat(hv.seat);
      hero.setBelts(hv.belts);
      hero.setPanels(hv.panels);
    }
    const inspectAt = inspectVanFrom();
    for (let i = 1; i <= 3; i++) {
      const rv = this.port.vans[i];
      if (!rv) continue;
      if (i === 1 && f >= inspectAt) {
        rv.setRearSeat(true); rv.setBelts(true); rv.setPanels(0); rv.setDoorOpen(0);
        rv.root.position.set(...LOC.INSPECT_VAN);
        rv.root.rotation.set(0, Math.PI / 2, 0);
        continue;
      }
      const u = rampVanAt(i, f);
      rv.setRearSeat(true); rv.setBelts(true); rv.setPanels(0); rv.setDoorOpen(0);
      if (u <= 0.55) {
        const k = u / 0.55;
        rv.root.position.set(LOC.RAMP[0] + (i - 2) * 0.4, DOCK_Y + 1.8 * (1 - k), LOC.RAMP[2] - 11 * (1 - k));
        rv.root.rotation.set(0.16 * (1 - k * 0.3), 0, 0);
      } else {
        const k = (u - 0.55) / 0.45;
        const xOff = (i - 2) * 3.4 * k;
        rv.root.position.set(LOC.RAMP[0] + xOff, DOCK_Y, LOC.RAMP[2] + k * (10 + (3 - i) * 4.5));
        rv.root.rotation.set(0, Math.atan2(xOff, 10) * 0.35 * (1 - k), 0);
      }
    }
    this.port.pile.setCount(pileCount(f));
    this.port.barrier.setOpen(barrierAt(f));

    // ---- cast + fx ----
    const right = V(0, 0, 0).setFromMatrixColumn(cam.matrixWorld, 0);
    const st = stage(id, f, { pos: cam.position, right, sun: sunDir });

    this.frustum.setFromProjectionMatrix(this.m4.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse));
    const tint = light === "golden" ? "#ffcf9e" : light === "night" ? "#d6d4f7" : light === "flashback" ? "#f2dfc0" : "#ffffff";
    let ai = 0;
    const used: Actor[] = [];
    for (const p of st.places) {
      const sc2 = p.scale ?? 1;
      if (!this.frustum.intersectsSphere(this.sph.set(this.v.set(p.x, p.y + 1.1 * sc2, p.z), 3.5))) continue;
      const a = this.actor(ai++);
      const [w, h, k] = p.size ?? [300, 500, 0.5];
      a.r = this.pool.req(p.key, w, h, k, p.draw);
      a.mesh.visible = true;
      a.mesh.position.set(p.x, p.y, p.z);
      a.mesh.rotation.set(0, p.yaw ?? Math.atan2(cam.position.x - p.x, cam.position.z - p.z), p.roll ?? 0);
      a.mesh.scale.set(p.mirror ? -sc2 : sc2, sc2, sc2);
      if (a.mat.emissiveMap) a.mat.emissive.set(tint);
      a.mesh.castShadow = L.actorShadow;
      used.push(a);
    }
    for (let i = ai; i < this.actors.length; i++) this.actors[i].mesh.visible = false;

    let fi = 0;
    const fused: Fx[] = [];
    for (const p of st.fx) {
      if (!this.frustum.intersectsSphere(this.sph.set(this.v.set(p.x, p.y, p.z), Math.max(p.w, p.h)))) continue;
      const e2 = this.fx(fi++);
      e2.r = this.pool.req(p.key, p.cw, p.ch, 1, p.draw);
      e2.use(!!p.soft);
      e2.mesh.visible = true;
      e2.mesh.position.set(p.x, p.y, p.z);
      if (p.flat) e2.mesh.rotation.set(-Math.PI / 2, 0, p.rot ?? 0);
      else { e2.mesh.quaternion.copy(cam.quaternion); e2.mesh.rotateZ(p.rot ?? 0); }
      e2.mesh.scale.set(p.w, p.h, 1);
      fused.push(e2);
    }
    for (let i = fi; i < this.fxs.length; i++) this.fxs[i].mesh.visible = false;

    this.pool.flush();
    for (const a of used) a.bind();
    for (const e2 of fused) e2.bind();
    return focus;
  }
}

const WATER_DECL = `#include <common>
varying vec3 vWP;
uniform vec3 wNearC, wMidC, wFarC, wCrest, wTrough, wGlint, wShade;
uniform sampler2D wNearTex, wFarTex;
uniform float wTime;`;
const WATER_COL = `
  vec3 wV = vWP - cameraPosition;
  float wd = length(wV);
  float wDep = asin(clamp(-wV.y / wd, 0.0, 1.0));       // depression angle of the view ray
  float wf = 1.0 - smoothstep(0.0, 0.42, wDep);         // 1 at the horizon .. 0 at 24 deg down
  vec3 wc = mix(mix(wNearC, wMidC, smoothstep(0.0, 0.55, wf)), wFarC, smoothstep(0.55, 1.0, wf));
  vec2 wp = vWP.xz + vec2(0.28 * wTime, 0.08 * wTime);  // gentle harbour swell
  vec4 mk = mix(texture2D(wNearTex, wp / 8.0), texture2D(wFarTex, wp / 40.0 + 0.37), smoothstep(25.0, 90.0, wd));
  wc = mix(wc, wTrough, mk.g * 0.6);
  wc = mix(wc, wCrest, mk.r * 0.7);
  wc = mix(wc, wGlint, mk.b * (0.3 + 0.5 * wf));
  diffuseColor.rgb = wc;`;

/** horizontal quad facing up at height y covering x0..x1, z0..z1 (z0 < z1) */
function quadUp(x0: number, x1: number, z0: number, z1: number, u: number, v: number, y = 0) {
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute([x0, y, z1, x1, y, z1, x1, y, z0, x0, y, z1, x1, y, z0, x0, y, z0], 3));
  g.setAttribute("normal", new THREE.Float32BufferAttribute([0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0], 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute([0, 0, u, 0, u, v, 0, 0, u, v, 0, v], 2));
  return g;
}
