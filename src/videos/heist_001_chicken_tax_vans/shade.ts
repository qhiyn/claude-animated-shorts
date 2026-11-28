// Stylised two-tone lighting for every world material (lighting.md 9.2, world part): albedo x mix(shadeCol, litCol,
// sunTerm), sunTerm = real shadow-map visibility x a soft N.L terminator. The sun visibility is captured inside three's
// own light loop (LFB), so nothing is computed twice. Character cards (cardShade) live in the CHAR agent's file and
// can import LFB / CHAR from here; world.ts sets every uniform below once per frame from LIGHTS.
import * as THREE from "three";

export const TONE = {
  uLitCol: { value: new THREE.Vector3(1.46, 1.39, 1.24) }, uShadeCol: { value: new THREE.Vector3(0.35, 0.34, 0.43) },
  uShadeLift: { value: new THREE.Vector3() }, uLambert: { value: 0.35 }, uSideK: { value: 0.84 }, uTerm: { value: 0.2 },
  uBounce: { value: new THREE.Vector3() }, // warm bounce on shaded faces turned to the camera (golden/flashback; day = 0)
  uSat: { value: 1 }, // world albedo saturation around its luminance (characters are not twoTone, so unaffected)
  uWinGlow: { value: 0 }, // > 0 in night: warm sodium/incandescent HDR glow on painted window glass (#5761a8..#8d9cdb)
};
/** character-card uniforms (lighting.md 9.2 cardShade); world.ts keeps them in sync with LIGHTS for cardshade.ts */
export const CHAR = {
  uCharTint: { value: new THREE.Vector3(1, 0.94, 0.92) }, uCharShade: { value: 0.86 }, uGrad: { value: 0.07 },
  uBodyGrad: { value: 0.2 }, uSideTint: { value: new THREE.Vector3(0.92, 0.9, 0.96) },
};

// directional light 0 = the sun = the only shadow caster (three sorts shadow-casting lights first). Only the
// UNROLLED index 0 compiles the shadow block, so sunVis is written once.
export const LFB = THREE.ShaderChunk.lights_fragment_begin
  .replace("directLight.color *= ( directLight.visible && receiveShadow ) ? getShadow( directionalShadowMap[ i ]",
    "sunVis = ( directLight.visible && receiveShadow ) ? getShadow( directionalShadowMap[ i ]")
  .replace("vDirectionalShadowCoord[ i ] ) : 1.0;", "vDirectionalShadowCoord[ i ] ) : 1.0;\n\t\tdirectLight.color *= sunVis;");
if (!LFB.includes("directLight.color *= sunVis")) throw new Error("shade.ts: three lights_fragment_begin changed");

const TWO_TONE = /* glsl */ `
#if NUM_DIR_LIGHTS > 0
{
  vec3 sunV = directionalLights[ 0 ].direction;                               // view space, towards the sun
  vec3 upV = normalize( ( viewMatrix * vec4( 0.0, 1.0, 0.0, 0.0 ) ).xyz );
  float ndl = max( dot( geometryNormal, sunV ), 0.0 );
  float sunTerm = sunVis * smoothstep( 0.0, uTerm, ndl );                     // 0 = cast/form shadow, 1 = lit
  float skyK = mix( uSideK, 1.0, 0.5 + 0.5 * dot( geometryNormal, upV ) );    // up-facing a bit brighter
  vec3 lit = uLitCol * mix( 1.0, ndl, uLambert );                             // keep some cosine modelling
  float facing = max( dot( geometryNormal, geometryViewDir ), 0.0 );        // 1 = faces the lens
  vec3 alb = max( mix( vec3( dot( diffuseColor.rgb, vec3( 0.2126, 0.7152, 0.0722 ) ) ), diffuseColor.rgb, uSat ), 0.0 );
  reflectedLight.directDiffuse = alb * ( mix( uShadeCol, lit, sunTerm ) * skyK + uBounce * facing * clamp( 1.0 - dot( geometryNormal, upV ), 0.0, 1.0 ) * ( 1.0 - sunTerm ) )
    + uShadeLift * LIFT_K * ( 1.0 - sunTerm );
  if ( uWinGlow > 0.0 ) {
    // Warm sodium & lamp light pools at night (customs canopy/desk, pile yard lamp, bay, quay ramp, road lamps)
    float upPool = 0.60 + 0.40 * ( 0.5 + 0.5 * dot( geometryNormal, upV ) );
    vec3 d0 = vToneWP - vec3( 62.0, 5.4, 20.0 );
    vec3 d1 = vToneWP - vec3( 66.6, 3.1, 24.1 );
    vec3 d2 = vToneWP - vec3( -5.2, 5.0, 16.5 );
    vec3 d3 = vToneWP - vec3( 34.0, 6.2, 8.0 );
    vec3 d4 = vToneWP - vec3( 8.0, 7.6, -3.0 );
    vec3 d5 = vToneWP - vec3( 16.0, 9.0, 31.5 );
    vec3 d6 = vToneWP - vec3( -16.0, 9.0, 31.5 );
    vec3 warmPool = vec3( 1.15, 0.58, 0.18 ) * exp( -dot( d0, d0 ) / 38.0 )
                  + vec3( 1.45, 0.78, 0.24 ) * exp( -dot( d1, d1 ) / 8.5 )
                  + vec3( 1.55, 0.62, 0.12 ) * exp( -dot( d2, d2 ) / 18.0 )
                  + vec3( 1.00, 0.54, 0.18 ) * exp( -dot( d3, d3 ) / 42.0 )
                  + vec3( 0.95, 0.50, 0.16 ) * exp( -dot( d4, d4 ) / 48.0 )
                  + vec3( 0.95, 0.50, 0.16 ) * exp( -dot( d5, d5 ) / 48.0 )
                  + vec3( 0.95, 0.50, 0.16 ) * exp( -dot( d6, d6 ) / 48.0 );
    reflectedLight.directDiffuse += alb * warmPool * upPool * uWinGlow;
    if ( ALLOW_WIN > 0 ) {
      // Select painted window glass (#5761a8..#8d9cdb and glints), excluding blue paint (G > 1.45*R) and dark slate (B < 1.32*G)
      float isWin = step( 0.28, diffuseColor.b ) * step( diffuseColor.g * 1.32, diffuseColor.b )
        * step( diffuseColor.r * 1.35, diffuseColor.b ) * step( diffuseColor.g, diffuseColor.r * 1.45 );
      if ( isWin > 0.5 ) {
        vec3 cell = floor( vec3( vToneWP.x * 0.45 + 0.25, vToneWP.y * 0.357, vToneWP.z * 0.45 + 0.25 ) );
        float h = fract( sin( dot( cell, vec3( 12.9898, 78.233, 37.719 ) ) ) * 43758.5453 );
        if ( h > 0.30 ) {
          float warmTone = fract( h * 13.37 );
          vec3 glow = mix( vec3( 2.8, 1.7, 0.52 ), vec3( 3.2, 2.25, 0.95 ), warmTone ); // HDR > 1.0 for sodium/amber window bloom
          reflectedLight.directDiffuse = mix( reflectedLight.directDiffuse, glow, uWinGlow );
        }
      }
    }
  }
  reflectedLight.indirectDiffuse = vec3( 0.0 );                               // hemisphere/fill no longer used here
}
#endif
`;
const DECL = "#include <common>\nuniform vec3 uLitCol; uniform vec3 uShadeCol; uniform vec3 uShadeLift; uniform float uLambert; uniform float uSideK; uniform float uTerm; uniform vec3 uBounce; uniform float uSat; uniform float uWinGlow;\nvarying vec3 vToneWP;";

