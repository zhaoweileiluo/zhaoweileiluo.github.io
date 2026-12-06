import * as THREE from "./three.module.js";

// ---- port-beads.js (ported static builder) ----
// port-beads.js — static crystal-baby builder (locked midpoint final, 2026-11-11).
// Exact geometry + material from src/crystal-baby-main-final.js. Static: no physics,
// no drag, no squash. The 20 beads sit at their BEAD_CLOUD rest positions.
// Entry: buildBeadsModel(THREE) -> THREE.Group (standalone local coordinates).

const BEADS_CLOUD = [
  [-0.285, -0.451, -1.333], [0.52, 0.417, 1.763], [-0.632, 0.276, 0.387],
  [-0.387, -0.119, 1.547], [0.114, 0.146, 0.872], [-0.388, -0.492, 2.043],
  [0.009, -0.345, 0.508], [-0.712, 0.624, 1.376], [0.332, 0.301, -0.473],
  [-0.879, -0.031, -1.796], [-0.02, 0.382, 0.194], [0.494, 0.043, 0.271],
  [-0.388, 0.282, -2.009], [-0.691, -0.405, -0.752], [-0.285, 0.55, -1.183],
  [0.227, -0.617, -0.322], [0.662, -0.595, -1.677], [-0.183, 0.006, -0.271],
  [0.303, -0.296, 1.264], [0.969, 0.744, -1.032],
];

function beadsMulberry32(seed) {
  let a = seed >>> 0;
  return function rand() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function beadsMakeMaterial(rand) {
  // p2 (Material Kitchen / 虚拟厨房) values, per the user's 2026-11-18
  // direction: the beads there read as clear water beads against the
  // full-strength panorama, while the v1 glass values (ior 1.6, roughness
  // 0.015, attenuation 3) stayed faint against p1's washed-out backdrop.
  // Water-like IOR, slightly grey short attenuation so the beads have
  // body, and low env/specular so they are not blown out white. One
  // material per bead (roughness jitter). The locked standalone final
  // is untouched — this is the ported kitchen-page copy only.
  const roughness = 0.08 + (rand() - 0.5) * 0.02;
  return new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    metalness: 0,
    roughness: THREE.MathUtils.clamp(roughness, 0.05, 0.12),
    ior: 1.34,
    transmission: 1,
    thickness: 1.6,
    attenuationColor: new THREE.Color(0xe8e8e8),
    attenuationDistance: 0.72,
    clearcoat: 1,
    clearcoatRoughness: 0.2,
    specularIntensity: 1,
    specularColor: new THREE.Color(0xffffff),
    envMapIntensity: 1,
    dispersion: 0,
  });
}

function buildBeadsModel(THREE) {
  const rand = beadsMulberry32(11);
  // View frame from the source (viewU 0.332): the cloud's long axis runs
  // toward and away from the window, so the cluster reads as a volume.
  const azimuth = (0.332 - 0.5) * Math.PI * 2;
  const forward = new THREE.Vector3(Math.cos(azimuth), 0, Math.sin(azimuth));
  const right = new THREE.Vector3().crossVectors(new THREE.Vector3(0, 1, 0), forward).normalize();
  const up = new THREE.Vector3().crossVectors(forward, right).normalize();

  const group = new THREE.Group();
  // 48x32 segments: visually identical to the source 64x48 at kitchen-page scale.
  const geometry = new THREE.SphereGeometry(1, 48, 32);
  for (const [u, v, w] of BEADS_CLOUD) {
    const pos = new THREE.Vector3()
      .addScaledVector(right, u)
      .addScaledVector(up, v)
      .addScaledVector(forward, -w);
    const mesh = new THREE.Mesh(geometry, beadsMakeMaterial(rand));
    mesh.scale.setScalar(0.16);
    mesh.position.copy(pos);
    group.add(mesh);
  }
  return group;
}

// ---- port-slime.js (ported static builder) ----
// port-slime.js — STATIC port of the locked/final slime model.
// Source: /tmp/check-pack/material-check-grok/src/slime-main.js (locked 2026-11-11,
// "史莱姆版本固定", workspace/slime/slime-final.html).
// The live scene is an interactive demo (drag / poke / merge / split). This port
// keeps only the resting model: 3 gel blobs with the baked lobed/slumped shape
// (settleVolume) and the exact locked material. No physics, no drag, no
// deform() loop, no merge/split, no OrbitControls, no lighting/camera setup.
// The host page supplies scene.environment (the kitchen panorama) and the
// shared light rig; this file only builds geometry + materials.
//
// Rest-state equivalence: in the live scene, deform() at rest (poke = 0)
// writes base * breath-scale into the position attribute and sets radial
// normals. Baking settleVolume in place + radial normals below is exactly
// that rest state (breath = 1). The ±1% breath can be reproduced cheaply by
// the host as a mesh.scale pulse: sy = 1 + 0.01 * sin(time * 0.36 + phase),
// sxz = 1 / sqrt(sy), mesh.scale.set(sxz, sy, sxz); the phase per blob is
// stored in mesh.userData.breathPhase.
//
// Conventions: no import/export statements; THREE is passed into the entry
// function. Every helper/constant is prefixed `slime` / `SLIME_` so this
// file can be concatenated with the other material builders.

function slimeMulberry32(seed) {
  let a = seed >>> 0;
  return function rand() {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function slimeSmoothMax(a, b, k) {
  const h = Math.max(0, Math.min(1, 0.5 + (0.5 * (b - a)) / k));
  return a * (1 - h) + b * h + k * h * (1 - h);
}

// Radial smooth-union of offset spheres. Lobes sit in the view plane so the
// outline is lumpy from the starting camera, not a hidden depth-only bulge.
// Verbatim from slime-main.js; mutates `base` (a flat xyz array) in place.
function slimeSettleVolume(base, radius, seed) {
  const rand = slimeMulberry32(seed);
  const side = rand() > 0.5 ? 1 : -1;
  const spheres = [
    { x: 0.02 * radius * side, y: -0.06 * radius, z: 0.02 * radius, r: 0.5 * radius },
    {
      x: side * 0.58 * radius,
      y: -0.16 * radius,
      z: 0.06 * radius * (rand() - 0.3),
      r: 0.4 * radius,
    },
    {
      x: -side * 0.22 * radius,
      y: 0.2 * radius,
      z: -0.08 * radius,
      r: 0.26 * radius,
    },
    {
      x: side * 0.12 * radius,
      y: -0.32 * radius,
      z: 0.18 * radius,
      r: 0.3 * radius,
    },
  ];
  const blend = radius * 0.2;

  for (let i = 0; i < base.length; i += 3) {
    const olen = Math.hypot(base[i], base[i + 1], base[i + 2]) || 1;
    const nx = base[i] / olen;
    const ny = base[i + 1] / olen;
    const nz = base[i + 2] / olen;

    let reach = radius * 0.15;
    for (let s = 0; s < spheres.length; s += 1) {
      const sphere = spheres[s];
      const b = nx * sphere.x + ny * sphere.y + nz * sphere.z;
      const c2 = sphere.x * sphere.x + sphere.y * sphere.y + sphere.z * sphere.z - sphere.r * sphere.r;
      const disc = b * b - c2;
      if (disc <= 0) continue;
      const t = b + Math.sqrt(disc);
      reach = s === 0 ? t : slimeSmoothMax(reach, t, blend);
    }

    const down = Math.max(0, -ny);
    let x = nx * reach * (1 + down * 0.1);
    let y = ny * reach - down * down * radius * 0.12;
    let z = nz * reach * (1 + down * 0.1);

    base[i] = x;
    base[i + 1] = y;
    base[i + 2] = z;
  }
}

// Material Kitchen values (2026-11-19): the user asked ALL slime —
// including this kitchen showcase page — to match the Material Kitchen's
// slime. The earlier kitchen-page values (roughness 0.08 / transmission
// 0.84, matched to the crystal-baby midpoint) read as flat milky white
// here, which is what the user kept seeing unchanged. The Material
// Kitchen material — roughness 0.2, transmission 1, ior 1.4,
// attenuationDistance Infinity, clearcoatRoughness 0.12,
// specularIntensity 1, envMapIntensity 1 — reads as a soft clear gel.
// The locked standalone final is untouched. thickness = radius * 2.1.
function slimeMaterial(THREE, thickness) {
  return new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    metalness: 0,
    roughness: 0.2,
    transmission: 1,
    thickness,
    ior: 1.4,
    attenuationColor: 0xffffff,
    attenuationDistance: Infinity,
    clearcoat: 1,
    clearcoatRoughness: 0.12,
    iridescence: 0,
    sheen: 0,
    specularIntensity: 1,
    specularColor: new THREE.Color(0xffffff),
    envMapIntensity: 1,
    dispersion: 0,
  });
}

// Blob table, verbatim from slime-main.js (init).
// Small blobs start clearly NOT touching the big one (left dist ~1.28,
// right dist ~1.14), so no merging is in progress at rest.
const SLIME_BLOBS = [
  { radius: 0.74, detail: 5, position: [0.02, -0.04, 0], seed: 11 },
  { radius: 0.36, detail: 4, position: [-1.25, -0.16, 0.08], seed: 29 },
  { radius: 0.3, detail: 4, position: [1.15, -0.1, 0.16], seed: 47 },
];

// Entry: builds the 3-blob slime cluster in the standalone scene's local
// coordinates (centred near origin, ~2.9 wide) and returns a THREE.Group.
// Static: the settled shape is baked into the geometry once; nothing here
// needs a per-frame update. Optional breath pulse (host page):
//   sy = 1 + 0.01 * Math.sin(time * 0.36 + mesh.userData.breathPhase);
//   sxz = 1 / Math.sqrt(sy); mesh.scale.set(sxz, sy, sxz);
function buildSlimeModel(THREE) {
  const group = new THREE.Group();

  for (const spec of SLIME_BLOBS) {
    const geo = new THREE.IcosahedronGeometry(spec.radius, spec.detail);
    // Bake the lobed/slumped shape into the live position array.
    slimeSettleVolume(geo.attributes.position.array, spec.radius, spec.seed);
    // Radial normals, exactly as deform() sets them at rest (poke = 0,
    // breath = 1). computeVertexNormals() would facet this non-indexed
    // icosphere; radial normals keep the surface smooth.
    const pos = geo.attributes.position;
    const nrm = geo.attributes.normal;
    for (let i = 0; i < pos.count; i += 1) {
      const x = pos.getX(i);
      const y = pos.getY(i);
      const z = pos.getZ(i);
      const len = Math.hypot(x, y, z) || 1;
      nrm.setXYZ(i, x / len, y / len, z / len);
    }
    geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), spec.radius * 2.8);

    const mesh = new THREE.Mesh(geo, slimeMaterial(THREE, spec.radius * 2.1));
    mesh.position.set(spec.position[0], spec.position[1], spec.position[2]);
    mesh.rotation.y = ((spec.seed % 5) - 2) * 0.22;
    // Breath phase from the live SlimeBlob constructor: phase = seed * 1.7.
    mesh.userData.breathPhase = spec.seed * 1.7;
    group.add(mesh);
  }

  return group;
}

// ---- port-paper.js (ported static builder) ----
// ---------------------------------------------------------------------------
// Paper scraps — static model builder, ported from the locked paper-scraps
// scene (seed 11, 20 scraps, "纸片保留目前版本" 2026-11-13).
//
// Sources (read, not edited):
//   /tmp/check-pack/material-check-grok/src/paper.js
//   /tmp/check-pack/material-check-grok/src/paper-main.js
//
// Static display model: no physics, no drag, no wind, no idle sway/flutter,
// no pointer picking, no camera/lights/renderer/controls.
//
// Changes vs. the standalone scene (all intentional, for a shared page):
//   * 4 shared texture variants at 256x256 instead of one unique 512x512
//     texture per sheet (~29 textures -> 4 textures, ~4 MB GPU instead of
//     ~29 MB). Textures are generated from a separate rand stream so the
//     main stream keeps the exact cluster arrangement of the locked scene.
//   * PlaneGeometry segments 56 -> 32 (same crease/bend/wrinkle functions).
//   * renderOrder 10 on every sheet so transparent paper sorts after the
//     transmissive materials (beads / slime / glass).
//
// Note on the rand stream: the standalone scene interleaves one unique
// texture generation between each sheet's outline and crumple, so removing
// those per-sheet texture draws shifts the stream. The cluster arrangement
// (positions, kind, size, layering, base orientation) is byte-identical to
// the locked scene because createCluster runs first, untouched; the
// individual torn outlines and crumples are statistically identical
// (same algorithms, same seed, same distributions), just not the same
// random realisation past the first sheet.
// ---------------------------------------------------------------------------
// No import/export statements. THREE is passed in as a parameter.
// Every helper/constant is prefixed with `paper` so this file can be
// concatenated with the other model builders without name collisions.
// ---------------------------------------------------------------------------

