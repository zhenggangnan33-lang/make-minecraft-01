// Turns the voxel grid into face-culled chunk meshes.
// Every visible face is numbered and shaded once, with ambient occlusion baked
// into the vertex colours, so the islands read as carved geometry instead of a
// pile of identical cubes.

import { randUnit } from './random.js';
import { BLOCKS, AIR, WORLD_X, WORLD_Y, WORLD_Z } from './world.js';

const THREE = globalThis.THREE;
const CHUNK = 16;
const CX = Math.ceil(WORLD_X / CHUNK);
const CY = Math.ceil(WORLD_Y / CHUNK);
const CZ = Math.ceil(WORLD_Z / CHUNK);

// Vertices are listed anticlockwise seen from outside the cube.
const FACES = [
  { dir: [1, 0, 0], shade: 0.80, axes: ['y', 'z'], verts: [[1, 0, 0], [1, 1, 0], [1, 1, 1], [1, 0, 1]] },
  { dir: [-1, 0, 0], shade: 0.66, axes: ['y', 'z'], verts: [[0, 0, 1], [0, 1, 1], [0, 1, 0], [0, 0, 0]] },
  { dir: [0, 1, 0], shade: 1.00, axes: ['x', 'z'], verts: [[0, 1, 0], [0, 1, 1], [1, 1, 1], [1, 1, 0]] },
  { dir: [0, -1, 0], shade: 0.46, axes: ['x', 'z'], verts: [[0, 0, 1], [0, 0, 0], [1, 0, 0], [1, 0, 1]] },
  { dir: [0, 0, 1], shade: 0.88, axes: ['x', 'y'], verts: [[1, 0, 1], [1, 1, 1], [0, 1, 1], [0, 0, 1]] },
  { dir: [0, 0, -1], shade: 0.58, axes: ['x', 'y'], verts: [[0, 0, 0], [0, 1, 0], [1, 1, 0], [1, 0, 0]] },
];

const AO_SHADE = [0.52, 0.70, 0.86, 1];

function axisOffset(axis, amount) {
  if (axis === 'x') return [amount, 0, 0];
  if (axis === 'y') return [0, amount, 0];
  return [0, 0, amount];
}

function faceAO(world, x, y, z, face, vertex) {
  const [nx, ny, nz] = face.dir;
  const bx = x + nx;
  const by = y + ny;
  const bz = z + nz;
  const [ax, az] = face.axes;
  const v = face.verts[vertex];
  const coord = { x: v[0], y: v[1], z: v[2] };
  // The two tangent coordinates of this corner are 0 or 1; an offset of 1
  // reaches away from the corner, 0 reaches toward the outside of the face.
  const o1 = axisOffset(ax, coord[ax] ? 1 : -1);
  const o2 = axisOffset(az, coord[az] ? 1 : -1);
  const s1 = world.isSolid(bx + o1[0], by + o1[1], bz + o1[2]) ? 1 : 0;
  const s2 = world.isSolid(bx + o2[0], by + o2[1], bz + o2[2]) ? 1 : 0;
  const c = world.isSolid(bx + o1[0] + o2[0], by + o1[1] + o2[1], bz + o1[2] + o2[2]) ? 1 : 0;
  if (s1 && s2) return AO_SHADE[0];
  return AO_SHADE[3 - (s1 + s2 + c)];
}

function colorFor(block, world, x, y, z, face) {
  const def = BLOCKS[block];
  const r = (def.color >> 16) & 255;
  const g = (def.color >> 8) & 255;
  const b = def.color & 255;
  const tint = 0.93 + randUnit(world.seed + 4409, x, y, z) * 0.13;
  const glow = def.glow ? 1.34 : 1;
  return [
    Math.min(1, (r / 255) * face.shade * tint * glow),
    Math.min(1, (g / 255) * face.shade * tint * glow),
    Math.min(1, (b / 255) * face.shade * tint * glow),
  ];
}