/** Lambert (or Phong: its specular term is kept, masked by the shadow) -> two-tone. Call once per material. */
export function twoTone<T extends THREE.MeshLambertMaterial | THREE.MeshPhongMaterial>(m: T, liftK = 1): T {
  const img = (m as THREE.MeshLambertMaterial).map?.image as { width?: number; height?: number } | undefined;
  const allowWin = m.side === THREE.FrontSide && typeof HTMLCanvasElement !== "undefined" && img instanceof HTMLCanvasElement
    && !(img.width === img.height && ((img.width ?? 0) & ((img.width ?? 0) - 1)) === 0);
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, TONE);
    sh.vertexShader = sh.vertexShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vToneWP;")
      .replace("#include <project_vertex>", "#include <project_vertex>\nvToneWP = (modelMatrix * vec4(transformed, 1.0)).xyz;");
    sh.fragmentShader = sh.fragmentShader
      .replace("#include <common>", DECL + `\n#define LIFT_K ${liftK.toFixed(3)}\n#define ALLOW_WIN ${allowWin ? 1 : 0}`)
      .replace("#include <lights_fragment_begin>", "float sunVis = 1.0;\n" + LFB)
      .replace("#include <lights_fragment_end>", "#include <lights_fragment_end>\n" + TWO_TONE);
  };
  m.customProgramCacheKey = () => `twoTone7_${liftK.toFixed(3)}_${allowWin ? 1 : 0}`;
  return m;
}

// ---------------- tone-map inversion ----------------
// The composer ends in PBR-Neutral tone mapping, so a colour written to the scene buffer is NOT what lands on screen
// (toe: -0.04 linear offset, shoulder above 0.76). Self-lit things whose on-screen colour is a measured target (sky,
// fog, water) are written as untone(target): the linear value that the Neutral curve maps onto the target.
const neutral = (c: number[]) => {
  const x = Math.min(c[0], c[1], c[2]), off = x < 0.08 ? x - 6.25 * x * x : 0.04;
  const v = c.map((k) => k - off), peak = Math.max(v[0], v[1], v[2]), S = 0.76;
  if (peak < S) return v;
  const d = 1 - S, np = 1 - (d * d) / (peak + d - S), g = 1 - 1 / (0.15 * (peak - np) + 1);
  return v.map((k) => (k * np) / peak * (1 - g) + np * g);
};
/** linear input that the Neutral tone map turns into the given on-screen colour (hex or THREE.Color, sRGB target) */
export const untone = (target: THREE.ColorRepresentation, out = new THREE.Color()) => {
  const t = new THREE.Color(target); // linear working space
  const tt = [t.r, t.g, t.b].map((k) => Math.min(k, 0.985));
  let c = tt.slice();
  for (let i = 0; i < 60; i++) { const y = neutral(c); c = c.map((k, j) => Math.max(0, k + (tt[j] - y[j]))); }
  return out.setRGB(c[0], c[1], c[2]);
};