function buildPaperModel(THREE) {
  // ---- Locked midpoint CONFIG (2026-11-11) --------------------------------
  const PAPER_CONFIG = {
    seed: 11,
    viewU: 0.332,
    sizeMin: 0.2, // half-width of the smallest scrap (world units)
    sizeMax: 0.4, // half-width of the largest scrap
    layeredShare: 0.35, // share of scraps made of 2-3 overlapping torn sheets
    shardShare: 0.25, // share of small pointed fragments
    paperTint: 0xfbfcff,
    paperDensity: 0.62, // original base opacity
    fibreAmount: 1.0, // number of fibres in the texture
    wispAmount: 1.0, // hairy fibres sticking out of the torn edges
    edgeRagged: 1.0, // how torn / irregular the outline is
    crumple: 1.7, // crease + bend strength
    paperRoughness: 0.88, // original
    paperEnv: 0.7, // original: how much room light falls on the front
    sheen: 0.55, // original
    translucency: 0.75, // original: light passing through from behind
    translucencyEnv: 0.35, // original: window light passing through
    tiltMax: 0.85, // radians the sheets may lean away from facing the camera
  };

  // Shared-page texture size: 256x256 (standalone scene used 512x512).
  const PAPER_TEX = 256;
  const paperToPx = (u) => ((u + 1) / 2) * PAPER_TEX;

  // View-space cloud: u right, v up, w toward the camera.
  // The long axis runs toward and away from the window, so the default
  // blinds view is a volume: nearer scraps sit in front of farther ones.
  const PAPER_BEAD_CLOUD = [
    [-0.285, -0.451, -1.333],
    [0.52, 0.417, 1.763],
    [-0.632, 0.276, 0.387],
    [-0.387, -0.119, 1.547],
    [0.114, 0.146, 0.872],
    [-0.388, -0.492, 2.043],
    [0.009, -0.345, 0.508],
    [-0.712, 0.624, 1.376],
    [0.332, 0.301, -0.473],
    [-0.879, -0.031, -1.796],
    [-0.02, 0.382, 0.194],
    [0.494, 0.043, 0.271],
    [-0.388, 0.282, -2.009],
    [-0.691, -0.405, -0.752],
    [-0.285, 0.55, -1.183],
    [0.227, -0.617, -0.322],
    [0.662, -0.595, -1.677],
    [-0.183, 0.006, -0.271],
    [0.303, -0.296, 1.264],
    [0.969, 0.744, -1.032],
  ];

  function paperMulberry32(seed) {
    let a = seed >>> 0;
    return function rand() {
      a |= 0;
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function paperPeriodicNoise(rand, cells) {
    const v = Array.from({ length: cells }, () => rand() * 2 - 1);
    return (t) => {
      const x = (((t % 1) + 1) % 1) * cells;
      const i = Math.floor(x);
      const f = x - i;
      const s = f * f * (3 - 2 * f);
      return v[i % cells] * (1 - s) + v[(i + 1) % cells] * s;
    };
  }

  // Returns a closed polygon in unit space (max radius ~ 0.8), ragged.
  function paperMakeOutline(rand, kind, cfg) {
    const corners = [];
    if (kind === 'shard') {
      // P3: small pointed fragment, roughly triangular / fan shaped.
      const n = 3 + Math.floor(rand() * 2);
      const start = rand() * Math.PI * 2;
      for (let i = 0; i < n; i += 1) {
        const a = start + (i / n) * Math.PI * 2 + (rand() - 0.5) * 0.7;
        const r = i === 0 ? 1.0 : 0.45 + rand() * 0.35;
        corners.push([Math.cos(a) * r, Math.sin(a) * r]);
      }
    } else if (kind === 'strip') {
      const n = 6;
      for (let i = 0; i < n; i += 1) {
        const a = (i / n) * Math.PI * 2 + (rand() - 0.5) * 0.5;
        const r = 0.7 + rand() * 0.3;
        corners.push([Math.cos(a) * r, Math.sin(a) * r * (0.38 + rand() * 0.12)]);
      }
    } else {
      // P2: soft irregular lobes / petals.
      const n = 5 + Math.floor(rand() * 3);
      const squash = 0.55 + rand() * 0.4;
      for (let i = 0; i < n; i += 1) {
        const a = (i / n) * Math.PI * 2 + (rand() - 0.5) * 0.7;
        const r = 0.4 + rand() * 0.6;
        corners.push([Math.cos(a) * r, Math.sin(a) * r * squash]);
      }
    }

    // Subdivide the corner polygon (Chaikin once for softer lobes, then dense).
    let poly = corners;
    if (kind === 'petal' && rand() < 0.5) {
      for (let k = 0; k < 1; k += 1) {
        const next = [];
        for (let i = 0; i < poly.length; i += 1) {
          const a = poly[i];
          const b = poly[(i + 1) % poly.length];
          next.push([a[0] * 0.75 + b[0] * 0.25, a[1] * 0.75 + b[1] * 0.25]);
          next.push([a[0] * 0.25 + b[0] * 0.75, a[1] * 0.25 + b[1] * 0.75]);
        }
        poly = next;
      }
    }
    // Densify.
    const dense = [];
    let perim = 0;
    for (let i = 0; i < poly.length; i += 1) {
      const a = poly[i];
      const b = poly[(i + 1) % poly.length];
      perim += Math.hypot(b[0] - a[0], b[1] - a[1]);
    }
    const step = perim / 900;
    for (let i = 0; i < poly.length; i += 1) {
      const a = poly[i];
      const b = poly[(i + 1) % poly.length];
      const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
      const m = Math.max(1, Math.round(len / step));
      for (let j = 0; j < m; j += 1) {
        const t = j / m;
        dense.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]);
      }
    }

    // Torn edge: fractal noise along the perimeter, displaced along normals.
    const octaves = [
      [4, 0.09],
      [9, 0.06],
      [21, 0.035],
      [47, 0.022],
      [110, 0.012],
      [260, 0.006],
    ].map(([cells, amp]) => [paperPeriodicNoise(rand, cells), amp * cfg.edgeRagged]);
    const N = dense.length;
    const out = [];
    for (let i = 0; i < N; i += 1) {
      const p = dense[i];
      const pa = dense[(i - 1 + N) % N];
      const pb = dense[(i + 1) % N];
      let nx = pb[1] - pa[1];
      let ny = -(pb[0] - pa[0]);
      const nl = Math.hypot(nx, ny) || 1;
      nx /= nl;
      ny /= nl;
      const t = i / N;
      let d = 0;
      for (const [fn, amp] of octaves) d += fn(t) * amp;
      d += (rand() - 0.5) * 0.014 * cfg.edgeRagged;
      out.push([p[0] + nx * d, p[1] + ny * d]);
    }

    // Centre and normalise.
    let cx = 0;
    let cy = 0;
    for (const p of out) {
      cx += p[0];
      cy += p[1];
    }
    cx /= out.length;
    cy /= out.length;
    let maxR = 0;
    for (const p of out) {
      p[0] -= cx;
      p[1] -= cy;
      maxR = Math.max(maxR, Math.hypot(p[0], p[1]));
    }
    const s = 0.8 / maxR;
    for (const p of out) {
      p[0] *= s;
      p[1] *= s;
    }
    return out;
  }

  function paperWavy(ctx, rand, x, y, len, angle, bend) {
    const a1 = angle + (rand() - 0.5) * bend;
    const a2 = a1 + (rand() - 0.5) * bend;
    const a3 = a2 + (rand() - 0.5) * bend;
    const l = len / 3;
    const x1 = x + Math.cos(a1) * l;
    const y1 = y + Math.sin(a1) * l;
    const x2 = x1 + Math.cos(a2) * l;
    const y2 = y1 + Math.sin(a2) * l;
    ctx.moveTo(x, y);
    ctx.bezierCurveTo(x1, y1, x2, y2, x2 + Math.cos(a3) * l, y2 + Math.sin(a3) * l);
  }

  function paperCurve(ctx, rand, x, y, len, angle, bend) {
    const a2 = angle + (rand() - 0.5) * bend;
    const mx = x + Math.cos(angle) * len * 0.5;
    const my = y + Math.sin(angle) * len * 0.5;
    ctx.moveTo(x, y);
    ctx.quadraticCurveTo(mx, my, mx + Math.cos(a2) * len * 0.5, my + Math.sin(a2) * len * 0.5);
  }

  // Fibre texture: RGB = warm paper / brighter fibres, A = paper density.
  // Returns the CanvasTexture only (the standalone version also returned the
  // raw alpha array, used solely for pointer picking, which is dropped here).
  function paperMakePaperTexture(rand, outline, cfg) {
    const canvas = document.createElement('canvas');
    canvas.width = PAPER_TEX;
    canvas.height = PAPER_TEX;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });

    // 1. Cloudy flocculent base sheet (density varies like handmade paper).
    // Colour (2026-11-11, user feedback): midway between the cool-white
    // version (202,205,210) and the original warm grey (206,204,200):
    // (204,205,205).
    const base = cfg.paperDensity;
    ctx.fillStyle = `rgba(204,205,205,${base})`;
    ctx.fillRect(0, 0, PAPER_TEX, PAPER_TEX);
    for (let i = 0; i < 160; i += 1) {
      const x = rand() * PAPER_TEX;
      const y = rand() * PAPER_TEX;
      const r = 8 + rand() * 46;
      const g = ctx.createRadialGradient(x, y, 0, x, y, r);
      const thicker = rand() < 0.55;
      const a = 0.05 + rand() * 0.12;
      if (thicker) {
        // Midway between cool (194,198,204) and original (198,196,191).
        g.addColorStop(0, `rgba(196,197,198,${a})`);
        g.addColorStop(1, 'rgba(196,197,198,0)');
        ctx.globalCompositeOperation = 'source-over';
      } else {
        g.addColorStop(0, `rgba(0,0,0,${a * 1.4})`);
        g.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.globalCompositeOperation = 'destination-out';
      }
      ctx.fillStyle = g;
      ctx.fillRect(x - r, y - r, r * 2, r * 2);
    }
    ctx.globalCompositeOperation = 'source-over';

    // 2. Fibre network: a dense web of thin curly fibres + a few long strands.
    ctx.lineCap = 'round';
    const fine = Math.round(3200 * cfg.fibreAmount);
    for (let i = 0; i < fine; i += 1) {
      ctx.strokeStyle = `rgba(255,254,251,${0.14 + rand() * 0.34})`;
      ctx.lineWidth = 0.45 + rand() * 0.6;
      ctx.beginPath();
      paperWavy(ctx, rand, rand() * PAPER_TEX, rand() * PAPER_TEX, 10 + rand() * 40, rand() * Math.PI * 2, 1.6);
      ctx.stroke();
    }
    const long = Math.round(120 * cfg.fibreAmount);
    for (let i = 0; i < long; i += 1) {
      const yellow = rand() < 0.15;
      // Midway between cool white (240,243,250) and original warm
      // yellow (238,230,205): (239,236,228).
      ctx.strokeStyle = yellow
        ? `rgba(239,236,228,${0.35 + rand() * 0.3})`
        : `rgba(255,255,253,${0.3 + rand() * 0.45})`;
      ctx.lineWidth = 0.5 + rand() * 0.9;
      ctx.beginPath();
      paperWavy(ctx, rand, rand() * PAPER_TEX, rand() * PAPER_TEX, 40 + rand() * 120, rand() * Math.PI * 2, 1.3);
      ctx.stroke();
    }
    // a few thin "gaps" between fibre bundles (lacy see-through holes)
    ctx.globalCompositeOperation = 'destination-out';
    for (let i = 0; i < 260; i += 1) {
      ctx.strokeStyle = `rgba(0,0,0,${0.1 + rand() * 0.18})`;
      ctx.lineWidth = 1 + rand() * 2.5;
      ctx.beginPath();
      paperCurve(ctx, rand, rand() * PAPER_TEX, rand() * PAPER_TEX, 6 + rand() * 20, rand() * Math.PI * 2, 2.5);
      ctx.stroke();
    }

    // 3. Clip to the torn outline with a feathered, thinner deckle fringe.
    const mask = document.createElement('canvas');
    mask.width = PAPER_TEX;
    mask.height = PAPER_TEX;
    const m = mask.getContext('2d');
    m.filter = 'blur(0.8px)';
    const fringe = (ctx2, inset, alpha) => {
      ctx2.fillStyle = `rgba(0,0,0,${alpha})`;
      ctx2.beginPath();
      outline.forEach((p, i) => {
        const r = Math.hypot(p[0], p[1]) || 1;
        const k = Math.max(0, 1 - inset / r);
        const x = paperToPx(p[0] * k);
        const y = paperToPx(p[1] * k);
        if (i === 0) ctx2.moveTo(x, y);
        else ctx2.lineTo(x, y);
      });
      ctx2.closePath();
      ctx2.fill();
    };
    fringe(m, 0, 0.45);
    fringe(m, 0.012, 0.5);
    fringe(m, 0.03, 1);
    ctx.globalCompositeOperation = 'destination-in';
    ctx.drawImage(mask, 0, 0);
    ctx.globalCompositeOperation = 'source-over';

    // 4. Wispy hairs sticking out of the torn edge (P1).
    const N = outline.length;
    // Hairs gather in a few frayed stretches of the edge rather than everywhere.
    const hairy = paperPeriodicNoise(rand, 9);
    const wisps = Math.round(N * 0.5 * cfg.wispAmount);
    for (let w = 0; w < wisps; w += 1) {
      const i = Math.floor(rand() * N);
      const density = Math.max(0, hairy(i / N) * 0.9 + 0.35);
      if (rand() > density) continue;
      const p = outline[i];
      const pa = outline[(i - 3 + N) % N];
      const pb = outline[(i + 3) % N];
      let nx = pb[1] - pa[1];
      let ny = -(pb[0] - pa[0]);
      const nl = Math.hypot(nx, ny) || 1;
      nx /= nl;
      ny /= nl;
      if (nx * p[0] + ny * p[1] < 0) {
        nx = -nx;
        ny = -ny;
      }
      const ang = Math.atan2(ny, nx) + (rand() - 0.5) * 2.0;
      const x = paperToPx(p[0]) - nx * 5;
      const y = paperToPx(p[1]) - ny * 5;
      ctx.strokeStyle = `rgba(255,255,253,${0.35 + rand() * 0.5})`;
      ctx.lineWidth = 0.4 + rand() * 0.6;
      ctx.beginPath();
      paperWavy(ctx, rand, x, y, 6 + rand() * rand() * 48 * (0.5 + density), ang, 1.5);
      ctx.stroke();
    }

    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = 4;
    texture.generateMipmaps = true;
    texture.minFilter = THREE.LinearMipmapLinearFilter;
    return texture;
  }

  // Plane with crease folds, a soft bend and small wrinkles. Near-zero thickness.
  // Segments 32 (standalone scene used 56); same displacement functions.
  function paperMakeCrumpledGeometry(rand, cfg) {
    const seg = 32;
    const geo = new THREE.PlaneGeometry(2, 2, seg, seg);
    const pos = geo.attributes.position;
    const creases = [];
    const nC = 1 + Math.floor(rand() * 3);
    for (let i = 0; i < nC; i += 1) {
      const a = rand() * Math.PI;
      creases.push({
        dx: Math.cos(a),
        dy: Math.sin(a),
        c: (rand() - 0.5) * 0.7,
        amp: (rand() < 0.5 ? -1 : 1) * (0.12 + rand() * 0.22) * cfg.crumple,
        sharp: 0.02 + rand() * 0.06,
      });
    }
    const bendA = rand() * Math.PI;
    const bend = (rand() - 0.5) * 0.5 * cfg.crumple;
    const waves = Array.from({ length: 4 }, () => ({
      kx: (rand() - 0.5) * 9,
      ky: (rand() - 0.5) * 9,
      ph: rand() * 6.28,
      amp: (0.01 + rand() * 0.025) * cfg.crumple,
    }));
    for (let i = 0; i < pos.count; i += 1) {
      const x = pos.getX(i);
      const y = pos.getY(i);
      let z = 0;
      for (const c of creases) {
        const d = x * c.dx + y * c.dy - c.c;
        z += c.amp * (Math.sqrt(d * d + c.sharp * c.sharp) - c.sharp);
      }
      const t = x * Math.cos(bendA) + y * Math.sin(bendA);
      z += bend * t * t;
      for (const w of waves) z += w.amp * Math.sin(w.kx * x + w.ky * y + w.ph);
      pos.setZ(i, z);
    }
    // Re-centre z.
    geo.computeBoundingBox();
    const zc = (geo.boundingBox.min.z + geo.boundingBox.max.z) / 2;
    geo.translate(0, 0, -zc);
    geo.computeVertexNormals();
    return geo;
  }

  function paperMakePaperMaterial(texture, cfg) {
    const mat = new THREE.MeshPhysicalMaterial({
      map: texture,
      color: new THREE.Color(cfg.paperTint),
      metalness: 0,
      roughness: cfg.paperRoughness,
      specularIntensity: 0.35,
      sheen: cfg.sheen,
      // Midway between cool 0xf4f8ff and original 0xfffcf6: 0xfafafb.
      sheenColor: new THREE.Color(0xfafafb),
      sheenRoughness: 0.85,
      side: THREE.DoubleSide,
      transparent: true,
      alphaTest: 0.015,
      depthWrite: false,
      envMapIntensity: cfg.paperEnv,
    });
    const uniforms = {
      uTransDirect: { value: cfg.translucency },
      uTransEnv: { value: cfg.translucencyEnv },
    };
    mat.userData.uniforms = uniforms;
    mat.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, uniforms);
      shader.fragmentShader = shader.fragmentShader
        .replace(
          '#include <common>',
          '#include <common>\nuniform float uTransDirect;\nuniform float uTransEnv;',
        )
        .replace(
          '#include <lights_fragment_end>',
          `#include <lights_fragment_end>
        {
          // Thin-sheet translucency: light arriving on the far side diffuses through.
          vec3 backN = -geometryNormal;
          float lum = dot(diffuseColor.rgb, vec3(0.2126, 0.7152, 0.0722));
          // Midway between cool (0.97, 0.99, 1.0) and original warm
          // (1.0, 0.99, 0.97): (0.985, 0.99, 0.985), almost neutral.
          vec3 thinTint = diffuseColor.rgb * lum * lum * vec3(0.985, 0.99, 0.985);
          #if NUM_DIR_LIGHTS > 0
          for (int ti = 0; ti < NUM_DIR_LIGHTS; ti++) {
            float wrap = pow(saturate(dot(backN, directionalLights[ti].direction) * 0.85 + 0.15), 1.6) * 1.35;
            reflectedLight.directDiffuse += directionalLights[ti].color * wrap * thinTint * RECIPROCAL_PI * uTransDirect;
          }
          #endif
          #if defined( USE_ENVMAP ) && defined( ENVMAP_TYPE_PMREM )
          reflectedLight.indirectDiffuse += getIBLIrradiance(backN) * thinTint * RECIPROCAL_PI * uTransEnv;
          #endif
        }`,
        );
    };
    mat.customProgramCacheKey = () => 'paper-translucent-v1';
    return mat;
  }

  function paperViewBasis() {
    const azimuth = (PAPER_CONFIG.viewU - 0.5) * Math.PI * 2;
    const forward = new THREE.Vector3(Math.cos(azimuth), 0, Math.sin(azimuth));
    const right = new THREE.Vector3().crossVectors(new THREE.Vector3(0, 1, 0), forward).normalize();
    const up = new THREE.Vector3().crossVectors(forward, right).normalize();
    return { forward, right, up };
  }

  // Arrangement only (positions, kind, size, layering, rest orientation).
  // Motion fields from the standalone scene (vel, tilt, sway, wind) are dropped.
  // Runs before any texture generation, on the main rand stream, so the
  // arrangement is byte-identical to the locked scene.
  function paperCreateCluster(rand) {
    const { forward, right, up } = paperViewBasis();
    // Base orientation: plane normal (+Z) facing the camera.
    const facing = new THREE.Quaternion().setFromRotationMatrix(
      new THREE.Matrix4().makeBasis(right.clone().negate(), up, forward.clone().negate()),
    );

    return PAPER_BEAD_CLOUD.map(([u, v, w]) => {
      const pos = new THREE.Vector3()
        .addScaledVector(right, u)
        .addScaledVector(up, v)
        .addScaledVector(forward, -w);
      const roll = rand();
      const kind =
        roll < PAPER_CONFIG.shardShare
          ? 'shard'
          : roll < PAPER_CONFIG.shardShare + 0.12
            ? 'strip'
            : 'petal';
      const layered = kind !== 'strip' && rand() < PAPER_CONFIG.layeredShare;
      let size = PAPER_CONFIG.sizeMin + rand() * (PAPER_CONFIG.sizeMax - PAPER_CONFIG.sizeMin);
      if (kind === 'shard') size *= 0.72;

      // Lean away from the camera by a random amount around a random axis.
      const spin = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), rand() * Math.PI * 2);
      const leanAxis = new THREE.Vector3(rand() - 0.5, rand() - 0.5, 0).normalize();
      const lean = new THREE.Quaternion().setFromAxisAngle(leanAxis, (0.15 + rand() * 0.85) * PAPER_CONFIG.tiltMax);
      const baseQuat = facing.clone().multiply(lean).multiply(spin);

      // Motion-only fields from the standalone scene (idle sway phase/rate)
      // are dropped, but their two rand draws are consumed here so the
      // stream — and therefore the arrangement of all 20 scraps — stays
      // byte-identical to the locked scene.
      rand();
      rand();

      return { pos, kind, layered, size, baseQuat };
    });
  }

  // One scrap = one torn sheet, or 2-3 overlapping layered sheets.
  // Each sheet takes a shared texture variant (and its shared material)
  // instead of a unique texture; the outline/crumple stay per-sheet.
  function paperBuildScrap(bead, rand, paperVariants, paperVariantRand) {
    const group = new THREE.Group();
    const sheets = bead.layered ? 2 + Math.floor(rand() * 2) : 1;
    for (let s = 0; s < sheets; s += 1) {
      const kind = s === 0 ? bead.kind : rand() < 0.5 ? 'petal' : 'shard';
      // The outline is still generated per sheet, as in the standalone
      // scene, to keep the rand stream advancing the same way (the
      // visible silhouette comes from the shared texture variant's
      // baked mask instead).
      paperMakeOutline(rand, kind, PAPER_CONFIG);
      const geometry = paperMakeCrumpledGeometry(rand, {
        crumple: PAPER_CONFIG.crumple * (bead.layered ? 1.25 : 1),
      });
      const variant = paperVariants[Math.floor(paperVariantRand() * paperVariants.length)];
      const mesh = new THREE.Mesh(geometry, variant.material);
      mesh.renderOrder = 10;
      if (s > 0) {
        const sc = 0.55 + rand() * 0.35;
        mesh.scale.setScalar(sc);
        const a = rand() * Math.PI * 2;
        mesh.position.set(Math.cos(a) * 0.45, Math.sin(a) * 0.45, (rand() - 0.3) * 0.22);
        mesh.rotation.set((rand() - 0.5) * 1.1, (rand() - 0.5) * 1.1, rand() * Math.PI * 2);
      }
      group.add(mesh);
    }
    return group;
  }

  // ---- Build ---------------------------------------------------------------
  const paperRand = paperMulberry32(PAPER_CONFIG.seed);

  // 4 shared texture variants, generated up front from a separate rand
  // stream so the main stream (arrangement + outlines + crumples) is
  // unaffected. One material per variant, shared by every sheet using it.
  const paperTextureRand = paperMulberry32(1107);
  const paperVariantKinds = ['petal', 'shard', 'petal', 'strip'];
  const paperVariants = paperVariantKinds.map((kind) => {
    const outline = paperMakeOutline(paperTextureRand, kind, PAPER_CONFIG);
    const texture = paperMakePaperTexture(paperTextureRand, outline, PAPER_CONFIG);
    return { texture, material: paperMakePaperMaterial(texture, PAPER_CONFIG) };
  });
  const paperVariantRand = paperMulberry32(2301);

  const paperBeads = paperCreateCluster(paperRand);
  const root = new THREE.Group();
  for (const bead of paperBeads) {
    const group = paperBuildScrap(bead, paperRand, paperVariants, paperVariantRand);
    group.position.copy(bead.pos);
    group.quaternion.copy(bead.baseQuat);
    group.scale.setScalar(bead.size);
    root.add(group);
  }
  return root;
}