export function buildChunkGeometry(world, cx, cy, cz) {
  const positions = [];
  const colors = [];
  const x0 = cx * CHUNK;
  const y0 = cy * CHUNK;
  const z0 = cz * CHUNK;

  for (let y = y0; y < Math.min(WORLD_Y, y0 + CHUNK); y++) {
    for (let z = z0; z < Math.min(WORLD_Z, z0 + CHUNK); z++) {
      for (let x = x0; x < Math.min(WORLD_X, x0 + CHUNK); x++) {
        const block = world.get(x, y, z);
        if (block === AIR) continue;
        for (const face of FACES) {
          const [nx, ny, nz] = face.dir;
          if (world.isSolid(x + nx, y + ny, z + nz)) continue;
          const base = colorFor(block, world, x, y, z, face);
          const ao = [0, 1, 2, 3].map((i) => faceAO(world, x, y, z, face, i));
          const quad = face.verts;
          const order = [0, 1, 2, 0, 2, 3];
          for (const i of order) {
            const v = quad[i];
            positions.push(x + v[0], y + v[1], z + v[2]);
            const m = ao[i];
            colors.push(base[0] * m, base[1] * m, base[2] * m);
          }
        }
      }
    }
  }

  if (positions.length === 0) return null;

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.computeBoundingSphere();
  return geometry;
}

export class WorldMesh {
  constructor(world, scene) {
    this.world = world;
    this.scene = scene;
    this.group = new THREE.Group();
    this.group.name = 'voxel-islands';
    this.chunks = new Map();
    this.material = new THREE.MeshBasicMaterial({
      vertexColors: true,
      fog: true,
      side: THREE.FrontSide,
    });
    this.faceCount = 0;
    scene.add(this.group);
    this.buildAll();
  }

  chunkKey(cx, cy, cz) {
    return `${cx},${cy},${cz}`;
  }

  buildAll() {
    for (let cy = 0; cy < CY; cy++) {
      for (let cz = 0; cz < CZ; cz++) {
        for (let cx = 0; cx < CX; cx++) {
          this.buildChunk(cx, cy, cz);
        }
      }
    }
  }

  buildChunk(cx, cy, cz) {
    const key = this.chunkKey(cx, cy, cz);
    const previous = this.chunks.get(key);
    if (previous) {
      this.group.remove(previous);
      previous.geometry.dispose();
      this.chunks.delete(key);
    }
    const geometry = buildChunkGeometry(this.world, cx, cy, cz);
    if (!geometry) return;
    const mesh = new THREE.Mesh(geometry, this.material);
    mesh.name = `chunk-${key}`;
    mesh.position.set(0, 0, 0);
    mesh.frustumCulled = true;
    this.group.add(mesh);
    this.chunks.set(key, mesh);
    this.faceCount += geometry.getAttribute('position').count / 6;
  }

  // Rebuild the chunk and each touched neighbour chunk after an edit.
  rebuildAt(x, y, z) {
    const seen = new Set();
    for (let dy = -1; dy <= 1; dy += 2) {
      for (let dz = -1; dz <= 1; dz += 2) {
        for (let dx = -1; dx <= 1; dx += 2) {
          const cx = Math.floor((x + dx) / CHUNK);
          const cy = Math.floor((y + dy) / CHUNK);
          const cz = Math.floor((z + dz) / CHUNK);
          if (cx < 0 || cy < 0 || cz < 0 || cx >= CX || cy >= CY || cz >= CZ) continue;
          const key = this.chunkKey(cx, cy, cz);
          if (seen.has(key)) continue;
          seen.add(key);
          this.buildChunk(cx, cy, cz);
        }
      }
    }
    // The home chunk must be rebuilt even if every neighbour is in bounds.
    const key = this.chunkKey(Math.floor(x / CHUNK), Math.floor(y / CHUNK), Math.floor(z / CHUNK));
    if (!seen.has(key)) this.buildChunk(Math.floor(x / CHUNK), Math.floor(y / CHUNK), Math.floor(z / CHUNK));
  }

  dispose() {
    for (const mesh of this.chunks.values()) mesh.geometry.dispose();
    this.chunks.clear();
    this.scene.remove(this.group);
    this.material.dispose();
  }
}

export { CHUNK, CX, CY, CZ };
