// Light presets per time of day for the heist_001 harbour. The sun is CAMERA-RELATIVE and frozen per shot (world.ts):
// az = degrees from the shot camera's forward axis (0 = sun straight ahead = backlight, +90 = screen right,
// 180 = behind camera), el = elevation. lit/shade/lift are LINEAR RGB multipliers for shade.ts (may exceed 1).
// Field names follow lighting.md 9.1 exactly (the CHAR and POST agents read them); values are tuned on renders.
type C3 = [number, number, number];
export type LightPreset = {
  az: number; el: number;
  lit: C3; shade: C3; lift: C3; lambert: number; sideK: number; term: number;      // world two-tone (shade.ts)
  charTint: C3; charShade: number; charGrad: number; bodyGrad: number; sideTint: C3; // character cards (cast.ts)
  blob: C3; actorShadow: boolean;                                                    // contact blobs / card shadows
  top: string; hor: string; skyCurve: C3; fog: string; fogNear: number; fogFar: number; sunDisc: string; // depth.md 6.5
  sunCol: string; sunI: number; sky: string; ground: string; hemiI: number;         // three lights (unpatched mats only)
  bias: number; normalBias: number;
};
export type LightKey = "day" | "golden" | "night" | "flashback";
export const LIGHTS: Record<LightKey, LightPreset> = {
  day: {
    az: 72, el: 48,
    lit: [1.54, 1.44, 1.28], shade: [0.42, 0.35, 0.44], lift: [0.068, 0.055, 0.095], lambert: 0.35, sideK: 0.84, term: 0.2,
    charTint: [1.0, 0.94, 0.92], charShade: 0.86, charGrad: 0.07, bodyGrad: 0.2, sideTint: [0.92, 0.90, 0.96],
    blob: [0.62, 0.58, 0.58], actorShadow: false,
    top: "#3e7fd2", hor: "#b8d0ec", skyCurve: [0.0, 0.5, 0.6], fog: "#b8d0ec", fogNear: 35, fogFar: 340, sunDisc: "#000000",
    sunCol: "#fff3e0", sunI: 2.8, sky: "#dcecff", ground: "#b49a78", hemiI: 0.55,
    bias: -0.00025, normalBias: 0.015,
  },
  golden: {
    az: 24, el: 11,
    lit: [1.66, 0.94, 0.46], shade: [0.34, 0.25, 0.46], lift: [0.075, 0.052, 0.125], lambert: 0.35, sideK: 0.85, term: 0.09,
    charTint: [1.0, 0.82, 0.62], charShade: 0.88, charGrad: 0.1, bodyGrad: 0.25, sideTint: [0.88, 0.80, 0.96],
    blob: [0.75, 0.74, 0.9], actorShadow: true,
    top: "#6a4f8c", hor: "#ffd08a", skyCurve: [0.05, 0.6, 1.0], fog: "#efb489", fogNear: 45, fogFar: 360, sunDisc: "#ffcf9e",
    sunCol: "#ffab5e", sunI: 5.5, sky: "#d8b0b8", ground: "#8a6a60", hemiI: 0.5,
    bias: -0.0006, normalBias: 0.03,
  },
  // Harbour night preset: moon top-left, violet fog #877aea, cool moonlight key #b1ace7, sodium quay lamps & lit windows as warm accents
  night: {
    az: -8, el: 14,
    lit: [0.42, 0.44, 1.00], shade: [0.11, 0.12, 0.38], lift: [0.020, 0.022, 0.080], lambert: 0.35, sideK: 0.82, term: 0.14,
    charTint: [0.18, 0.22, 1.0], charShade: 0.82, charGrad: 0.07, bodyGrad: 0.22, sideTint: [0.76, 0.74, 0.98],
    blob: [0.55, 0.52, 0.78], actorShadow: true,
    top: "#0c1456", hor: "#766ce0", skyCurve: [0.0, 0.55, 0.8], fog: "#877aea", fogNear: 40, fogFar: 480, sunDisc: "#bdd4f7",
    sunCol: "#b1ace7", sunI: 2.2, sky: "#5856c8", ground: "#1b1d54", hemiI: 0.45,
    bias: -0.00045, normalBias: 0.025,
  },
  // Beat 13 (1964 flashback): warm sepia-amber archival daylight behind the 1964 chicken-in-crate card
  flashback: {
    az: 55, el: 38,
    lit: [1.44, 1.20, 0.86], shade: [0.38, 0.30, 0.23], lift: [0.055, 0.040, 0.022], lambert: 0.35, sideK: 0.84, term: 0.2,
    charTint: [1.0, 0.90, 0.74], charShade: 0.86, charGrad: 0.07, bodyGrad: 0.2, sideTint: [0.94, 0.86, 0.76],
    blob: [0.64, 0.56, 0.46], actorShadow: false,
    top: "#8a7a64", hor: "#d9c4a0", skyCurve: [0.0, 0.5, 0.7], fog: "#d4bc96", fogNear: 30, fogFar: 280, sunDisc: "#000000",
    sunCol: "#ffe4bc", sunI: 2.5, sky: "#dfd0b4", ground: "#8c7558", hemiI: 0.55,
    bias: -0.00025, normalBias: 0.015,
  },
};