// ---- port-glass.js (ported static builder) ----
// Static mosaic-glass model builder for the Memory Day kitchen page.
// Ported verbatim from /home/hatch/workspace/glass/马赛克玻璃-白模厨房/src/
// (shapes.js, relief.js, geometry.js, materials.js, pieces.js, palettes.js,
//  main.js scatter/createPieces) — 26 tiles, default citrus palette only.
// Static display model: no interaction, no physics, no palette switching,
// no renderer / scene / camera / lights / controls.
// Optimisation vs. the standalone scene: geometry resolution 64 for coarse
// patterns, 104 for the two fine patterns (reeded, crosshatch) — the
// standalone scene used 104 / 150.
// No import/export statements. THREE is passed in as a parameter.
// Every helper / constant is prefixed with `glass` so this file can be
// concatenated with the other material builders without name collisions.

function buildGlassModel(THREE) {
  const GLASS_CONFIG = {
    seed: 23,
    viewU: 0.332,
    distance: 4.5,
    tileSize: 0.36,
    thickness: 0.066,
    resolution: 64,
    fineResolution: 104,
  };

  const GLASS_EDGE_POWER = 3;

  // ---- shapes.js ---------------------------------------------------------

  function glassMulberry32(seed) {
    let a = seed >>> 0;
    return function rand() {
      a |= 0;
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  const glassRange = (rand, a, b) => a + (b - a) * rand();

  // Corner softening with a fixed cut length, so long edges stay straight.
  function glassSoftenCorners(points, cut, iterations = 2) {
    let pts = points;
    for (let k = 0; k < iterations; k += 1) {
      const next = [];
      const c = cut / (k + 1);
      for (let i = 0; i < pts.length; i += 1) {
        const a = pts[i];
        const b = pts[(i + 1) % pts.length];
        const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
        const t = Math.min(0.45, c / Math.max(len, 1e-6));
        next.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]);
        next.push([a[0] + (b[0] - a[0]) * (1 - t), a[1] + (b[1] - a[1]) * (1 - t)]);
      }
      pts = next;
    }
    return pts;
  }

  // Turn one straight edge into a broken, slightly wandering fracture line.
  function glassBreakEdge(a, b, rand, pieces, wander) {
    const out = [];
    const nx = -(b[1] - a[1]);
    const ny = b[0] - a[0];
    const len = Math.hypot(nx, ny) || 1;
    let drift = 0;
    for (let i = 1; i < pieces; i += 1) {
      const t = i / pieces + glassRange(rand, -0.25, 0.25) / pieces;
      drift = drift * 0.5 + glassRange(rand, -1, 1) * wander;
      out.push([
        a[0] + (b[0] - a[0]) * t + (nx / len) * drift,
        a[1] + (b[1] - a[1]) * t + (ny / len) * drift,
      ]);
    }
    return out;
  }

  function glassWithBrokenEdges(poly, rand, chance, wander) {
    const out = [];
    for (let i = 0; i < poly.length; i += 1) {
      const a = poly[i];
      const b = poly[(i + 1) % poly.length];
      out.push(a);
      if (rand() < chance) {
        const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
        out.push(...glassBreakEdge(a, b, rand, Math.max(2, Math.round(len * 9)), wander * len));
      }
    }
    return out;
  }

  function glassQuad(rand, w, h, j) {
    return [
      [-w / 2 + glassRange(rand, -j, j), -h / 2 + glassRange(rand, -j, j)],
      [w / 2 + glassRange(rand, -j, j), -h / 2 + glassRange(rand, -j, j)],
      [w / 2 + glassRange(rand, -j, j), h / 2 + glassRange(rand, -j, j)],
      [-w / 2 + glassRange(rand, -j, j), h / 2 + glassRange(rand, -j, j)],
    ];
  }

  const GLASS_GENERATORS = {
    // A cut tile that is no longer square: skewed, one corner clipped.
    tile(rand) {
      const w = glassRange(rand, 0.85, 1);
      const h = glassRange(rand, 0.72, 1);
      const p = glassQuad(rand, w, h, 0.06);
      if (rand() < 0.6) {
        const i = Math.floor(rand() * 4);
        const a = p[i];
        const prev = p[(i + 3) % 4];
        const next = p[(i + 1) % 4];
        const t1 = glassRange(rand, 0.12, 0.3);
        const t2 = glassRange(rand, 0.12, 0.3);
        p.splice(
          i,
          1,
          [a[0] + (prev[0] - a[0]) * t1, a[1] + (prev[1] - a[1]) * t1],
          [a[0] + (next[0] - a[0]) * t2, a[1] + (next[1] - a[1]) * t2],
        );
      }
      return { poly: p, soften: 0.035, broken: 0.25, wander: 0.02 };
    },
    trapezoid(rand) {
      const h = glassRange(rand, 0.5, 0.8);
      const top = glassRange(rand, 0.35, 0.7);
      const shift = glassRange(rand, -0.2, 0.2);
      return {
        poly: [
          [-0.5, -h / 2],
          [0.5, -h / 2 + glassRange(rand, -0.05, 0.05)],
          [top / 2 + shift, h / 2],
          [-top / 2 + shift, h / 2 + glassRange(rand, -0.06, 0.06)],
        ],
        soften: 0.03,
        broken: 0.35,
        wander: 0.025,
      };
    },
    wedge(rand) {
      const h = glassRange(rand, 0.35, 0.75);
      return {
        poly: [
          [-0.5, -h / 2],
          [0.5, glassRange(rand, -0.15, 0.05)],
          [glassRange(rand, -0.45, 0.1), h / 2],
        ],
        soften: 0.04,
        broken: 0.5,
        wander: 0.03,
      };
    },
    // Long thin offcut from a cutter.
    sliver(rand) {
      const h = glassRange(rand, 0.14, 0.24);
      const a = glassRange(rand, -0.12, 0.12);
      return {
        poly: [
          [-0.5, -h / 2 + a],
          [0.5, -h * 0.25],
          [0.47, h * 0.3],
          [-0.5 + glassRange(rand, 0.05, 0.2), h / 2],
        ],
        soften: 0.025,
        broken: 0.6,
        wander: 0.02,
      };
    },
    strip(rand) {
      const h = glassRange(rand, 0.26, 0.36);
      const e1 = glassRange(rand, -0.08, 0.08);
      const e2 = glassRange(rand, -0.1, 0.1);
      return {
        poly: [
          [-0.5 + e1, -h / 2],
          [0.5 + e2, -h / 2],
          [0.5 - e2 * 0.5, h / 2],
          [-0.5 - e1, h / 2],
        ],
        soften: 0.035,
        broken: 0.15,
        wander: 0.015,
      };
    },
    // Irregular broken polygon, uneven sides, sometimes a re-entrant corner.
    shard(rand) {
      const n = 4 + Math.floor(rand() * 4);
      const angles = [];
      for (let i = 0; i < n; i += 1) angles.push(rand() * Math.PI * 2);
      angles.sort((x, y) => x - y);
      const stretch = glassRange(rand, 0.55, 1);
      const poly = angles.map((t, i) => {
        let r = glassRange(rand, 0.32, 0.55);
        if (n > 5 && i === 2 && rand() < 0.5) r *= 0.55;
        return [Math.cos(t) * r, Math.sin(t) * r * stretch];
      });
      return { poly, soften: 0.03, broken: 0.6, wander: 0.04 };
    },
    // Tumbled glass: irregular polygon with worn corners. Still flat-faced.
    pebble(rand) {
      const n = 5 + Math.floor(rand() * 3);
      const poly = [];
      const stretch = glassRange(rand, 0.6, 0.9);
      for (let i = 0; i < n; i += 1) {
        const t = (i / n) * Math.PI * 2 + glassRange(rand, -0.25, 0.25);
        const r = glassRange(rand, 0.42, 0.55);
        poly.push([Math.cos(t) * r, Math.sin(t) * r * stretch]);
      }
      return { poly, soften: 0.12, broken: 0, wander: 0, iterations: 3 };
    },
    // A tile snapped across: one long jagged fracture.
    snapped(rand) {
      const w = 1;
      const h = glassRange(rand, 0.55, 0.75);
      const poly = [
        [-w / 2, -h / 2],
        [w / 2, -h / 2],
        [w / 2, h / 2 - glassRange(rand, 0, 0.25)],
        ...glassBreakEdge([w / 2, h / 2 - 0.1], [-w / 2, h / 2], rand, 7, 0.05),
        [-w / 2, h / 2],
      ];
      return { poly, soften: 0.025, broken: 0.2, wander: 0.02 };
    },
    // Uneven pentagon / hexagon from repeated straight cuts.
    polygon(rand) {
      const n = 5 + Math.floor(rand() * 2);
      const poly = [];
      let t = rand() * Math.PI;
      for (let i = 0; i < n; i += 1) {
        t += ((Math.PI * 2) / n) * glassRange(rand, 0.55, 1.45);
        poly.push([Math.cos(t) * glassRange(rand, 0.4, 0.55), Math.sin(t) * glassRange(rand, 0.4, 0.55)]);
      }
      return { poly: glassOrderByAngle(poly), soften: 0.03, broken: 0.1, wander: 0.02 };
    },
  };

  function glassOrderByAngle(poly) {
    return poly.sort((a, b) => Math.atan2(a[1], a[0]) - Math.atan2(b[1], b[0]));
  }

  function glassSignedArea(poly) {
    let s = 0;
    for (let i = 0; i < poly.length; i += 1) {
      const a = poly[i];
      const b = poly[(i + 1) % poly.length];
      s += a[0] * b[1] - b[0] * a[1];
    }
    return s / 2;
  }

  // Returns { poly, bites, chips } with poly normalised to longest extent 1.
  function glassMakeOutline(kind, rand, { nibble = 0, chips = 0 } = {}) {
    const spec = GLASS_GENERATORS[kind](rand);
    let poly = glassWithBrokenEdges(spec.poly, rand, spec.broken, spec.wander);
    if (glassSignedArea(poly) < 0) poly.reverse();
    poly = glassSoftenCorners(poly, spec.soften, spec.iterations ?? 2);

    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;
    for (const [x, y] of poly) {
      minX = Math.min(minX, x);
      maxX = Math.max(maxX, x);
      minY = Math.min(minY, y);
      maxY = Math.max(maxY, y);
    }
    const cx = (minX + maxX) / 2;
    const cy = (minY + maxY) / 2;
    const s = 1 / Math.max(maxX - minX, maxY - minY);
    poly = poly.map(([x, y]) => [(x - cx) * s, (y - cy) * s]);

    // Nipper bites: small circles taken out of the edge.
    const bites = [];
    for (let i = 0; i < nibble; i += 1) {
      const e = Math.floor(rand() * poly.length);
      const a = poly[e];
      const b = poly[(e + 1) % poly.length];
      const t = rand();
      const px = a[0] + (b[0] - a[0]) * t;
      const py = a[1] + (b[1] - a[1]) * t;
      const len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
      // outward normal for CCW polygon
      const nx = (b[1] - a[1]) / len;
      const ny = -(b[0] - a[0]) / len;
      const r = glassRange(rand, 0.035, 0.08);
      const inset = glassRange(rand, 0.25, 0.7) * r;
      bites.push([px + nx * (r - inset), py + ny * (r - inset), r]);
    }

    // Conchoidal flake scars on the top face, anchored on the edge.
    const chipList = [];
    for (let i = 0; i < chips; i += 1) {
      const e = Math.floor(rand() * poly.length);
      const a = poly[e];
      const b = poly[(e + 1) % poly.length];
      const t = rand();
      chipList.push([
        a[0] + (b[0] - a[0]) * t,
        a[1] + (b[1] - a[1]) * t,
        glassRange(rand, 0.06, 0.13),
        glassRange(rand, 0.35, 0.7),
      ]);
    }

    return { poly, bites, chips: chipList, extent: [(maxX - minX) * s, (maxY - minY) * s] };
  }

  // Signed distance to a simple polygon (negative inside). After Inigo Quilez.
  function glassSdPolygon(poly, x, y) {
    let d = (x - poly[0][0]) ** 2 + (y - poly[0][1]) ** 2;
    let sign = 1;
    for (let i = 0, j = poly.length - 1; i < poly.length; j = i, i += 1) {
      const vi = poly[i];
      const vj = poly[j];
      const ex = vj[0] - vi[0];
      const ey = vj[1] - vi[1];
      const wx = x - vi[0];
      const wy = y - vi[1];
      const t = Math.min(1, Math.max(0, (wx * ex + wy * ey) / (ex * ex + ey * ey)));
      const bx = wx - ex * t;
      const by = wy - ey * t;
      d = Math.min(d, bx * bx + by * by);
      const c1 = y >= vi[1];
      const c2 = y < vj[1];
      const c3 = ex * wy > ey * wx;
      if ((c1 && c2 && c3) || (!c1 && !c2 && !c3)) sign = -sign;
    }
    return sign * Math.sqrt(d);
  }

  // ---- relief.js ---------------------------------------------------------

  function glassHash2(ix, iy, seed) {
    let h = Math.imul(ix, 374761393) ^ Math.imul(iy, 668265263) ^ Math.imul(seed, 2246822519);
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  }

  function glassValueNoise(x, y, seed = 0) {
    const ix = Math.floor(x);
    const iy = Math.floor(y);
    const fx = x - ix;
    const fy = y - iy;
    const ux = fx * fx * (3 - 2 * fx);
    const uy = fy * fy * (3 - 2 * fy);
    const a = glassHash2(ix, iy, seed);
    const b = glassHash2(ix + 1, iy, seed);
    const c = glassHash2(ix, iy + 1, seed);
    const d = glassHash2(ix + 1, iy + 1, seed);
    return (a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy) * 2 - 1;
  }

  function glassFbm(x, y, seed = 0, octaves = 4) {
    let sum = 0;
    let amp = 0.5;
    let f = 1;
    for (let i = 0; i < octaves; i += 1) {
      sum += amp * glassValueNoise(x * f, y * f, seed + i * 17);
      f *= 2.03;
      amp *= 0.5;
    }
    return sum;
  }

  // Rounded rib: a half-cylinder occupying `duty` of each period.
  function glassRib(t, duty) {
    const f = t - Math.floor(t);
    const q = (f - 0.5) / (duty / 2);
    return Math.abs(q) >= 1 ? 0 : Math.sqrt(1 - q * q);
  }

  function glassRotate(x, y, a) {
    const c = Math.cos(a);
    const s = Math.sin(a);
    return [x * c - y * s, x * s + y * c];
  }

  // Each factory returns { fn(x, y) -> height, amp (fraction of thickness), fine }
  const GLASS_PATTERNS = {
    // 横纹: raised rounded ridges, like the ribbed tiles in the photos.
    ribs(rand) {
      const s = glassRange(rand, 0.15, 0.22);
      const duty = glassRange(rand, 0.78, 0.92);
      const ang = glassRange(rand, -0.15, 0.15);
      const off = rand();
      return { amp: glassRange(rand, 0.28, 0.4), fn: (x, y) => glassRib(glassRotate(x, y, ang)[1] / s + off, duty) * 2 - 1 };
    },
    // Wide flat-topped ridges with narrow grooves.
    ribsWide(rand) {
      const s = glassRange(rand, 0.24, 0.32);
      const ang = glassRange(rand, -0.1, 0.1) + Math.PI / 2;
      return {
        amp: 0.3,
        fn: (x, y) => {
          const r = glassRib(glassRotate(x, y, ang)[1] / s, 0.94);
          return Math.min(1, r * 1.8) * 2 - 1;
        },
      };
    },
    // Fine reeded lines.
    reeded(rand) {
      const s = glassRange(rand, 0.06, 0.075);
      const ang = glassRange(rand, -0.2, 0.2);
      return { amp: 0.14, fine: true, fn: (x, y) => glassRib(glassRotate(x, y, ang)[1] / s, 0.9) * 2 - 1 };
    },
    // Ridges of uneven width and spacing.
    ribsUneven(rand) {
      const edges = [-0.9];
      while (edges[edges.length - 1] < 0.9) edges.push(edges[edges.length - 1] + glassRange(rand, 0.06, 0.24));
      const ang = glassRange(rand, -0.25, 0.25);
      return {
        amp: 0.3,
        fn: (x, y) => {
          const v = glassRotate(x, y, ang)[1];
          for (let i = 0; i < edges.length - 1; i += 1) {
            if (v < edges[i + 1]) {
              const q = ((v - edges[i]) / (edges[i + 1] - edges[i]) - 0.5) / 0.44;
              return Math.abs(q) >= 1 ? -1 : Math.sqrt(1 - q * q) * 2 - 1;
            }
          }
          return -1;
        },
      };
    },
    diagonal(rand) {
      const s = glassRange(rand, 0.11, 0.16);
      const ang = (rand() < 0.5 ? 1 : -1) * glassRange(rand, 0.6, 0.9);
      return { amp: 0.26, fn: (x, y) => glassRib(glassRotate(x, y, ang)[1] / s, 0.8) * 2 - 1 };
    },
    // Wavy ridges.
    wavy(rand) {
      const s = glassRange(rand, 0.12, 0.17);
      const f = glassRange(rand, 5, 9);
      const a = glassRange(rand, 0.03, 0.06);
      const ph = rand() * 6.28;
      return {
        amp: 0.28,
        fn: (x, y) => glassRib((y + a * Math.sin(x * f + ph) + a * 0.4 * Math.sin(x * f * 2.3)) / s, 0.82) * 2 - 1,
      };
    },
    // 网格: pillow grid.
    pillowGrid(rand) {
      const s = glassRange(rand, 0.17, 0.26);
      const ang = glassRange(rand, -0.1, 0.1);
      const ox = rand();
      const oy = rand();
      return {
        amp: 0.32,
        fn: (x, y) => {
          const [u, v] = glassRotate(x, y, ang);
          const p = Math.min(glassRib(u / s + ox, 0.84), glassRib(v / s + oy, 0.84));
          return Math.min(1, p * 1.7) * 2 - 1;
        },
      };
    },
    // Rectangular pillows, rows offset like brickwork.
    brick(rand) {
      const sy = glassRange(rand, 0.14, 0.2);
      const sx = sy * glassRange(rand, 1.6, 2.2);
      return {
        amp: 0.3,
        fn: (x, y) => {
          const row = Math.floor(y / sy);
          const u = x / sx + (row % 2 === 0 ? 0 : 0.5);
          const p = Math.min(glassRib(u, 0.9), glassRib(y / sy, 0.84));
          return Math.min(1, p * 1.7) * 2 - 1;
        },
      };
    },
    // Square grid of shallow round dimples.
    dimples(rand) {
      const s = glassRange(rand, 0.14, 0.2);
      const r = s * glassRange(rand, 0.3, 0.4);
      const ang = glassRange(rand, -0.3, 0.3);
      return {
        amp: 0.3,
        fn: (x, y) => {
          const [u, v] = glassRotate(x, y, ang);
          const fx = u / s - Math.round(u / s);
          const fy = v / s - Math.round(v / s);
          const d = Math.hypot(fx, fy) * s;
          return d >= r ? 0.6 : 0.6 - 1.6 * Math.sqrt(1 - (d / r) ** 2);
        },
      };
    },
    // Two sets of fine ridges crossing.
    crosshatch(rand) {
      const s = glassRange(rand, 0.09, 0.12);
      const a = glassRange(rand, 0.5, 0.9);
      return {
        amp: 0.2,
        fine: true,
        fn: (x, y) => {
          const r1 = glassRib(glassRotate(x, y, a)[1] / s, 0.6);
          const r2 = glassRib(glassRotate(x, y, -a)[1] / s, 0.6);
          return Math.max(r1, r2) * 2 - 1;
        },
      };
    },
    // Broad ripples, arcs of a centre well off the piece, gently warped.
    ripples(rand) {
      const t = rand() * Math.PI * 2;
      const R = glassRange(rand, 0.7, 1.3);
      const cx = Math.cos(t) * R;
      const cy = Math.sin(t) * R;
      const s = glassRange(rand, 0.1, 0.15);
      const seed = Math.floor(rand() * 999);
      return {
        amp: 0.24,
        fn: (x, y) => {
          const d = Math.hypot(x - cx, y - cy) + glassFbm(x * 3, y * 3, seed, 2) * 0.05;
          return Math.sin((d / s) * Math.PI * 2);
        },
      };
    },
    // Hammered: shallow overlapping dents from a cellular field.
    hammered(rand) {
      const s = glassRange(rand, 0.09, 0.13);
      const seed = Math.floor(rand() * 9999);
      return {
        amp: 0.4,
        fn: (x, y) => {
          const gx = Math.floor(x / s);
          const gy = Math.floor(y / s);
          let f1 = 9;
          for (let j = -1; j <= 1; j += 1) {
            for (let i = -1; i <= 1; i += 1) {
              const px = (gx + i + glassHash2(gx + i, gy + j, seed)) * s;
              const py = (gy + j + glassHash2(gx + i, gy + j, seed + 7)) * s;
              f1 = Math.min(f1, Math.hypot(x - px, y - py));
            }
          }
          return Math.min(1, (f1 / s) * 1.6) ** 1.5 * 2 - 1;
        },
      };
    },
    // Soft melted undulation; close to smooth.
    undulating(rand) {
      const seed = Math.floor(rand() * 9999);
      return { amp: 0.16, fn: (x, y) => glassFbm(x * 2.6, y * 2.6, seed, 3) * 1.6 };
    },
    // Broad concave flutes.
    flutes(rand) {
      const s = glassRange(rand, 0.2, 0.28);
      const ang = glassRange(rand, -0.2, 0.2) + Math.PI / 2;
      return { amp: 0.24, fn: (x, y) => 1 - 2 * glassRib(glassRotate(x, y, ang)[1] / s, 0.96) };
    },
    smooth() {
      return { amp: 0, fn: () => 0 };
    },
  };

  function glassMakePattern(kind, seed) {
    return GLASS_PATTERNS[kind](glassMulberry32(seed));
  }

  // ---- geometry.js -------------------------------------------------------

  function glassSdfFor(outline) {
    const { poly, bites } = outline;
    return (x, y) => {
      let d = glassSdPolygon(poly, x, y);
      for (const [bx, by, br] of bites) d = Math.max(d, br - Math.hypot(x - bx, y - by));
      return d;
    };
  }

  // One closed solid per piece, built as two height fields (top and bottom)
  // that meet on the outline. The outline comes from a signed distance field,
  // so nipper bites, broken edges and soft corners are all exact. The top
  // carries real relief, so ridges and grids catch the light.
  function glassBuildPieceGeometry({ outline, pattern, thickness, edgeRadius, resolution, seed }) {
    const sdf = glassSdfFor(outline);
    const [ex, ey] = outline.extent;
    const cell = Math.max(ex, ey) / resolution;
    const pad = cell * 2;
    const x0 = -ex / 2 - pad;
    const y0 = -ey / 2 - pad;
    const nx = Math.ceil((ex + pad * 2) / cell) + 1;
    const ny = Math.ceil((ey + pad * 2) / cell) + 1;
    const count = nx * ny;

    const px = new Float32Array(count);
    const py = new Float32Array(count);
    const dist = new Float32Array(count);
    for (let j = 0; j < ny; j += 1) {
      for (let i = 0; i < nx; i += 1) {
        const k = j * nx + i;
        px[k] = x0 + i * cell;
        py[k] = y0 + j * cell;
        dist[k] = sdf(px[k], py[k]);
      }
    }

    const active = new Uint8Array((nx - 1) * (ny - 1));
    const used = new Uint8Array(count);
    for (let j = 0; j < ny - 1; j += 1) {
      for (let i = 0; i < nx - 1; i += 1) {
        const a = j * nx + i;
        const ids = [a, a + 1, a + nx, a + nx + 1];
        if (ids.some((k) => dist[k] < 0)) {
          active[j * (nx - 1) + i] = 1;
          for (const k of ids) used[k] = 1;
        }
      }
    }

    // Pull outside vertices of edge cells onto the outline.
    const eps = cell * 0.25;
    for (let k = 0; k < count; k += 1) {
      if (!used[k] || dist[k] < 0) continue;
      let x = px[k];
      let y = py[k];
      for (let it = 0; it < 4; it += 1) {
        const d = sdf(x, y);
        if (Math.abs(d) < 1e-5) break;
        const gx = (sdf(x + eps, y) - sdf(x - eps, y)) / (2 * eps);
        const gy = (sdf(x, y + eps) - sdf(x, y - eps)) / (2 * eps);
        const g = Math.hypot(gx, gy) || 1;
        x -= (gx / g) * d;
        y -= (gy / g) * d;
      }
      px[k] = x;
      py[k] = y;
      dist[k] = 0;
    }

    const H = thickness / 2;
    const r = edgeRadius;
    const amp = pattern.amp * thickness * 0.4;
    const chips = outline.chips;

    const remap = new Int32Array(count).fill(-1);
    let n = 0;
    for (let k = 0; k < count; k += 1) if (used[k]) remap[k] = n++;

    const pos = new Float32Array(n * 2 * 3);
    const uv = new Float32Array(n * 2 * 2);
    const span = Math.max(ex, ey);
    for (let k = 0; k < count; k += 1) {
      const v = remap[k];
      if (v < 0) continue;
      const x = px[k];
      const y = py[k];
      const e = Math.max(0, -dist[k]);
      const q = e >= r ? 0 : 1 - e / r;
      // Squared-off rounded edge: near-vertical sides, flat top, soft arris.
      const prof = Math.max(0, 1 - q ** GLASS_EDGE_POWER) ** (1 / GLASS_EDGE_POWER);
      const fade = THREE.MathUtils.smoothstep(e, 0, r * 1.25);
      let top = H * prof + amp * pattern.fn(x, y) * fade;
      for (const [cx, cy, cr, depth] of chips) {
        const dd = Math.hypot(x - cx, y - cy) / cr;
        if (dd < 1) top -= depth * thickness * (1 - dd * dd) ** 1.5 * prof;
      }
      const bottom = -H * prof + thickness * 0.025 * glassFbm(x * 3, y * 3, seed, 2) * prof;
      top = Math.max(top, bottom + thickness * 0.35 * prof);

      pos.set([x, y, top], v * 3);
      pos.set([x, y, bottom], (v + n) * 3);
      const u = (x + span / 2) / span;
      const w = (y + span / 2) / span;
      uv.set([u, w], v * 2);
      uv.set([u, w], (v + n) * 2);
    }

    const index = [];
    const tri = (a, b, c) => {
      if (dist[a] >= 0 && dist[b] >= 0 && dist[c] >= 0) return;
      index.push(remap[a], remap[b], remap[c]);
      index.push(remap[a] + n, remap[c] + n, remap[b] + n);
    };
    for (let j = 0; j < ny - 1; j += 1) {
      for (let i = 0; i < nx - 1; i += 1) {
        if (!active[j * (nx - 1) + i]) continue;
        const a = j * nx + i;
        const b = a + 1;
        const c = a + nx;
        const d = c + 1;
        if ((i + j) % 2 === 0) {
          tri(a, b, d);
          tri(a, d, c);
        } else {
          tri(a, b, c);
          tri(b, d, c);
        }
      }
    }

    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geometry.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    geometry.setIndex(index);
    geometry.computeVertexNormals();
    geometry.computeBoundingSphere();
    geometry.computeBoundingBox();
    return geometry;
  }

  // ---- materials.js ------------------------------------------------------

  // Procedural maps. All abstract: flecks, streaks, shimmer bands.
  function glassDataTexture(size, fill, { srgb = false } = {}) {
    const data = new Uint8Array(size * size * 4);
    for (let j = 0; j < size; j += 1) {
      for (let i = 0; i < size; i += 1) {
        const o = (j * size + i) * 4;
        const [r, g, b, a] = fill(i / size, j / size, i, j);
        data[o] = r;
        data[o + 1] = g;
        data[o + 2] = b;
        data[o + 3] = a ?? 255;
      }
    }
    const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    if (srgb) tex.colorSpace = THREE.SRGBColorSpace;
    tex.needsUpdate = true;
    return tex;
  }

  // Aventurine / glitter glass: sparse flecks that are metallic and glossy in
  // a body that is not. Returns a colour map (body colour, flecks lighter) and
  // a G = roughness, B = metalness map. No mipmaps so flecks keep their glint.
  function glassFleckMaps(seed, density, baseRough, bodyColor, fleckColor) {
    const rand = glassMulberry32(seed);
    const size = 192;
    const flecks = new Uint8Array(size * size);
    const n = Math.floor(size * size * density * 0.35);
    for (let k = 0; k < n; k += 1) {
      const i = Math.floor(rand() * size);
      const j = Math.floor(rand() * size);
      const s = rand() < 0.35 ? 2 : 1;
      for (let dj = 0; dj < s; dj += 1) for (let di = 0; di < s; di += 1) flecks[((j + dj) % size) * size + ((i + di) % size)] = 1;
    }
    const body = new THREE.Color(bodyColor).convertLinearToSRGB();
    const fleck = new THREE.Color(fleckColor).convertLinearToSRGB();
    const color = glassDataTexture(
      size,
      (u, v, i, j) => {
        const c = flecks[j * size + i] ? fleck : body;
        return [c.r * 255, c.g * 255, c.b * 255];
      },
      { srgb: true },
    );
    const rm = glassDataTexture(size, (u, v, i, j) =>
      flecks[j * size + i] ? [0, 30, 255] : [0, Math.round(baseRough * 255), 0],
    );
    for (const tex of [color, rm]) {
      tex.generateMipmaps = false;
      tex.minFilter = THREE.LinearFilter;
      tex.magFilter = THREE.LinearFilter;
    }
    return { color, rm };
  }

  // Two or three glass colours drawn out in streaks, like cathedral glass.
  function glassStreakMap(seed, colors, angle) {
    const cols = colors.map((c) => new THREE.Color(c));
    const ca = Math.cos(angle);
    const sa = Math.sin(angle);
    const out = new THREE.Color();
    return glassDataTexture(
      192,
      (u, v) => {
        const x = u * ca - v * sa;
        const y = u * sa + v * ca;
        const t = THREE.MathUtils.clamp(
          0.5 + 0.9 * glassFbm(x * 1.6 + glassFbm(x * 2, y * 9, seed + 3, 2) * 0.4, y * 7, seed, 4),
          0,
          0.999,
        );
        const f = t * (cols.length - 1);
        const i0 = Math.floor(f);
        out.copy(cols[i0]).lerp(cols[Math.min(i0 + 1, cols.length - 1)], THREE.MathUtils.smoothstep(f - i0, 0.2, 0.8));
        const c = out.clone().convertLinearToSRGB();
        return [c.r * 255, c.g * 255, c.b * 255];
      },
      { srgb: true },
    );
  }

  // Shimmer bands for pearly glass: drives iridescence thickness (G channel).
  function glassShimmerMap(seed) {
    return glassDataTexture(128, (u, v) => {
      const g = 0.5 + 0.5 * Math.sin(v * 22 + glassValueNoise(u * 3, v * 6, seed) * 3.2);
      return [0, Math.round(g * 255), 0];
    });
  }

  const GLASS_LOOKS = {
    // Vitreous mosaic glass: semi-opaque, glossy, light scatters inside.
    milky: { transmission: 0.72, roughness: 0.14, attenuationDistance: 0.07 },
    dense: { transmission: 0.38, roughness: 0.18, attenuationDistance: 0.04 },
    clear: { transmission: 0.97, roughness: 0.03, attenuationDistance: 0.45 },
  };

  function glassMakeGlassMaterial(spec, seed, localThickness) {
    const look = GLASS_LOOKS[spec.body ?? 'milky'];
    const color = new THREE.Color(spec.color);
    const mat = new THREE.MeshPhysicalMaterial({
      color,
      metalness: 0,
      roughness: look.roughness,
      transmission: look.transmission,
      // Local units; three.js multiplies by the mesh scale.
      thickness: localThickness * 1.2,
      ior: 1.52,
      // Body colour already tints the transmitted light; keep the volume tint
      // light so the glass reads at its own colour rather than twice as deep.
      attenuationColor: color.clone().lerp(new THREE.Color(0xffffff), 0.55),
      attenuationDistance: look.attenuationDistance,
      clearcoat: 1,
      clearcoatRoughness: 0.02,
      specularIntensity: 1,
      envMapIntensity: 1,
    });

    if (spec.flecks) {
      const fleckColor = spec.fleckColor ?? color.clone().lerp(new THREE.Color(0xfff4dc), 0.7);
      const maps = glassFleckMaps(seed, spec.flecks, look.roughness, color, fleckColor);
      mat.color.set(0xffffff);
      mat.map = maps.color;
      mat.roughness = 1;
      mat.metalness = 1;
      mat.roughnessMap = maps.rm;
      mat.metalnessMap = maps.rm;
    }

    if (spec.streak) {
      mat.map = glassStreakMap(seed, spec.streak, spec.streakAngle ?? 0.3);
      mat.color.set(0xffffff);
      mat.attenuationColor.set(spec.streak[1]).lerp(new THREE.Color(0xffffff), 0.55);
    }

    if (spec.pearl) {
      mat.iridescence = 1;
      mat.iridescenceIOR = 1.45;
      mat.iridescenceThicknessMinimum = 180;
      mat.iridescenceThicknessMaximum = 620;
      mat.iridescenceThicknessMap = glassShimmerMap(seed);
      mat.sheen = 0.7;
      mat.sheenRoughness = 0.35;
      mat.sheenColor = new THREE.Color(spec.pearl);
    }

    return mat;
  }

  // ---- pieces.js ---------------------------------------------------------
  // The glass in the scene. `color` here is only a fallback: the colours on
  // screen come from the citrus palette below. shape: outline family;
  // pattern: relief on the top face. body: milky (vitreous, semi-opaque) |
  // dense (nearly opaque) | clear (cathedral). flecks: aventurine/glitter
  // density; pearl: shimmer tint; streak: marbled colours.
  const GLASS_PIECES = [
    { shape: 'tile', pattern: 'ribs', color: '#2c47c4', flecks: 0.05, size: 1.0, chips: 1 },
    { shape: 'shard', pattern: 'pillowGrid', color: '#1d9b97', flecks: 0.035, size: 1.05, nibble: 2 },
    { shape: 'sliver', pattern: 'reeded', color: '#e9df3f', size: 1.25, thick: 0.9 },
    { shape: 'trapezoid', pattern: 'smooth', color: '#d62b25', body: 'dense', size: 0.95, chips: 2 },
    { shape: 'pebble', pattern: 'hammered', color: '#64b6e8', size: 0.85 },
    { shape: 'wedge', pattern: 'undulating', color: '#f5c400', body: 'clear', streak: ['#ffe14a', '#f7b400', '#f08a12'], size: 1.15, nibble: 3 },
    { shape: 'strip', pattern: 'ribsUneven', color: '#f1e3c6', pearl: '#ffc6d2', size: 1.4 },
    { shape: 'snapped', pattern: 'brick', color: '#1e8a4c', flecks: 0.04, size: 1.0 },
    { shape: 'polygon', pattern: 'dimples', color: '#b8a3d9', size: 0.95, nibble: 1 },
    { shape: 'shard', pattern: 'wavy', color: '#f06a4f', size: 1.0, chips: 1 },
    { shape: 'tile', pattern: 'crosshatch', color: '#3b2416', body: 'dense', flecks: 0.08, fleckColor: '#e0a860', size: 0.95 },
    { shape: 'strip', pattern: 'diagonal', color: '#f3baa3', pearl: '#ffd9c2', size: 1.25 },
    { shape: 'pebble', pattern: 'undulating', color: '#c9862a', body: 'clear', size: 0.8, thick: 1.15 },
    { shape: 'wedge', pattern: 'ribs', color: '#f2f0e8', body: 'dense', size: 0.9 },
    { shape: 'trapezoid', pattern: 'ripples', color: '#dcc6a2', size: 1.05, nibble: 2 },
    { shape: 'sliver', pattern: 'smooth', color: '#f07a1a', body: 'clear', streak: ['#ffd23a', '#f58a18', '#e25a10'], streakAngle: 0.1, size: 1.3, thick: 0.85 },
    { shape: 'polygon', pattern: 'flutes', color: '#7b4a22', flecks: 0.07, fleckColor: '#f2c27a', size: 0.95, chips: 1 },
    { shape: 'snapped', pattern: 'ribsWide', color: '#f5d6cc', pearl: '#f7b8cf', size: 0.95 },
    { shape: 'shard', pattern: 'hammered', color: '#f4c000', body: 'clear', streak: ['#fff07a', '#f6c400', '#f3a100'], streakAngle: -0.4, size: 1.1 },
    { shape: 'tile', pattern: 'pillowGrid', color: '#d89a3b', flecks: 0.05, size: 0.9 },
    { shape: 'strip', pattern: 'reeded', color: '#3faf6c', size: 1.2, thick: 0.9 },
    { shape: 'pebble', pattern: 'dimples', color: '#f6f3ec', pearl: '#e9ddff', size: 0.85 },
    { shape: 'sliver', pattern: 'ribs', color: '#cf2f2a', size: 1.15, nibble: 2 },
    { shape: 'polygon', pattern: 'wavy', color: '#efe4cc', body: 'dense', size: 1.0 },
    { shape: 'wedge', pattern: 'brick', color: '#5aaee0', flecks: 0.04, size: 1.0, chips: 1 },
    { shape: 'trapezoid', pattern: 'ribsUneven', color: '#e9782c', size: 1.0, nibble: 1 },
  ];

  // ---- palettes.js: DEFAULT 'citrus' only --------------------------------
  // 柠檬奶油 / Citrus cream — Lemon, butter, apricot and pistachio on vanilla
  // cream, sunny but soft. One entry per piece in GLASS_PIECES order.
  // The light palettes are authored a quarter lighter than they read: the
  // glass body darkens and deepens a colour once light passes through it.
  // Roles by index: flecked 0 1 7 10 16 19 24 · pearly 6 11 17 21 ·
  // marbled 5 15 18 · clear 12 · dense 3 10 13 23.
  const GLASS_CITRUS = [
    { c: '#ecc685', fleck: '#fff5d6' },
    { c: '#cde0b3', fleck: '#fcffee' },
    '#f6e99b',
    '#f7be8f',
    '#dbe8a7',
    { c: '#f8e19e', streak: ['#fcf4d0', '#f8e19e', '#f5c780'] },
    { c: '#f8f1dd', pearl: '#ffe9d6' },
    { c: '#e2d38f', fleck: '#fffae2' },
    '#f8d0aa',
    '#f5b8a9',
    { c: '#d6b37d', fleck: '#ffecc4' },
    { c: '#f9f3e2', pearl: '#fff4ca' },
    '#f4db97',
    '#f8f4ea',
    '#f4ecd6',
    { c: '#f7ca8e', streak: ['#fcedc8', '#f7ca8e', '#f3b37f'] },
    { c: '#edd19b', fleck: '#fff7e0' },
    { c: '#faf2e4', pearl: '#ffe5d3' },
    { c: '#f5e8a9', streak: ['#fcf8db', '#f5e8a9', '#eed686'] },
    { c: '#e6ca8e', fleck: '#fff8e3' },
    '#cadd9e',
    { c: '#fbf6e9', pearl: '#ffeed0' },
    '#f6b38a',
    '#f3e9cf',
    { c: '#d6db9a', fleck: '#fcffe8' },
    '#f9dbab',
  ];

  // Merge a palette entry into a piece spec, touching colour only.
  function glassColorSpec(spec, entry) {
    const e = typeof entry === 'string' ? { c: entry } : entry;
    const out = { ...spec, color: e.c };
    if (spec.flecks) out.fleckColor = e.fleck ?? undefined;
    if (spec.pearl && e.pearl) out.pearl = e.pearl;
    if (spec.streak && e.streak) out.streak = e.streak;
    return out;
  }

  // ---- main.js: view basis, scatter, createPieces (static parts) --------

  function glassViewBasis() {
    const azimuth = (GLASS_CONFIG.viewU - 0.5) * Math.PI * 2;
    const forward = new THREE.Vector3(Math.cos(azimuth), 0, Math.sin(azimuth));
    const right = new THREE.Vector3().crossVectors(new THREE.Vector3(0, 1, 0), forward).normalize();
    const up = new THREE.Vector3().crossVectors(forward, right).normalize();
    return { forward, right, up };
  }

  // View-space cloud: u right, v up, w toward the camera. Pieces are scattered
  // through a volume with uneven gaps and never start touching.
  function glassScatter(pieces, rand) {
    const placed = [];
    const box = { u: 1.3, v: 0.78, w: 1.8 };
    const D = GLASS_CONFIG.distance;
    // Bigger pieces first so the small ones fill the gaps.
    const order = pieces.map((p, i) => i).sort((a, b) => pieces[b].bound - pieces[a].bound);
    const spots = new Array(pieces.length);
    for (const idx of order) {
      const piece = pieces[idx];
      let best = null;
      let bestScore = -Infinity;
      // Best candidate: keep the one farthest from everything, in 3D and on screen.
      for (let tries = 0; tries < 90; tries += 1) {
        const w = (rand() * 2 - 1) * box.w;
        const k = (D - w) / D; // shrink toward the centre as pieces come closer
        const c = [(rand() * 2 - 1) * box.u * k * 0.92, (rand() * 2 - 1) * box.v * k * 0.92, w];
        let gap3 = 2;
        let gap2 = 2;
        for (const p of placed) {
          const d3 = Math.hypot(c[0] - p.c[0], c[1] - p.c[1], c[2] - p.c[2]);
          gap3 = Math.min(gap3, d3 - (piece.bound + p.bound));
          const sa = D / (D - c[2]);
          const sb = D / (D - p.c[2]);
          const d2 = Math.hypot(c[0] * sa - p.c[0] * sb, c[1] * sa - p.c[1] * sb);
          gap2 = Math.min(gap2, d2 - (piece.bound * sa + p.bound * sb) * 0.8);
        }
        const score = Math.min(gap3 - 0.12, gap2 * 1.4);
        if (score > bestScore) {
          bestScore = score;
          best = c;
        }
      }
      placed.push({ c: best, bound: piece.bound });
      spots[idx] = best;
    }
    return spots;
  }

  function glassCreatePieces(rand) {
    const { forward, right, up } = glassViewBasis();
    const toCamera = forward.clone().negate();

    const pieces = GLASS_PIECES.map((spec, i) => {
      const seed = GLASS_CONFIG.seed * 1000 + i * 97;
      const prand = glassMulberry32(seed);
      const outline = glassMakeOutline(spec.shape, prand, { nibble: spec.nibble ?? 0, chips: spec.chips ?? 0 });
      const size = GLASS_CONFIG.tileSize * (spec.size ?? 1);
      const worldThickness = GLASS_CONFIG.thickness * (spec.thick ?? 1);
      const thickness = worldThickness / size;
      const pattern = glassMakePattern(spec.pattern, seed + 5);
      const geometry = glassBuildPieceGeometry({
        outline,
        pattern,
        thickness,
        edgeRadius: thickness * (spec.edge ?? 0.32),
        resolution: pattern.fine ? GLASS_CONFIG.fineResolution : GLASS_CONFIG.resolution,
        seed,
      });
      let bound = 0;
      for (const [x, y] of outline.poly) bound = Math.max(bound, Math.hypot(x, y));
      bound *= size;
      const material = glassMakeGlassMaterial(glassColorSpec(spec, GLASS_CITRUS[i]), seed, thickness);
      return { spec, seed, outline, geometry, material, size, thickness, bound };
    });

    const spots = glassScatter(pieces, rand);

    return pieces.map((p, i) => {
      const [u, v, w] = spots[i];
      const pos = new THREE.Vector3()
        .addScaledVector(right, u)
        .addScaledVector(up, v)
        .addScaledVector(forward, -w);

      // Face mostly toward the camera so the relief reads, but tilted.
      const tilt = THREE.MathUtils.lerp(0.25, 1.15, rand());
      const swing = rand() * Math.PI * 2;
      const axis = right.clone().multiplyScalar(Math.cos(swing)).addScaledVector(up, Math.sin(swing));
      const normal = toCamera.clone().applyAxisAngle(axis, tilt);
      if (rand() < 0.12) normal.negate(); // a few show their smooth backs
      const quat = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), normal);
      const spin = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), rand() * Math.PI * 2);
      quat.multiply(spin);

      return { ...p, pos, quat };
    });
  }

  // ---- entry -------------------------------------------------------------
  // Returns a THREE.Group with the 26 tiles in the standalone scene's local
  // coordinates (camera at distance 4.5 looking at the origin, viewU 0.332).
  const rand = glassMulberry32(GLASS_CONFIG.seed);
  const pieces = glassCreatePieces(rand);
  const group = new THREE.Group();
  for (const piece of pieces) {
    const mesh = new THREE.Mesh(piece.geometry, piece.material);
    mesh.scale.setScalar(piece.size);
    mesh.position.copy(piece.pos);
    mesh.quaternion.copy(piece.quat);
    group.add(mesh);
  }
  return group;
}

