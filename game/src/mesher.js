// Turns the voxel array into two Three.js geometries: one lit mesh for ordinary blocks and
// one emissive mesh for glowing ones. Only faces that touch air are emitted; corners are
// shaded with a small ambient-occlusion term so edges read clearly.
// three.min.js is a classic UMD build loaded by index.html before this module runs.
const THREE = globalThis.THREE;
import { BLOCKS, TUNING } from "./config.js";
import { tileUV, isGlow } from "./blocks.js";

// n: face normal, u/v: the face's in-plane axes, chosen so that u x v = n.
const FACES = [
  { n: [1, 0, 0], u: [0, 0, -1], v: [0, 1, 0], shade: 0.84 },
  { n: [-1, 0, 0], u: [0, 0, 1], v: [0, 1, 0], shade: 0.72 },
  { n: [0, 1, 0], u: [1, 0, 0], v: [0, 0, -1], shade: 1.0 },
  { n: [0, -1, 0], u: [1, 0, 0], v: [0, 0, 1], shade: 0.56 },
  { n: [0, 0, 1], u: [1, 0, 0], v: [0, 1, 0], shade: 0.8 },
  { n: [0, 0, -1], u: [-1, 0, 0], v: [0, 1, 0], shade: 0.78 },
];

const CORNERS = [
  [-1, -1],
  [1, -1],
  [1, 1],
  [-1, 1],
];

function makeBucket() {
  return { pos: [], norm: [], uv: [], col: [], idx: [], count: 0 };
}

function bucketGeometry(bucket) {
  const geo = new THREE.BufferGeometry();
  if (bucket.count === 0) return geo;
  geo.setAttribute("position", new THREE.Float32BufferAttribute(bucket.pos, 3));
  geo.setAttribute("normal", new THREE.Float32BufferAttribute(bucket.norm, 3));
  geo.setAttribute("uv", new THREE.Float32BufferAttribute(bucket.uv, 2));
  geo.setAttribute("color", new THREE.Float32BufferAttribute(bucket.col, 3));
  geo.setIndex(bucket.idx);
  geo.computeBoundingSphere();
  return geo;
}

export function buildWorldGeometry(world) {
  const solid = makeBucket();
  const glow = makeBucket();
  const SX = world.sizeX;
  const SY = world.sizeY;
  const SZ = world.sizeZ;
  const get = (x, y, z) => world.get(x, y, z);
  const tileCache = new Map();

  for (let y = 0; y < SY; y++) {
    for (let z = 0; z < SZ; z++) {
      for (let x = 0; x < SX; x++) {
        const id = get(x, y, z);
        if (id === 0) continue;
        const def = BLOCKS[id];
        if (!def) continue;
        const target = isGlow(id) ? glow : solid;

        for (const face of FACES) {
          const [nx, ny, nz] = face.n;
          const ax = x + nx;
          const ay = y + ny;
          const az = z + nz;
          if (get(ax, ay, az) !== 0) continue;

          const tile = ny > 0 ? def.tiles[0] : ny < 0 ? def.tiles[2] : def.tiles[1];
          let uvRect = tileCache.get(tile);
          if (!uvRect) {
            uvRect = tileUV(tile);
            tileCache.set(tile, uvRect);
          }

          const base = target.count;
          const [u0, v0, u1, v1] = uvRect;

          for (let c = 0; c < 4; c++) {
            const [su, sv] = CORNERS[c];
            target.pos.push(
              x + 0.5 + nx * 0.5 + face.u[0] * su * 0.5 + face.v[0] * sv * 0.5,
              y + 0.5 + ny * 0.5 + face.u[1] * su * 0.5 + face.v[1] * sv * 0.5,
              z + 0.5 + nz * 0.5 + face.u[2] * su * 0.5 + face.v[2] * sv * 0.5
            );
            target.norm.push(nx, ny, nz);
            target.uv.push(su > 0 ? u1 : u0, sv > 0 ? v1 : v0);

            // Ambient occlusion from the three blocks that meet at this corner.
            const s1 = get(ax + face.u[0] * su, ay + face.u[1] * su, az + face.u[2] * su) !== 0 ? 1 : 0;
            const s2 = get(ax + face.v[0] * sv, ay + face.v[1] * sv, az + face.v[2] * sv) !== 0 ? 1 : 0;
            const cc = get(
              ax + face.u[0] * su + face.v[0] * sv,
              ay + face.u[1] * su + face.v[1] * sv,
              az + face.u[2] * su + face.v[2] * sv
            ) !== 0 ? 1 : 0;
            const ao = s1 && s2 ? 0 : 3 - (s1 + s2 + cc);
            const shade = face.shade * (0.58 + 0.14 * ao);
            target.col.push(shade, shade, shade);
          }

          target.idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
          target.count += 4;
        }
      }
    }
  }

  return { solid: bucketGeometry(solid), glow: bucketGeometry(glow) };
}

// Counts the faces the mesher would emit; the HUD shows nothing of it, but shots.js uses it
// to frame the world before the first render.
export function worldBounds(world) {
  return { x: world.sizeX, y: TUNING.worldY, z: world.sizeZ };
}