/** world-only look per light (sky stops by elevation in degrees, harbour water colours, cloud palette). All colours are
 *  ON-SCREEN targets under the current PBR-Neutral tone map; world.ts pre-inverts the tone map (shade.ts untone). */
export type WorldLook = {
  sky: { c: string[]; e: number[] };                         // 5 stops: c[i] at elevation e[i] (deg), smoothstep between
  water: { near: string; mid: string; far: string; crest: string; trough: string; glint: string; shade: C3 };
  bounce: C3;                                                 // shade.ts uBounce: albedo x bounce on shaded faces turned to the lens
  sat: number;                                                // shade.ts uSat: world albedo saturation (1 = as painted)
  cloud: { lit: string; mid: string; shade: string };
};
export const LOOK: Record<LightKey, WorldLook> = {
  day: {
    sky: { c: ["#b8d0ec", "#9cbfea", "#6a9fe0", "#4f8cdb", "#3373cc"], e: [0, 3, 8, 16, 40] },
    water: { near: "#1f9fb3", mid: "#157bb0", far: "#195496", crest: "#82e3ec", trough: "#0e497f", glint: "#ffffff", shade: [0.5, 0.56, 0.72] },
    cloud: { lit: "#fbf8f1", mid: "#e1e5f3", shade: "#c3cbe9" },
    bounce: [0, 0, 0],
    sat: 1.14,
  },
  golden: {
    sky: { c: ["#ffc47c", "#f7ae78", "#e8967c", "#c4848e", "#8a6f8a"], e: [0, 4, 10, 20, 40] },
    water: { near: "#1e3a6e", mid: "#355f96", far: "#d4a48e", crest: "#d9a088", trough: "#16294f", glint: "#ffe2b0", shade: [0.42, 0.46, 0.72] },
    cloud: { lit: "#ffd2a8", mid: "#f2a08f", shade: "#a98fc4" },
    bounce: [0.06, 0.03, 0.01],
    sat: 1.06,
  },
  night: {
    sky: { c: ["#766ce0", "#4f4ec4", "#2b32a2", "#17207c", "#0c1456"], e: [0, 4, 10, 20, 40] },
    water: { near: "#132266", mid: "#213f9a", far: "#4c50c0", crest: "#8aa0f4", trough: "#0b1342", glint: "#e2ecff", shade: [0.38, 0.42, 0.78] },
    cloud: { lit: "#8f94d8", mid: "#5c5fa8", shade: "#343774" },
    bounce: [0.02, 0.02, 0.08],
    sat: 0.78,
  },
  flashback: {
    sky: { c: ["#d9c4a0", "#cbb48f", "#b69d7a", "#9f8a6c", "#8a7a64"], e: [0, 4, 10, 20, 40] },
    water: { near: "#4c6a6e", mid: "#617c7a", far: "#9e9884", crest: "#d4ccb6", trough: "#35494d", glint: "#f2e5cb", shade: [0.56, 0.50, 0.44] },
    cloud: { lit: "#f0e2c8", mid: "#d4c3a5", shade: "#b29f82" },
    bounce: [0.03, 0.02, 0.0],
    sat: 0.48,
  },
};