// ---- port-sand.js (ported static builder) ----
// port-sand.js — static space-sand builder (locked final, 2026-11-13).
// Baked from src/main.js of space-sand-scene. The live version is a
// position-based-dynamics simulation (~4k lumps, ~24k bonds, 1.6M GPU grain
// points). The simulation is NOT ported: the sim sleeps after 30 idle frames
// and the rest state equals the initial build, so a static snapshot is exact.
// What this file does, once, at load:
//   - builds the mound density field (heapDensity + DensityField, seed 23),
//   - builds the lumps + cohesive bonds (buildSand, spacing 0.062),
//   - places 100,000 independent grains on the bonds (grainKids = 1),
//   - computes the rest-state lump normals / AO (Sim.computeNormals at rest),
//   - bakes each grain's REST position p = mix(pa, pb, t) + aOff (stretch 1,
//     thin 1), its normal, its AO and its seed into one static THREE.Points.
// The grain fragment shader is verbatim from the source (irregular 4-7 sided
// shards, flat facets, pale albedo with quartz / warm-speck variation,
// quartz glints); only the bond/texture fetches are gone.
// Entry: buildSandModel(THREE) -> THREE.Group (standalone local coordinates).
// The host page must set uScale (drawing-buffer height + camera fov) via
// group.userData.sand.setScale(h, fovDeg), and may update the key/fill
// directions per frame via group.userData.sand.setDirs(keyDir, fillDir).
// No renderer / scene / camera / lights / controls are created here.

const SAND_CONFIG = {
  seed: 23,
  // Camera and lighting copied from the 水晶宝宝 scene.
  viewU: 0.332,
  fov: 42,
  distance: 4.5,
  lookY: 0.0,
  envIntensity: 1.12,
  keyIntensity: 2.2,
  fillIntensity: 0.95,
  exposure: 1,
  // Sand. `scale` sizes the whole heap; spacing and grains follow it.
  scale: 1, // AO step scale
  heap: { w: 0.72, h: 0.56, d: 0.7 }, // half extents of the mound
  heapLift: -0.05,
  fieldRes: 0.022,
  spacing: 0.062,
  grains: 100000, // STATIC PORT: was 400000 CPU grains x grainKids 4 = 1.6M
  grainKids: 1, // STATIC PORT: was 4; 100k independent grains is a solid
  // crumbly surface at kitchen-page viewing distance (~40-50k would cover
  // one opaque layer; 100k keeps margin).
  grainSize: 0.0095 * 1.14 * 0.74, // ~0.008
  sandColor: 0xf8f5f1, // 乳白 milky white
  tilt: 0.2, // tip toward the camera (radians)
  // Material behaviour (simulation only — kept for reference, unused here).
  elastic: 0.035,
  breakMin: 1.9,
  breakSpread: 4.5,
  damping: 7.5,
  grabRadius: 0.28,
};

const SAND_MAXB = 26; // bond slots per lump (kept for reference; Sim dropped)

function sandMulberry32(seed) {
  let a = seed >>> 0;
  return function rand() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function sandViewBasis() {
  const azimuth = (SAND_CONFIG.viewU - 0.5) * Math.PI * 2;
  const forward = new THREE.Vector3(Math.cos(azimuth), 0, Math.sin(azimuth));
  const right = new THREE.Vector3().crossVectors(new THREE.Vector3(0, 1, 0), forward).normalize();
  const up = new THREE.Vector3().crossVectors(forward, right).normalize();
  return { forward, right, up };
}

// ---------------------------------------------------------------- shape

// No spheres. The heap is a noise density field, sampled once into a grid:
//  - a squat mound (wider than tall, about as deep as wide), warped so the
//    outline is lopsided;
//  - two scales of cellular-noise cracks that break it into clumps of very
//    different sizes with ragged, torn faces;
//  - fbm fluff that grows toward the outside, so the rim erodes into torn
//    fragments and loose crumbs.
// The mound is tipped toward the camera, as if seen a little from above.

function sandHashI(i, j, k, s) {
  let h = Math.imul(i, 374761393) ^ Math.imul(j, 668265263) ^ Math.imul(k, 1440662683) ^ Math.imul(s, 2246822519);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}

function sandVnoise(x, y, z, s = 0) {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const iz = Math.floor(z);
  let fx = x - ix;
  let fy = y - iy;
  let fz = z - iz;
  fx = fx * fx * (3 - 2 * fx);
  fy = fy * fy * (3 - 2 * fy);
  fz = fz * fz * (3 - 2 * fz);
  const c000 = sandHashI(ix, iy, iz, s);
  const c100 = sandHashI(ix + 1, iy, iz, s);
  const c010 = sandHashI(ix, iy + 1, iz, s);
  const c110 = sandHashI(ix + 1, iy + 1, iz, s);
  const c001 = sandHashI(ix, iy, iz + 1, s);
  const c101 = sandHashI(ix + 1, iy, iz + 1, s);
  const c011 = sandHashI(ix, iy + 1, iz + 1, s);
  const c111 = sandHashI(ix + 1, iy + 1, iz + 1, s);
  const x00 = c000 + (c100 - c000) * fx;
  const x10 = c010 + (c110 - c010) * fx;
  const x01 = c001 + (c101 - c001) * fx;
  const x11 = c011 + (c111 - c011) * fx;
  const y0 = x00 + (x10 - x00) * fy;
  const y1 = x01 + (x11 - x01) * fy;
  return (y0 + (y1 - y0) * fz) * 2 - 1;
}

function sandFbm(x, y, z, oct, s = 0) {
  let sum = 0;
  let amp = 0.5;
  let norm = 0;
  for (let o = 0; o < oct; o += 1) {
    sum += sandVnoise(x, y, z, s + o * 17) * amp;
    norm += amp;
    x = x * 2.03 + 11.1;
    y = y * 2.03 - 7.3;
    z = z * 2.03 + 3.7;
    amp *= 0.5;
  }
  return sum / norm;
}

// Cellular noise: distance to nearest and second-nearest feature point.
function sandWorley(x, y, z, s) {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const iz = Math.floor(z);
  let f1 = 9;
  let f2 = 9;
  for (let dx = -1; dx <= 1; dx += 1)
    for (let dy = -1; dy <= 1; dy += 1)
      for (let dz = -1; dz <= 1; dz += 1) {
        const cx = ix + dx;
        const cy = iy + dy;
        const cz = iz + dz;
        const px = cx + sandHashI(cx, cy, cz, s);
        const py = cy + sandHashI(cx, cy, cz, s + 1);
        const pz = cz + sandHashI(cx, cy, cz, s + 2);
        const d = Math.hypot(px - x, py - y, pz - z);
        if (d < f1) {
          f2 = f1;
          f1 = d;
        } else if (d < f2) f2 = d;
      }
  return [f1, f2];
}

const sandSmooth = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

// Density in the heap's own frame (x right, y up, z depth). > 0 is sand.
function sandHeapDensity(x, y, z, seed) {
  // Lopsided warp.
  const wx = sandFbm(x * 1.4, y * 1.4, z * 1.4, 3, seed + 1) * 0.22;
  const wy = sandFbm(x * 1.4 + 5.2, y * 1.4, z * 1.4, 3, seed + 2) * 0.12;
  const wz = sandFbm(x * 1.4, y * 1.4 + 9.1, z * 1.4, 3, seed + 3) * 0.22;
  const qx = x + wx;
  const qy = y + wy;
  const qz = z + wz;
  const H = SAND_CONFIG.heap;
  // Squat mound: round on top, slumped wider at the base, rounded under.
  const yy = (qy + H.h * 0.35) / H.h;
  const spread = 1 + 0.55 * sandSmooth(0.7, -0.5, yy);
  const e = Math.hypot(qx / (H.w * spread), yy, qz / (H.d * spread));
  let dens = (1 - e) * 1.6;
  // Sits on something: flat, slightly ragged underside.
  dens = Math.min(dens, (qy + H.h * 0.55) * 4.0);
  // Big clumps, then small ones: cellular cracks between them. The cell
  // lookups are warped hard so the cracks wander instead of running straight.
  const cw = 0.45;
  const cx = qx + sandFbm(qx * 4, qy * 4, qz * 4, 2, seed + 50) * cw * 0.32;
  const cy = qy + sandFbm(qx * 4 + 3, qy * 4, qz * 4, 2, seed + 51) * cw * 0.32;
  const cz = qz + sandFbm(qx * 4, qy * 4 + 7, qz * 4, 2, seed + 52) * cw * 0.32;
  const [a1, a2] = sandWorley(cx * 3.4, cy * 3.4, cz * 3.4, seed + 10);
  const [b1, b2] = sandWorley(cx * 8 + 3, cy * 8, cz * 8, seed + 20);
  const crackBig = sandSmooth(0.0, 0.35, a2 - a1);
  const crackSmall = sandSmooth(0.0, 0.25, b2 - b1);
  // Erosion grows toward the rim: deep gaps, torn fragments, crumbs.
  const rim = sandSmooth(0.55, 0.0, 1 - e);
  dens += (crackBig - 0.8) * (0.36 + 0.6 * rim);
  dens += (crackSmall - 0.7) * (0.08 + 0.22 * rim);
  // Each clump is a soft, uneven mound, not a dome.
  dens += (0.45 - a1) * 0.2;
  dens += (0.42 - b1) * 0.1;
  dens += sandFbm(qx * 5, qy * 5, qz * 5, 2, seed + 40) * 0.14;
  dens += sandFbm(qx * 12, qy * 12, qz * 12, 3, seed + 30) * (0.07 + 0.2 * rim);
  return dens;
}

class SandDensityField {
  constructor(seed) {
    const H = SAND_CONFIG.heap;
    const R = Math.max(H.w, H.d) * 1.5;
    this.min = [-R, -H.h * 1.15, -R];
    this.max = [R, H.h * 1.15, R];
    const res = SAND_CONFIG.fieldRes;
    this.res = res;
    this.nx = Math.ceil((this.max[0] - this.min[0]) / res) + 1;
    this.ny = Math.ceil((this.max[1] - this.min[1]) / res) + 1;
    this.nz = Math.ceil((this.max[2] - this.min[2]) / res) + 1;
    this.d = new Float32Array(this.nx * this.ny * this.nz);

    // World <- heap: tip toward the camera, turn a little, then place.
    const { forward, right, up } = sandViewBasis();
    const toCam = forward.clone().negate();
    const m = new THREE.Matrix4().makeBasis(right, up, toCam);
    const tip = new THREE.Matrix4().makeRotationX(SAND_CONFIG.tilt);
    const turn = new THREE.Matrix4().makeRotationY(0.5);
    this.toWorld = new THREE.Matrix4().multiplyMatrices(m, tip).multiply(turn);
    this.toLocal = this.toWorld.clone().invert();
    this.offset = new THREE.Vector3().addScaledVector(up, SAND_CONFIG.heapLift);

    // World-space bounds of the rotated heap box.
    const corners = [];
    for (const sx of [-1, 1]) for (const sy of [-1, 1]) for (const sz of [-1, 1])
      corners.push(new THREE.Vector3(sx * R, sy * H.h * 1.15, sz * R).applyMatrix4(this.toWorld).add(this.offset));
    this.wmin = [0, 1, 2].map((i) => Math.min(...corners.map((c) => c.getComponent(i))));
    this.wmax = [0, 1, 2].map((i) => Math.max(...corners.map((c) => c.getComponent(i))));

    let k = 0;
    for (let iz = 0; iz < this.nz; iz += 1)
      for (let iy = 0; iy < this.ny; iy += 1)
        for (let ix = 0; ix < this.nx; ix += 1) {
          const x = this.min[0] + ix * res;
          const y = this.min[1] + iy * res;
          const z = this.min[2] + iz * res;
          // Cheap reject far outside the mound.
          const e = Math.hypot(x / (H.w * 1.5), (y + H.h * 0.35) / (H.h * 1.25), z / (H.d * 1.5));
          this.d[k++] = e > 1.25 ? -1 : sandHeapDensity(x, y, z, SAND_CONFIG.seed);
        }
    this._v = new THREE.Vector3();

    // Voxels the surface passes through: grains are sampled in these.
    const surf = [];
    const { nx, ny, nz, d } = this;
    for (let iz = 0; iz < nz - 1; iz += 1)
      for (let iy = 0; iy < ny - 1; iy += 1)
        for (let ix = 0; ix < nx - 1; ix += 1) {
          let lo = Infinity;
          let hi = -Infinity;
          for (let c = 0; c < 8; c += 1) {
            const v = d[ix + (c & 1) + nx * (iy + ((c >> 1) & 1) + ny * (iz + (c >> 2)))];
            if (v < lo) lo = v;
            if (v > hi) hi = v;
          }
          if (hi > -0.06 && lo < 0.08) surf.push(ix, iy, iz);
        }
    this.surf = new Int32Array(surf);
  }

  // A random world point inside a random surface voxel.
  sampleSurface(rand, out) {
    const k = Math.floor(rand() * (this.surf.length / 3)) * 3;
    const x = this.min[0] + (this.surf[k] + rand()) * this.res;
    const y = this.min[1] + (this.surf[k + 1] + rand()) * this.res;
    const z = this.min[2] + (this.surf[k + 2] + rand()) * this.res;
    return out.set(x, y, z).applyMatrix4(this.toWorld).add(this.offset);
  }

  local(x, y, z) {
    return this._v.set(x, y, z).sub(this.offset).applyMatrix4(this.toLocal);
  }

  // Trilinear density at a heap-local point.
  at(x, y, z) {
    const fx = (x - this.min[0]) / this.res;
    const fy = (y - this.min[1]) / this.res;
    const fz = (z - this.min[2]) / this.res;
    if (fx < 0 || fy < 0 || fz < 0 || fx >= this.nx - 1 || fy >= this.ny - 1 || fz >= this.nz - 1) return -1;
    const ix = Math.floor(fx);
    const iy = Math.floor(fy);
    const iz = Math.floor(fz);
    const tx = fx - ix;
    const ty = fy - iy;
    const tz = fz - iz;
    const { nx, ny, d } = this;
    const i0 = ix + nx * (iy + ny * iz);
    const sx = 1;
    const sy = nx;
    const sz = nx * ny;
    const c00 = d[i0] + (d[i0 + sx] - d[i0]) * tx;
    const c10 = d[i0 + sy] + (d[i0 + sy + sx] - d[i0 + sy]) * tx;
    const c01 = d[i0 + sz] + (d[i0 + sz + sx] - d[i0 + sz]) * tx;
    const c11 = d[i0 + sz + sy] + (d[i0 + sz + sy + sx] - d[i0 + sz + sy]) * tx;
    const c0 = c00 + (c10 - c00) * ty;
    const c1 = c01 + (c11 - c01) * ty;
    return c0 + (c1 - c0) * tz;
  }

  // Approximate signed distance (positive outside) at a world point.
  sdf(x, y, z) {
    const p = this.local(x, y, z);
    const v = this.at(p.x, p.y, p.z);
    if (v < -0.15) return 0.08; // well outside
    if (v > 0.35) return -0.1; // well inside
    const e = this.res * 0.5;
    const gx = this.at(p.x + e, p.y, p.z) - this.at(p.x - e, p.y, p.z);
    const gy = this.at(p.x, p.y + e, p.z) - this.at(p.x, p.y - e, p.z);
    const gz = this.at(p.x, p.y, p.z + e) - this.at(p.x, p.y, p.z - e);
    const g = Math.hypot(gx, gy, gz) / (2 * e);
    return -v / Math.max(g, 0.8);
  }
}

// ------------------------------------------------------------ spatial hash

const SAND_HASH_SIZE = 1 << 15;
const SAND_HASH_MASK = SAND_HASH_SIZE - 1;

class SandGrid {
  constructor(cell, capacity) {
    this.cell = cell;
    this.inv = 1 / cell;
    this.start = new Int32Array(SAND_HASH_SIZE + 1);
    this.items = new Int32Array(capacity);
    this.cellOf = new Int32Array(capacity);
  }

  static hash(cx, cy, cz) {
    return (Math.imul(cx, 73856093) ^ Math.imul(cy, 19349663) ^ Math.imul(cz, 83492791)) & SAND_HASH_MASK;
  }

  build(pos, n) {
    const { start, items, cellOf, inv } = this;
    start.fill(0);
    for (let i = 0; i < n; i += 1) {
      const h = SandGrid.hash(
        Math.floor(pos[i * 3] * inv),
        Math.floor(pos[i * 3 + 1] * inv),
        Math.floor(pos[i * 3 + 2] * inv),
      );
      cellOf[i] = h;
      start[h + 1] += 1;
    }
    for (let h = 0; h < SAND_HASH_SIZE; h += 1) start[h + 1] += start[h];
    const fill = this.fill || (this.fill = new Int32Array(SAND_HASH_SIZE));
    fill.set(start.subarray(0, SAND_HASH_SIZE));
    for (let i = 0; i < n; i += 1) items[fill[cellOf[i]]++] = i;
  }
}

// --------------------------------------------------------------- the sand

function sandBuildSand(rand) {
  const field = new SandDensityField(SAND_CONFIG.seed);
  const s = SAND_CONFIG.spacing;
  const min = field.wmin;
  const max = field.wmax;

  // Simulation lumps on a jittered lattice inside the shape.
  const pts = [];
  for (let x = min[0]; x <= max[0]; x += s)
    for (let y = min[1]; y <= max[1]; y += s)
      for (let z = min[2]; z <= max[2]; z += s) {
        const px = x + (rand() - 0.5) * s * 0.35;
        const py = y + (rand() - 0.5) * s * 0.35;
        const pz = z + (rand() - 0.5) * s * 0.35;
        if (field.sdf(px, py, pz) < -s * 0.1) pts.push(px, py, pz);
      }
  const n = pts.length / 3;
  const pos = new Float32Array(pts);

  // Bonds between near neighbours.
  const grid = new SandGrid(s * 1.6, n);
  grid.build(pos, n);
  const bondCap = n * 14;
  const bA = new Int32Array(bondCap);
  const bB = new Int32Array(bondCap);
  const rest0 = new Float32Array(bondCap);
  const brk = new Float32Array(bondCap);
  let nb = 0;
  const adjCount = new Int32Array(n);
  const reach = s * 1.55;
  for (let i = 0; i < n; i += 1) {
    const cx = Math.floor(pos[i * 3] * grid.inv);
    const cy = Math.floor(pos[i * 3 + 1] * grid.inv);
    const cz = Math.floor(pos[i * 3 + 2] * grid.inv);
    for (let dx = -1; dx <= 1; dx += 1)
      for (let dy = -1; dy <= 1; dy += 1)
        for (let dz = -1; dz <= 1; dz += 1) {
          const h = SandGrid.hash(cx + dx, cy + dy, cz + dz);
          for (let k = grid.start[h]; k < grid.start[h + 1]; k += 1) {
            const j = grid.items[k];
            if (j <= i) continue;
            const d = Math.hypot(pos[i * 3] - pos[j * 3], pos[i * 3 + 1] - pos[j * 3 + 1], pos[i * 3 + 2] - pos[j * 3 + 2]);
            if (d > reach || adjCount[i] >= 18 || adjCount[j] >= 18 || nb >= bondCap) continue;
            bA[nb] = i;
            bB[nb] = j;
            rest0[nb] = d;
            brk[nb] = SAND_CONFIG.breakMin + SAND_CONFIG.breakSpread * rand() ** 3;
            adjCount[i] += 1;
            adjCount[j] += 1;
            nb += 1;
          }
        }
  }

  // Grains: mostly in a thin shell under the surface, a few deeper, and a
  // fuzz of loose ones just outside it.
  const G = SAND_CONFIG.grains;
  const gBond = new Float32Array(G);
  const gAB = new Float32Array(G * 2);
  const gT = new Float32Array(G);
  const gOff = new Float32Array(G * 3);
  const gRest = new Float32Array(G);
  const gSeed = new Float32Array(G * 4);
  const gAO = new Float32Array(G);

  // Per-lump bond lists for attaching grains.
  const lumpBonds = Array.from({ length: n }, () => []);
  for (let b = 0; b < nb; b += 1) {
    lumpBonds[bA[b]].push(b);
    lumpBonds[bB[b]].push(b);
  }

  const _v = new THREE.Vector3();
  let g = 0;
  let guard = 0;
  while (g < G && guard < G * 12) {
    guard += 1;
    field.sampleSurface(rand, _v);
    const px = _v.x;
    const py = _v.y;
    const pz = _v.z;
    // Grain-scale crumble on top of the field.
    const sd = field.sdf(px, py, pz) + sandVnoise(px * 70, py * 70, pz * 70, 99) * 0.009 + sandVnoise(px * 160, py * 160, pz * 160, 98) * 0.005;
    if (sd > 0.02) continue;
    const loose = sd > 0;
    if (loose && rand() > 0.38 * (1 - sd / 0.02)) continue;
    if (sd < -0.03 && rand() > 0.05) continue;

    // Nearest lump.
    const cx = Math.floor(px * grid.inv);
    const cy = Math.floor(py * grid.inv);
    const cz = Math.floor(pz * grid.inv);
    let best = -1;
    let bestD = Infinity;
    for (let r = 1; r <= 2 && best < 0; r += 1)
      for (let dx = -r; dx <= r; dx += 1)
        for (let dy = -r; dy <= r; dy += 1)
          for (let dz = -r; dz <= r; dz += 1) {
            const h = SandGrid.hash(cx + dx, cy + dy, cz + dz);
            for (let k = grid.start[h]; k < grid.start[h + 1]; k += 1) {
              const j = grid.items[k];
              const d = (px - pos[j * 3]) ** 2 + (py - pos[j * 3 + 1]) ** 2 + (pz - pos[j * 3 + 2]) ** 2;
              if (d < bestD) {
                bestD = d;
                best = j;
              }
            }
          }
    if (best < 0 || lumpBonds[best].length === 0) continue;

    // Bond whose segment passes closest, with a little randomness so that
    // every bond gets some grains along it.
    let pick = -1;
    let pickScore = Infinity;
    let pickT = 0;
    for (const b of lumpBonds[best]) {
      const i = bA[b];
      const j = bB[b];
      const ax = pos[i * 3];
      const ay = pos[i * 3 + 1];
      const az = pos[i * 3 + 2];
      const ex = pos[j * 3] - ax;
      const ey = pos[j * 3 + 1] - ay;
      const ez = pos[j * 3 + 2] - az;
      const l2 = ex * ex + ey * ey + ez * ez;
      let t = ((px - ax) * ex + (py - ay) * ey + (pz - az) * ez) / l2;
      t = Math.min(1, Math.max(0, t));
      const d = (px - ax - ex * t) ** 2 + (py - ay - ey * t) ** 2 + (pz - az - ez * t) ** 2;
      const score = d * (0.6 + rand() * 0.8);
      if (score < pickScore) {
        pickScore = score;
        pick = b;
        pickT = t;
      }
    }
    const i = bA[pick];
    const j = bB[pick];

    gBond[g] = pick;
    gAB[g * 2] = i;
    gAB[g * 2 + 1] = j;
    // Spread grains along the whole bond so a pulled bond reads as a
    // continuous thread, not two tufts. At rest the offset puts the grain
    // back exactly where it was sampled.
    const tt = pickT + (rand() - pickT) * 0.75;
    gT[g] = tt;
    const bx = pos[i * 3] + (pos[j * 3] - pos[i * 3]) * tt;
    const by = pos[i * 3 + 1] + (pos[j * 3 + 1] - pos[i * 3 + 1]) * tt;
    const bz = pos[i * 3 + 2] + (pos[j * 3 + 2] - pos[i * 3 + 2]) * tt;
    gOff[g * 3] = px - bx;
    gOff[g * 3 + 1] = py - by;
    gOff[g * 3 + 2] = pz - bz;
    gRest[g] = rest0[pick];
    // Static occlusion from the shape: step out along the surface normal and
    // see how much sand is still around (crevices between clumps go dark).
    {
      const e = 0.006;
      let nx = field.sdf(px + e, py, pz) - field.sdf(px - e, py, pz);
      let ny = field.sdf(px, py + e, pz) - field.sdf(px, py - e, pz);
      let nz = field.sdf(px, py, pz + e) - field.sdf(px, py, pz - e);
      const nl = Math.hypot(nx, ny, nz) || 1;
      nx /= nl;
      ny /= nl;
      nz /= nl;
      let occ = 0;
      let wsum = 0;
      for (let k = 1; k <= 4; k += 1) {
        const dd = 0.05 * k;
        const v = field.sdf(px + nx * dd, py + ny * dd, pz + nz * dd);
        occ += (dd - Math.min(v, dd)) / dd / k;
        wsum += 1 / k;
      }
      const inside = Math.min(1, Math.max(0, -sd / 0.03));
      gAO[g] = Math.max(0.45, 1 - 0.7 * (occ / wsum) - 0.2 * inside);
    }
    gSeed[g * 4] = 0.55 + rand() * 0.9 * (loose ? 0.8 : 1);
    gSeed[g * 4 + 1] = rand();
    gSeed[g * 4 + 2] = rand();
    gSeed[g * 4 + 3] = rand();
    g += 1;
  }

  return { n, pos, nb, bA, bB, rest0, brk, grains: { count: g, gBond, gAB, gT, gOff, gRest, gSeed, gAO } };
}

// Rest-state lump normals / AO, verbatim from Sim.computeNormals() as called
// once by Sim.reset() (captureRest = true). At rest ws == ws0, so the
// "exposed" (sparse) term is 0 for every lump; the neighbour-scarcity term
// still feeds ao. Returns { normal, ao, exposed } per lump.
function sandComputeRestNormals(pos, n) {
  const normalGrid = new SandGrid(SAND_CONFIG.spacing * 3.4, n);
  normalGrid.build(pos, n);
  const R = normalGrid.cell;
  const R2 = R * R;
  const inv = normalGrid.inv;
  const normal = new Float32Array(n * 3);
  const ao = new Float32Array(n);
  const exposed = new Float32Array(n); // 0 at rest (ws == ws0)
  for (let i = 0; i < n; i += 1) {
    const x = pos[i * 3];
    const y = pos[i * 3 + 1];
    const z = pos[i * 3 + 2];
    const cx = Math.floor(x * inv);
    const cy = Math.floor(y * inv);
    const cz = Math.floor(z * inv);
    let sx = 0;
    let sy = 0;
    let sz = 0;
    let ws = 0;
    for (let dx = -1; dx <= 1; dx += 1)
      for (let dy = -1; dy <= 1; dy += 1)
        for (let dz = -1; dz <= 1; dz += 1) {
          const h = SandGrid.hash(cx + dx, cy + dy, cz + dz);
          for (let k = normalGrid.start[h]; k < normalGrid.start[h + 1]; k += 1) {
            const j = normalGrid.items[k];
            if (j === i) continue;
            const ex = x - pos[j * 3];
            const ey = y - pos[j * 3 + 1];
            const ez = z - pos[j * 3 + 2];
            const d2 = ex * ex + ey * ey + ez * ez;
            if (d2 >= R2) continue;
            const w = 1 - Math.sqrt(d2) / R;
            sx += ex * w;
            sy += ey * w;
            sz += ez * w;
            ws += w;
          }
        }
    const len = Math.sqrt(sx * sx + sy * sy + sz * sz);
    if (len > 1e-6) {
      normal[i * 3] = sx / len;
      normal[i * 3 + 1] = sy / len;
      normal[i * 3 + 2] = sz / len;
    }
    const open = ws > 0 ? len / (ws * R) : 1; // 0 deep inside, ~0.4 on a flat face
    const sparse = Math.max(0, 1 - ws / 60); // few neighbours: thread or crumb
    ao[i] = Math.min(1, 0.6 + open * 1.0 + sparse * 0.6);
  }
  return { normal, ao, exposed };
}

// --------------------------------------------------------------- rendering

// Static vertex shader: the live one minus the bond/texture fetches. Each
// grain's rest position, normal and AO are baked into the attributes, so
// there is no uPos / uNrm / uBond texture, no broke / stretch / thin /
// thread handling, and no GPU-spawned sibling kids (grainKids = 1).
const SAND_VERTEX_SHADER = /* glsl */ `
  uniform float uScale;
  uniform float uGrain;
  attribute vec3 aN;
  attribute float aAO;
  attribute vec4 aSeed;
  varying vec3 vN;
  varying float vAO;
  varying vec4 vSeed;
  varying vec3 vWorld;
  varying float vThread;

  void main() {
    vec3 p = position;
    // The points live in a transformed group (cluster position + scale),
    // so the model matrices must be used. The source scene kept the
    // Points at the scene root with an identity transform and could use
    // viewMatrix / the raw position; that puts the mound at the world
    // origin here instead of at its cluster, so it vanishes as soon as
    // the camera moves past the origin.
    vN = normalize(mat3(modelMatrix) * aN);
    vAO = aAO;
    vSeed = aSeed;
    vThread = 0.0;
    vWorld = (modelMatrix * vec4(p, 1.0)).xyz;
    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    gl_Position = projectionMatrix * mv;
    // Grain size is in model units; scale it by the model's world scale
    // so the grains stay the right size for the scaled mound.
    float mScale = length(modelMatrix[0].xyz);
    gl_PointSize = max(1.0, aSeed.x * uGrain * mScale * uScale / -mv.z);
  }
`;

// Fragment shader: verbatim from the source (irregular shards, flat facets,
// pale albedo with quartz / warm-speck variation, quartz glints).
const SAND_FRAGMENT_SHADER = /* glsl */ `
  uniform vec3 uColor;
  uniform vec3 uKeyDir;
  uniform vec3 uKeyCol;
  uniform vec3 uFillDir;
  uniform vec3 uFillCol;
  uniform vec3 uSky;
  uniform vec3 uGround;
  varying vec3 vN;
  varying float vAO;
  varying vec4 vSeed;
  varying vec3 vWorld;
  varying float vThread;

  vec3 hash3(float s) {
    return fract(sin(vec3(s * 127.1, s * 311.7, s * 74.7)) * 43758.5453) * 2.0 - 1.0;
  }

  void main() {
    vec2 c = gl_PointCoord * 2.0 - 1.0;
    c.y = -c.y;
    // Irregular shard: random rotation and aspect, 4-7 jagged sides, some
    // chipped by a straight cut. Each side is a flat facet.
    vec3 hs = fract(vec3(vSeed.y * 91.7, vSeed.z * 57.3, vSeed.w * 33.1) + vSeed.yzw * 7.3);
    float rot = hs.x * 6.2832;
    float cr = cos(rot), sr = sin(rot);
    vec2 q = vec2(cr * c.x - sr * c.y, sr * c.x + cr * c.y);
    q.x *= mix(1.0, 1.7, hs.y);
    float sides = 4.0 + floor(hs.z * 4.0);
    float seg = 6.2832 / sides;
    float ang = atan(q.y, q.x) + 3.1416;
    float si = floor(ang / seg);
    float jag = mix(0.72, 1.0, fract(sin((si + 1.0) * (vSeed.y * 13.1 + 1.7)) * 4375.85));
    float jag2 = mix(0.72, 1.0, fract(sin((mod(si + 1.0, sides) + 1.0) * (vSeed.y * 13.1 + 1.7)) * 4375.85));
    float f = fract(ang / seg);
    float edge = cos(seg * 0.5) / cos((f - 0.5) * seg) * mix(jag, jag2, f);
    float rr = length(q);
    if (rr > edge) discard;
    if (hs.y > 0.6 && dot(q, vec2(0.7071)) > mix(0.25, 0.6, hs.x)) discard; // chipped
    float facetA = (si + 0.5) * seg - 3.1416;
    float tiltF = 0.55 * smoothstep(0.15, 0.9, rr / edge);
    vec2 fd2 = vec2(cos(facetA - rot), sin(facetA - rot));
    float r2 = min(dot(c, c), 0.98);
    vec3 sv = normalize(vec3(fd2 * tiltF + c * 0.25, 1.0));
    vec3 sw = normalize((vec4(sv, 0.0) * viewMatrix).xyz); // view -> world
    vec3 N = normalize(vN + sw * 0.6);
    vec3 V = normalize(cameraPosition - vWorld);

    // Grain-to-grain colour: mostly pale beige-pink, some whiter quartz,
    // some darker, the odd warm speck.
    float tone = vSeed.y;
    vec3 albedo = uColor * mix(0.8, 1.04, tone);
    if (vSeed.z < 0.10) albedo = mix(albedo, vec3(0.92, 0.9, 0.88), 0.55);
    else if (vSeed.z > 0.992) albedo *= vec3(1.0, 0.93, 0.88);

    float hemi = N.y * 0.5 + 0.5;
    vec3 ambient = mix(uGround, uSky, hemi);
    float kd = max(dot(N, uKeyDir) * 0.55 + 0.45, 0.0);
    float fd = max(dot(N, uFillDir), 0.0);
    // Grains are opaque: the inside of the grain cluster gets less light.
    float ao = max(vAO * (0.84 + 0.16 * sv.z), 0.5);
    vec3 col = albedo * (ambient * ao + uKeyCol * kd * ao * ao * 0.22 + uFillCol * fd * ao * 0.42);
    // Milky sand: lift the mids a touch and keep crevices warm, not grey.
    col *= 1.28 * mix(vec3(1.0, 0.96, 0.91), vec3(1.0), smoothstep(0.35, 0.9, ao));

    // Quartz glints: a few grains flash when their facet catches the window.
    if (vSeed.w < 0.07) {
      vec3 facet = normalize(hash3(vSeed.w * 1000.0 + vSeed.y) + N * 0.6);
      vec3 R = reflect(-V, facet);
      float g = pow(max(dot(R, uKeyDir), 0.0), 28.0) * smoothstep(0.55, 1.0, ao);
      col += vec3(1.0, 0.98, 0.95) * g * 1.4;
    }
    gl_FragColor = vec4(col, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

// uSky / uGround: the panorama averages from the source's panoramaTones(),
// computed once from assets/kitchen-pale.jpg (64x32 downsample; sky = rows
// 0-13, ground = rows 18-31), converted sRGB -> linear working space, then
// scaled by envIntensity 1.12 (sky x1.18, ground x0.42). The host page
// supplies the panorama as its environment map; the Points material itself
// needs no texture. Values below are the final linear-space uniforms.
//   sky sRGB (0.9157, 0.8949, 0.8538) -> uSky (1.0822, 1.0275, 0.9239)
//   ground sRGB (0.8538, 0.8212, 0.7587) -> uGround (0.3289, 0.3013, 0.2522)
const SAND_SKY = [1.0822, 1.0275, 0.9239];
const SAND_GROUND = [0.3289, 0.3013, 0.2522];

function buildSandModel(THREE) {
  const t0 = (typeof performance !== 'undefined' && performance.now) ? performance.now() : 0;
  const sand = sandBuildSand(sandMulberry32(SAND_CONFIG.seed));
  const rest = sandComputeRestNormals(sand.pos, sand.n);

  // Bake each grain's REST state (live vertex shader, with stretch = 1,
  // thin = 1, broke = none, thread = 0, exposed = 0 at rest):
  //   position = mix(pa, pb, t) + aOff
  //   vN = normalize(mix(na, nb, t) + od * 0.55 + 1e-4), od = aOff / |aOff|
  //   vAO = mix(lumpAO_a, lumpAO_b, t) * gAO
  //   seed = gSeed verbatim
  const gr = sand.grains;
  const count = gr.count;
  const pos = sand.pos;
  const positions = new Float32Array(count * 3);
  const normals = new Float32Array(count * 3);
  const aos = new Float32Array(count);
  const seeds = new Float32Array(count * 4);
  for (let g = 0; g < count; g += 1) {
    const i = gr.gAB[g * 2];
    const j = gr.gAB[g * 2 + 1];
    const t = gr.gT[g];
    const ox = gr.gOff[g * 3];
    const oy = gr.gOff[g * 3 + 1];
    const oz = gr.gOff[g * 3 + 2];
    // Rest position.
    positions[g * 3] = pos[i * 3] + (pos[j * 3] - pos[i * 3]) * t + ox;
    positions[g * 3 + 1] = pos[i * 3 + 1] + (pos[j * 3 + 1] - pos[i * 3 + 1]) * t + oy;
    positions[g * 3 + 2] = pos[i * 3 + 2] + (pos[j * 3 + 2] - pos[i * 3 + 2]) * t + oz;
    // Rest normal.
    let nx = rest.normal[i * 3] + (rest.normal[j * 3] - rest.normal[i * 3]) * t;
    let ny = rest.normal[i * 3 + 1] + (rest.normal[j * 3 + 1] - rest.normal[i * 3 + 1]) * t;
    let nz = rest.normal[i * 3 + 2] + (rest.normal[j * 3 + 2] - rest.normal[i * 3 + 2]) * t;
    const ol = Math.hypot(ox, oy, oz);
    const odx = ol > 1e-5 ? ox / ol : 0;
    const ody = ol > 1e-5 ? oy / ol : 0;
    const odz = ol > 1e-5 ? oz / ol : 0;
    nx += odx * 0.55 + 1e-4;
    ny += ody * 0.55 + 1e-4;
    nz += odz * 0.55 + 1e-4;
    const nl = Math.hypot(nx, ny, nz);
    if (nl > 1e-6) {
      normals[g * 3] = nx / nl;
      normals[g * 3 + 1] = ny / nl;
      normals[g * 3 + 2] = nz / nl;
    } else {
      normals[g * 3] = 0;
      normals[g * 3 + 1] = 1;
      normals[g * 3 + 2] = 0;
    }
    // Rest AO: lump AO interpolated along the bond, times the grain's own AO.
    const lumpAO = rest.ao[i] + (rest.ao[j] - rest.ao[i]) * t;
    aos[g] = lumpAO * gr.gAO[g];
    // Seed verbatim.
    seeds[g * 4] = gr.gSeed[g * 4];
    seeds[g * 4 + 1] = gr.gSeed[g * 4 + 1];
    seeds[g * 4 + 2] = gr.gSeed[g * 4 + 2];
    seeds[g * 4 + 3] = gr.gSeed[g * 4 + 3];
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('aN', new THREE.BufferAttribute(normals, 3));
  geometry.setAttribute('aAO', new THREE.BufferAttribute(aos, 1));
  geometry.setAttribute('aSeed', new THREE.BufferAttribute(seeds, 4));

  // Initial light directions, exactly as the source's init() computes them
  // for its first frame (the host updates uFillDir per frame if it wants
  // the fill to follow its camera, and uKeyDir if its window moves).
  const azimuth = (SAND_CONFIG.viewU - 0.5) * Math.PI * 2;
  const camPos = new THREE.Vector3(
    -Math.cos(azimuth) * SAND_CONFIG.distance,
    SAND_CONFIG.lookY,
    -Math.sin(azimuth) * SAND_CONFIG.distance,
  );
  const keyDir = camPos.clone().negate().normalize();
  keyDir.y += 0.28;
  keyDir.normalize();
  const fillDir = camPos.clone().add(new THREE.Vector3(0.62, 0.78, 0.15)).normalize();

  const material = new THREE.ShaderMaterial({
    vertexShader: SAND_VERTEX_SHADER,
    fragmentShader: SAND_FRAGMENT_SHADER,
    uniforms: {
      uScale: { value: 1 },
      uGrain: { value: SAND_CONFIG.grainSize },
      uColor: { value: new THREE.Color(SAND_CONFIG.sandColor) },
      uKeyDir: { value: keyDir },
      uKeyCol: { value: new THREE.Color(1, 1, 1).multiplyScalar(SAND_CONFIG.keyIntensity) },
      uFillDir: { value: fillDir },
      uFillCol: { value: new THREE.Color(1, 1, 1).multiplyScalar(SAND_CONFIG.fillIntensity) },
      uSky: { value: new THREE.Color(SAND_SKY[0], SAND_SKY[1], SAND_SKY[2]) },
      uGround: { value: new THREE.Color(SAND_GROUND[0], SAND_GROUND[1], SAND_GROUND[2]) },
    },
  });

  const points = new THREE.Points(geometry, material);
  points.frustumCulled = false;

  const group = new THREE.Group();
  group.add(points);
  group.userData.sand = {
    material,
    points,
    grainCount: count,
    lumps: sand.n,
    bonds: sand.nb,
    // viewportHeightPx: the renderer's DRAWING-BUFFER height (css height x
    // pixelRatio), as in the source's setScale(); fovDeg: the camera fov.
    setScale(viewportHeightPx, fovDeg) {
      material.uniforms.uScale.value = viewportHeightPx / (2 * Math.tan(THREE.MathUtils.degToRad(fovDeg) / 2));
    },
    // keyDir / fillDir: world-space unit vectors (fill usually follows the
    // camera: camera.position + (0.62, 0.78, 0.15), normalised).
    setDirs(newKeyDir, newFillDir) {
      material.uniforms.uKeyDir.value.copy(newKeyDir);
      material.uniforms.uFillDir.value.copy(newFillDir);
    },
  };
  if (typeof performance !== 'undefined' && performance.now) {
    group.userData.sand.buildMs = Math.round(performance.now() - t0);
  }
  return group;
}

// ---- kitchen page (glue) ----
// Virtual Memory Kitchen — scroll-depth scene.
// Exactly five specimens, in this order: water beads, space sand,
// coloured glass tiles, torn paper, slime. No repeats.
//
// The five models are the real fine models ported from the standalone
// material scenes (same geometry and material parameters as the locked
// finals) — not screenshots, not rough placeholders. They are built by
// buildBeadsModel / buildSlimeModel / buildPaperModel / buildGlassModel
// / buildSandModel (concatenated above from the ported builders).
// The shared environment is the kitchen panorama (kitchen-pale-env.jpg),
// used as the PMREM env map for all five materials.

const NAMES = {
  beads: "Water beads",
  sand: "Space sand",
  glass: "Glass",
  paper: "Paper",
  slime: "Slime",
};

// One of each, along the scroll, off the centre line.
const CLUSTERS = [
  { kind: "beads", x: -0.65, y: 0.1, z: 1.5, s: 1.5 },
  { kind: "sand", x: 0.7, y: -0.25, z: -10, s: 1.55 },
  { kind: "glass", x: -0.4, y: 0.3, z: -22, s: 1.55 },
  { kind: "paper", x: 0.55, y: 0.05, z: -34, s: 1.85 },
  { kind: "slime", x: -0.45, y: 0.0, z: -46, s: 1.25 },
];

const BUILDERS = {
  beads: buildBeadsModel,
  sand: buildSandModel,
  glass: buildGlassModel,
  paper: buildPaperModel,
  slime: buildSlimeModel,
};

const light = window.matchMedia("(max-width: 800px)").matches
  || window.matchMedia("(prefers-reduced-motion: reduce)").matches;

const canvas = document.getElementById("kitchen-view");
const label = document.getElementById("kitchen-name");
// Bottom-left title + centred end-of-scroll call-to-action (2026-11-19):
// both link to the online Material Kitchen. When the visitor scrolls
// to the very bottom, past the slime, the corner title hides and the
// same text appears centred instead.
const cornerTitle = document.getElementById("kitchen-title");
const endCta = document.getElementById("kitchen-cta");
const CTA_AT = 0.93; // scroll progress: past the slime (0.797), near the end.
function updateEndCta() {
  if (!cornerTitle || !endCta) return;
  const atEnd = current > CTA_AT;
  cornerTitle.hidden = atEnd;
  endCta.hidden = !atEnd;
}
const renderer = new THREE.WebGLRenderer({ canvas, antialias: !light, alpha: false, powerPreference: "high-performance" });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, light ? 1.25 : 1.75));
// Opaque canvas. A transparent canvas was tried first (CSS panorama
// backdrop), but it breaks the transmissive materials: with no scene
// background the transmission pass has nothing behind the beads and
// glass, so they render as solid white discs. The backdrop now lives
// in the scene itself (see buildModels), which keeps transmission working.
renderer.setClearColor(0xf3efea, 1);
renderer.toneMapping = THREE.NeutralToneMapping;
renderer.toneMappingExposure = 1.1;

const scene = new THREE.Scene();
// scene.background is set in buildModels (the pre-blended panorama).
scene.fog = new THREE.FogExp2(0xf3efea, light ? 0.028 : 0.018);

const camera = new THREE.PerspectiveCamera(42, 1, 0.08, 80);
camera.position.set(0, 0.15, 9);

// Lighting: the midpoint rig from the standalone scenes (env 1.53,
// key 2.8, fill 1.13), plus the slime scene's rim 0.85 and ambient 0.1.
// The environment map below supplies most of the ambient light.
scene.add(new THREE.AmbientLight(0xffffff, 0.1));
const key = new THREE.DirectionalLight(0xffffff, 2.8);
key.position.set(3.2, 4.5, 6);
scene.add(key);
const fill = new THREE.DirectionalLight(0xffffff, 1.13);
fill.position.set(-4, 1.2, 2);
scene.add(fill);
const rim = new THREE.DirectionalLight(0xffffff, 0.85);
rim.position.set(0.4, 2.4, -3.8);
scene.add(rim);

const groups = [];
const hoverProxies = [];
const slimeBlobs = [];
let sandAPI = null;

function updateSandScale() {
  if (!sandAPI) return;
  const size = renderer.getDrawingBufferSize(new THREE.Vector2());
  sandAPI.setScale(size.y, 42);
}

// Hover uses one invisible ellipsoid per cluster (sized to the built
// model), not the real geometry: raycasting the glass tiles and the
// 100k sand points every frame would be far too slow, and the label
// names the cluster, not a single piece.
function makeHoverProxy(group, kind) {
  group.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(group);
  const size = box.getSize(new THREE.Vector3());
  const center = box.getCenter(new THREE.Vector3());
  const proxy = new THREE.Mesh(
    new THREE.SphereGeometry(1, 12, 8),
    new THREE.MeshBasicMaterial({ visible: false }),
  );
  proxy.scale.copy(size).multiplyScalar(0.5);
  proxy.position.copy(center).sub(group.position);
  proxy.userData.name = NAMES[kind];
  proxy.userData.cluster = group;
  group.add(proxy);
  hoverProxies.push(proxy);
  return proxy;
}

// Build the models in stages, yielding between them so the page paints
// before the heavier models (glass, sand) finish. The env map loads
// first: every material's transmission and reflections need it.
async function buildModels() {
  try {
    const envTex = await new THREE.TextureLoader().loadAsync("kitchen/kitchen-pale-env.jpg");
    envTex.mapping = THREE.EquirectangularReflectionMapping;
    envTex.colorSpace = THREE.SRGBColorSpace;
    const pmrem = new THREE.PMREMGenerator(renderer);
    scene.environment = pmrem.fromEquirectangular(envTex).texture;
    scene.environmentIntensity = 1.53;
    pmrem.dispose();
  } catch (e) {
    // No env map: the models still build, they just lose their
    // reflections and read flatter.
  }

  // Kitchen backdrop, in the scene so transmission still works: the
  // panorama pre-blended at 40% over the page beige, as an equirect
  // background. The beads and glass transmit it, so the faint kitchen
  // shows through them instead of flat beige.
  // Four angles the user picked (rolls -320, -470, -250, -440); one is
  // chosen at random on each page load, so the kitchen looks different
  // every time the page is opened.
  const BG_CHOICES = [
    "kitchen/kitchen-pale-bg-320.jpg",
    "kitchen/kitchen-pale-bg-470.jpg",
    "kitchen/kitchen-pale-bg-250.jpg",
    "kitchen/kitchen-pale-bg-440.jpg",
  ];
  try {
    const bgFile = BG_CHOICES[Math.floor(Math.random() * BG_CHOICES.length)];
    const bgTex = await new THREE.TextureLoader().loadAsync(bgFile);
    bgTex.mapping = THREE.EquirectangularReflectionMapping;
    bgTex.colorSpace = THREE.SRGBColorSpace;
    scene.background = bgTex;
  } catch (e) {
    // No backdrop: the beige clear colour is the background.
  }

  const nextFrame = () => new Promise((resolve) => requestAnimationFrame(resolve));
  for (let i = 0; i < CLUSTERS.length; i++) {
    const spec = CLUSTERS[i];
    const group = new THREE.Group();
    group.position.set(spec.x, spec.y, spec.z);
    group.userData = { name: NAMES[spec.kind], kind: spec.kind, base: spec.y, phase: i * 0.7 };
    const model = BUILDERS[spec.kind](THREE);
    model.scale.setScalar(spec.s);
    group.add(model);
    scene.add(group);
    groups.push(group);
    if (spec.kind === "sand") {
      // The sand Points must not be raycast (100k points); the hover
      // proxy below covers the cluster. Its shader needs the drawing
      // buffer height and the light directions from the host page.
      model.traverse((o) => { if (o.isPoints) o.raycast = () => {}; });
      sandAPI = model.userData.sand || null;
      updateSandScale();
    }
    if (spec.kind === "slime") {
      model.traverse((o) => {
        if (o.isMesh && o.userData.breathPhase !== undefined) slimeBlobs.push(o);
      });
    }
    makeHoverProxy(group, spec.kind);
    await nextFrame();
  }
}

const raycaster = new THREE.Raycaster();
const pointer = new THREE.Vector2(2, 2);
let hover = null;
let needsRaycast = true;
let lastRaycastTarget = -1;

function resize() {
  const w = window.innerWidth;
  const h = window.innerHeight;
  camera.aspect = w / Math.max(1, h);
  camera.updateProjectionMatrix();
  renderer.setSize(w, h, false);
  updateSandScale();
}
resize();
window.addEventListener("resize", resize);

let target = 0;
let current = 0;
function readScroll() {
  const max = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
  target = Math.min(1, Math.max(0, window.scrollY / max));
  if (Math.abs(target - lastRaycastTarget) > 0.02) needsRaycast = true;
}
window.addEventListener("scroll", readScroll, { passive: true });
readScroll();

// Deep link: ?pos=0..1 jumps straight to a scroll position (used to
// check one material without waiting for the camera to ease there).
// Without the parameter the page starts at the top as usual.
const posParam = new URLSearchParams(location.search).get("pos");
if (posParam !== null) {
  const p = Math.min(1, Math.max(0, parseFloat(posParam) || 0));
  const max = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
  window.scrollTo(0, p * max);
  target = p;
  current = p;
}

window.addEventListener("pointermove", (event) => {
  pointer.x = (event.clientX / window.innerWidth) * 2 - 1;
  pointer.y = -(event.clientY / window.innerHeight) * 2 + 1;
  needsRaycast = true;
});
window.addEventListener("pointerleave", () => {
  pointer.set(2, 2);
  hover = null;
  label.hidden = true;
});

// Click a material to open its own standalone page (the five settled
// versions), so visitors can feel the material's texture up close.
// Each standalone page links back to this kitchen showcase.
const MATERIAL_PAGES = {
  beads: "materials/crystal-baby.html",
  sand: "materials/sand.html",
  glass: "materials/glass/index.html",
  paper: "materials/paper.html",
  slime: "materials/slime.html",
};

window.addEventListener("click", (event) => {
  // Raycast at the click point (not the cached hover: the pointer may
  // not have moved since the last frame). A click on empty space does
  // nothing; a click on a cluster opens its standalone page. Navigation
  // goes through a real anchor element (the most standard way to move
  // to another page), not a location assignment.
  if (!hoverProxies.length) return;
  pointer.x = (event.clientX / window.innerWidth) * 2 - 1;
  pointer.y = -(event.clientY / window.innerHeight) * 2 + 1;
  raycaster.setFromCamera(pointer, camera);
  const hits = raycaster.intersectObjects(hoverProxies, false);
  if (!hits.length) return;
  const kind = hits[0].object.userData.cluster.userData.kind;
  const url = MATERIAL_PAGES[kind];
  if (!url) return;
  const a = document.createElement("a");
  a.href = url;
  document.body.appendChild(a);
  a.click();
  a.remove();
});

const zStart = 9;
const zEnd = -50;
const look = new THREE.Vector3();
const clock = new THREE.Clock();
const _fillOff = new THREE.Vector3();
const _keyDir = new THREE.Vector3();
const _fillDir = new THREE.Vector3();

function frame() {
  requestAnimationFrame(frame);
  const dt = Math.min(0.05, clock.getDelta());
  const ease = light ? 0.22 : 0.075;
  current += (target - current) * (1 - Math.pow(1 - ease, dt * 60));
  updateEndCta();
  const px = light ? pointer.x * 0.08 : pointer.x * 0.28;
  const py = light ? pointer.y * 0.05 : pointer.y * 0.16;
  camera.position.z = zStart + (zEnd - zStart) * current;
  camera.position.x += (px - camera.position.x) * 0.06;
  camera.position.y += (0.12 + py - camera.position.y) * 0.06;
  look.set(camera.position.x * 0.35, camera.position.y * 0.25, camera.position.z - 8);
  camera.lookAt(look);

  // The fill follows the camera (as in the standalone scenes), so the
  // cluster in front of the camera stays lit as it is approached.
  _fillOff.set(0.62, 0.78, 0.15).applyQuaternion(camera.quaternion);
  fill.position.copy(camera.position).add(_fillOff);

  const t = clock.elapsedTime;
  if (!light) {
    for (const group of groups) {
      group.position.y = group.userData.base + Math.sin(t * 0.35 + group.userData.phase) * 0.045;
    }
    // Slime breath: the +/-1% vertical pulse from the standalone scene,
    // as a cheap mesh.scale pulse (sy, sxz = 1/sqrt(sy)).
    for (const blob of slimeBlobs) {
      const sy = 1 + 0.01 * Math.sin(t * 0.36 + blob.userData.breathPhase);
      const sxz = 1 / Math.sqrt(sy);
      blob.scale.set(sxz, sy, sxz);
    }
  }
  if (sandAPI) {
    _keyDir.copy(key.position).normalize();
    _fillDir.copy(fill.position).normalize();
    sandAPI.setDirs(_keyDir, _fillDir);
  }

  if (needsRaycast && hoverProxies.length) {
    needsRaycast = false;
    lastRaycastTarget = target;
    raycaster.setFromCamera(pointer, camera);
    const hits = raycaster.intersectObjects(hoverProxies, false);
    let next = null;
    if (hits.length) next = hits[0].object.userData.cluster;
    if (next !== hover) {
      hover = next;
      // Clickable: the pointer shows it, and the label says so.
      canvas.style.cursor = hover ? "pointer" : "";
      if (hover) {
        label.hidden = false;
        label.textContent = hover.userData.name + " · click to explore";
      } else {
        label.hidden = true;
      }
    }
  }
  if (hover) {
    const projected = hover.position.clone().project(camera);
    label.style.left = ((projected.x * 0.5 + 0.5) * window.innerWidth) + "px";
    label.style.top = ((-projected.y * 0.5 + 0.5) * window.innerHeight) + "px";
  }
  renderer.render(scene, camera);
}
frame();
buildModels();
