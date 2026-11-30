// The two islands of Upfall: Underreach below, Upfall above.
// Generation is a pure function of the seed. Four biomes grow on each island,
// fifteen Emberglass shards are seeded across all eight, and the space between
// the islands is left as open sky.

import { fbm2, randUnit, Rng } from './random.js';

export const WORLD_X = 64;
export const WORLD_Y = 80;
export const WORLD_Z = 64;
export const CENTER_X = 32;
export const CENTER_Z = 32;

export const AIR = 0;

// Seventeen named blocks. `color` is the face colour, `top` marks a biome's
// surface block, `shard` marks the one that ends the run in victory.
export const BLOCKS = [
  null,
  { id: 1, name: 'Amberfen Turf', color: 0xd0a63c, top: true, biome: 'amberfen' },
  { id: 2, name: 'Ochre Soil', color: 0x8d5a29, sub: true, biome: 'amberfen' },
  { id: 3, name: 'Mossvale Loam', color: 0x5f9b48, top: true, biome: 'mossvale' },
  { id: 4, name: 'Rootweave', color: 0x3d5c33, sub: true, biome: 'mossvale' },
  { id: 5, name: 'Palewash Chalk', color: 0xd9d3bc, top: true, biome: 'palewash' },
  { id: 6, name: 'Pale Grit', color: 0xa79e8a, sub: true, biome: 'palewash' },
  { id: 7, name: 'Cinderstone', color: 0x9c4a38, top: true, biome: 'cinderreach' },
  { id: 8, name: 'Ashen Basalt', color: 0x34303a, sub: true, biome: 'cinderreach' },
  { id: 9, name: 'Gloamcap Mycelium', color: 0x8a4fbf, top: true, biome: 'gloamwood' },
  { id: 10, name: 'Gloamstone', color: 0x4a3566, sub: true, biome: 'gloamwood' },
  { id: 11, name: 'Emberdrift Clay', color: 0xc46a3c, top: true, biome: 'emberdrift' },
  { id: 12, name: 'Rose Pumice', color: 0x9e5c62, sub: true, biome: 'emberdrift' },
  { id: 13, name: 'Rimehollow Ice', color: 0x8fd6e6, top: true, biome: 'rimehollow' },
  { id: 14, name: 'Frostshale', color: 0x4f6b83, sub: true, biome: 'rimehollow' },
  { id: 15, name: 'Voidsilt', color: 0x3d2f66, top: true, biome: 'voidsilt' },
  { id: 16, name: 'Void Basalt', color: 0x241f3d, sub: true, biome: 'voidsilt' },
  { id: 17, name: 'Emberglass Shard', color: 0x7cf5d2, shard: true, glow: true },
];

export const BLOCK_COUNT = BLOCKS.length;
export const SHARD_BLOCK = 17;
export const TOTAL_SHARDS = 15;

export const BIOMES = [
  {
    id: 'amberfen', name: 'Amberfen', island: 'floor', top: 1, sub: 2,
    label: 'Golden shallows, warm underfoot', glow: 0xffc24d,
  },
  {
    id: 'mossvale', name: 'Mossvale', island: 'floor', top: 3, sub: 4,
    label: 'Old roots and soft green loam', glow: 0x77c85f,
  },
  {
    id: 'cinderreach', name: 'Cinderreach', island: 'floor', top: 7, sub: 8,
    label: 'Burnt stone that remembers fire', glow: 0xff7a4e,
  },
  {
    id: 'palewash', name: 'Palewash', island: 'floor', top: 5, sub: 6,
    label: 'Chalk flats bleached by sky', glow: 0xefe9d2,
  },
  {
    id: 'gloamwood', name: 'Gloamwood', island: 'ceiling', top: 9, sub: 10,
    label: 'A violet forest growing downward', glow: 0xb47cff,
  },
  {
    id: 'emberdrift', name: 'Emberdrift', island: 'ceiling', top: 11, sub: 12,
    label: 'Warm clay caught in the ceiling', glow: 0xff9a5a,
  },
  {
    id: 'rimehollow', name: 'Rimehollow', island: 'ceiling', top: 13, sub: 14,
    label: 'Blue ice, soundless and deep', glow: 0x9fe9ff,
  },
  {
    id: 'voidsilt', name: 'Voidsilt', island: 'ceiling', top: 15, sub: 16,
    label: 'Silt from the empty side of sky', glow: 0x8c6bff,
  },
];

const FLOOR_RING = ['mossvale', 'amberfen', 'cinderreach', 'palewash'];
const CEILING_RING = ['gloamwood', 'emberdrift', 'rimehollow', 'voidsilt'];
const BIOME_BY_ID = Object.fromEntries(BIOMES.map((b) => [b.id, b]));

export function biomeById(id) {
  return BIOME_BY_ID[id] || BIOMES[0];
}

export function blockById(id) {
  return BLOCKS[id] || null;
}

// Four hotbar blocks, one from each island's most recognisable surfaces.
export const HOTBAR_BLOCKS = [1, 3, 7, 9];

export class World {
  constructor(seed = 7) {
    this.seed = seed | 0;
    this.data = new Uint8Array(WORLD_X * WORLD_Y * WORLD_Z);
    this.floorTop = new Int16Array(WORLD_X * WORLD_Z).fill(-1);
    this.ceilingBottom = new Int16Array(WORLD_X * WORLD_Z).fill(-1);
    this.shards = [];
    this.spawn = { x: CENTER_X + 0.5, y: 34, z: CENTER_Z + 6.5 };
    this.generate();

    // The player starts on the floor island. Keep the spawn out of a shard.
    for (const s of this.shards) {
      if (Math.abs(s.x + 0.5 - this.spawn.x) < 2 && Math.abs(s.z + 0.5 - this.spawn.z) < 2 && s.island === 'floor') {
        this.spawn.x += 3;
        this.spawn.z += 2;
      }
    }
  }

  index(x, y, z) {
    return (y * WORLD_Z + z) * WORLD_X + x;
  }

  inside(x, y, z) {
    return x >= 0 && x < WORLD_X && y >= 0 && y < WORLD_Y && z >= 0 && z < WORLD_Z;
  }

  get(x, y, z) {
    if (!this.inside(x, y, z)) return AIR;
    return this.data[this.index(x, y, z)];
  }

  set(x, y, z, block) {
    if (!this.inside(x, y, z)) return;
    this.data[this.index(x, y, z)] = block;
  }

  isSolid(x, y, z) {
    return this.get(x, y, z) !== AIR;
  }

  // Highest solid voxel in a column, or -1 when the column is only sky.
  topSolidAt(x, z) {
    if (x < 0 || x >= WORLD_X || z < 0 || z >= WORLD_Z) return -1;
    for (let y = WORLD_Y - 1; y >= 0; y--) {
      if (this.get(x, y, z) !== AIR) return y;
    }
    return -1;
  }

  // Highest floor-island voxel in a column (scans below the island gap).
  floorTopAt(x, z) {
    if (x < 0 || x >= WORLD_X || z < 0 || z >= WORLD_Z) return -1;
    return this.floorTop[z * WORLD_X + x];
  }

  ceilingBottomAt(x, z) {
    if (x < 0 || x >= WORLD_X || z < 0 || z >= WORLD_Z) return -1;
    return this.ceilingBottom[z * WORLD_X + x];
  }

  islandRadius(x, z, ceiling) {
    const dx = x - CENTER_X + 0.5;
    const dz = z - CENTER_Z + 0.5;
    const d = Math.hypot(dx, dz);
    const rough = fbm2(this.seed + (ceiling ? 41 : 11), x * 0.055 + 3.7, z * 0.055 - 1.3);
    return d < 26 + (rough - 0.5) * 5.2;
  }

  // Angle-based, noise-wobbled biome borders so no two squares meet in a
  // perfect cross.
  biomeAt(x, z, island) {
    const angle = Math.atan2(z - CENTER_Z + 0.5, x - CENTER_X + 0.5);
    let t = (angle + Math.PI) / (Math.PI * 2);
    const wobble = fbm2(this.seed + (island === 'ceiling' ? 71 : 61), x * 0.09, z * 0.09) - 0.5;
    t = (t + wobble * 0.06 + (island === 'ceiling' ? 0.12 : 0)) % 1;
    if (t < 0) t += 1;
    const ring = island === 'ceiling' ? CEILING_RING : FLOOR_RING;
    return ring[Math.floor(t * 4) % 4];
  }

  generate() {
    this.generateIsland('floor');
    this.generateIsland('ceiling');
    this.scatterProps();
    this.seedShards();
    this.findSpawn();
  }

  generateIsland(island) {
    const ceiling = island === 'ceiling';
    const radiusNoise = ceiling ? 41 : 11;
    const heightNoise = ceiling ? 51 : 21;
    const depthNoise = ceiling ? 81 : 31;
    const topNoise = ceiling ? 91 : 101;

    for (let z = 0; z < WORLD_Z; z++) {
      for (let x = 0; x < WORLD_X; x++) {
        const dx = x - CENTER_X + 0.5;
        const dz = z - CENTER_Z + 0.5;
        const d = Math.hypot(dx, dz);
        const rim = fbm2(this.seed + radiusNoise, x * 0.055 + 3.7, z * 0.055 - 1.3);
        const limit = 26 + (rim - 0.5) * 5.2;
        if (d >= limit) continue;

        const h = fbm2(this.seed + heightNoise, x * 0.062, z * 0.062);
        const depth = Math.floor(5 + fbm2(this.seed + depthNoise, x * 0.035, z * 0.035) * 8);
        const edge = Math.min(1, Math.max(0, (limit - d) / 7));
        const thickness = Math.max(2, Math.round(depth * (0.32 + 0.68 * edge)));

        let surface;
        let bottom;
        if (ceiling) {
          surface = 57 - Math.floor(h * 5.4);
          bottom = surface;
          const top = Math.min(WORLD_Y - 3, surface + thickness);
          for (let y = bottom; y <= top; y++) {
            const block = y === bottom
              ? this.surfaceBlock(x, z, 'ceiling')
              : this.subBlock(x, z, 'ceiling');
            this.set(x, y, z, block);
          }
          this.ceilingBottom[z * WORLD_X + x] = bottom;
        } else {
          surface = 27 + Math.floor(h * 5.2);
          const bottomY = Math.max(2, surface - thickness);
          for (let y = bottomY; y <= surface; y++) {
            const block = y === surface
              ? this.surfaceBlock(x, z, 'floor')
              : this.subBlock(x, z, 'floor');
            this.set(x, y, z, block);
          }
          this.floorTop[z * WORLD_X + x] = surface;
        }

        // A second, thinner shelf at the core makes each island read as a
        // floating wedge rather than a cylinder.
        if (d < limit * 0.62) {
          const extra = ceiling ? -1 : 1;
          const y = ceiling ? bottom - 1 : surface + 1;
          if (randUnit(this.seed + topNoise, x, z) > 0.86 && !this.isSolid(x, y, z)) {
            this.set(x, y, z, this.subBlock(x, z, island));
            if (extra > 0) this.floorTop[z * WORLD_X + x] = y;
            else this.ceilingBottom[z * WORLD_X + x] = y;
          }
        }
      }
    }
  }

  surfaceBlock(x, z, island) {
    return biomeById(this.biomeAt(x, z, island)).top;
  }

  subBlock(x, z, island) {
    return biomeById(this.biomeAt(x, z, island)).sub;
  }

  scatterProps() {
    const rng = new Rng(this.seed * 977 + 41);
    const counts = {
      mossvale: 7, amberfen: 6, cinderreach: 7, palewash: 6,
      gloamwood: 6, emberdrift: 6, rimehollow: 6, voidsilt: 6,
    };
    for (const biome of BIOMES) {
      let placed = 0;
      for (let attempt = 0; attempt < 90 && placed < counts[biome.id]; attempt++) {
        const a = rng.range(0, Math.PI * 2);
        const r = Math.sqrt(rng.next()) * 22;
        const x = Math.floor(CENTER_X + Math.cos(a) * r);
        const z = Math.floor(CENTER_Z + Math.sin(a) * r);
        if (x < 2 || z < 2 || x >= WORLD_X - 2 || z >= WORLD_Z - 2) continue;
        if (this.biomeAt(x, z, biome.island) !== biome.id) continue;
        if (Math.abs(x - CENTER_X) + Math.abs(z - CENTER_Z) < 6) continue;
        if (biome.island === 'floor') {
          const top = this.floorTopAt(x, z);
          if (top < 4 || this.get(x, top + 1, z) !== AIR) continue;
          if (this.isShardNear(x, top, z, 2)) continue;
          this.buildFloorProp(biome.id, x, top, z, rng);
          placed++;
        } else {
          const bottom = this.ceilingBottomAt(x, z);
          if (bottom < 8 || this.get(x, bottom - 1, z) !== AIR) continue;
          if (this.isShardNear(x, bottom, z, 2)) continue;
          this.buildCeilingProp(biome.id, x, bottom, z, rng);
          placed++;
        }
      }
    }
  }

  buildFloorProp(id, x, top, z, rng) {
    const put = (px, py, pz, block) => {
      if (this.get(px, py, pz) === AIR) this.set(px, py, pz, block);
    };
    if (id === 'mossvale') {
      const h = rng.int(3, 5);
      for (let i = 1; i <= h; i++) put(x, top + i, z, 4);
      for (let ox = -1; ox <= 1; ox++) {
        for (let oz = -1; oz <= 1; oz++) {
          if (Math.abs(ox) + Math.abs(oz) < 2) put(x + ox, top + h + 1, z + oz, 3);
        }
      }
      put(x, top + h + 2, z, 4);
    } else if (id === 'amberfen') {
      for (let ox = 0; ox < 2; ox++) for (let oz = 0; oz < 2; oz++) put(x + ox, top + 1, z + oz, 1);
      put(x, top + 2, z, 2);
      put(x, top + 3, z, 2);
    } else if (id === 'cinderreach') {
      const h = rng.int(2, 4);
      for (let i = 1; i <= h; i++) put(x, top + i, z, 8);
      put(x, top + h + 1, z, 7);
    } else if (id === 'palewash') {
      const h = rng.int(2, 3);
      for (let i = 1; i <= h; i++) {
        put(x, top + i, z, 5);
        put(x + 1, top + i, z, 6);
      }
    }
  }

  buildCeilingProp(id, x, bottom, z, rng) {
    const put = (px, py, pz, block) => {
      if (this.get(px, py, pz) === AIR) this.set(px, py, pz, block);
    };
    if (id === 'gloamwood') {
      const h = rng.int(2, 3);
      for (let i = 1; i <= h; i++) put(x, bottom - i, z, 10);
      for (let ox = -1; ox <= 1; ox++) {
        for (let oz = -1; oz <= 1; oz++) {
          if (Math.abs(ox) + Math.abs(oz) < 2) put(x + ox, bottom - h - 1, z + oz, 9);
        }
      }
      put(x, bottom - h - 2, z, 10);
    } else if (id === 'emberdrift') {
      const h = rng.int(1, 3);
      for (let i = 1; i <= h; i++) put(x, bottom - i, z, 11);
      put(x + 1, bottom - 1, z, 12);
      put(x, bottom - 1, z + 1, 12);
      put(x, bottom - h - 1, z, 12);
    } else if (id === 'rimehollow') {
      const h = rng.int(2, 4);
      for (let i = 1; i <= h; i++) put(x, bottom - i, z, 13);
      put(x + 1, bottom - h + 1, z, 14);
      put(x, bottom - h + 1, z + 1, 14);
    } else if (id === 'voidsilt') {
      const h = rng.int(2, 4);
      for (let i = 1; i <= h; i++) put(x, bottom - i, z, 16);
      put(x + 1, bottom - 1, z, 15);
    }
  }

  isShardNear(x, y, z, r) {
    return this.shards.some((s) => Math.abs(s.x - x) <= r && Math.abs(s.y - y) <= r && Math.abs(s.z - z) <= r);
  }

  seedShards() {
    const rng = new Rng(this.seed * 3907 + 1234);
    const targets = [
      ['amberfen', 2], ['mossvale', 2], ['cinderreach', 2], ['palewash', 2],
      ['gloamwood', 2], ['emberdrift', 2], ['rimehollow', 2], ['voidsilt', 1],
    ];
    let total = 0;
    for (const [id, count] of targets) {
      const biome = biomeById(id);
      let placed = 0;
      for (let attempt = 0; attempt < 600 && placed < count; attempt++) {
        const a = rng.range(0, Math.PI * 2);
        const r = Math.sqrt(rng.next()) * 21;
        const x = Math.floor(CENTER_X + Math.cos(a) * r);
        const z = Math.floor(CENTER_Z + Math.sin(a) * r);
        if (x < 2 || z < 2 || x >= WORLD_X - 2 || z >= WORLD_Z - 2) continue;
        if (this.biomeAt(x, z, biome.island) !== id) continue;
        if (Math.hypot(x - CENTER_X, z - CENTER_Z) < 7) continue;
        if (this.shards.some((s) => Math.hypot(s.x - x, s.z - z) < 7)) continue;
        if (biome.island === 'floor') {
          const top = this.floorTopAt(x, z);
          if (top < 5 || this.get(x, top + 1, z) !== AIR) continue;
          this.set(x, top, z, SHARD_BLOCK);
          this.shards.push({ x, y: top, z, biome: id, island: 'floor', collected: false });
        } else {
          const bottom = this.ceilingBottomAt(x, z);
          if (bottom < 9 || this.get(x, bottom - 1, z) !== AIR) continue;
          this.set(x, bottom, z, SHARD_BLOCK);
          this.shards.push({ x, y: bottom, z, biome: id, island: 'ceiling', collected: false });
        }
        placed++;
        total++;
      }
    }
    // A relaxed second pass guarantees all fifteen shards exist even on an
    // unusual seed.
    if (total < TOTAL_SHARDS) {
      for (const biome of BIOMES) {
        for (let attempt = 0; attempt < 400 && total < TOTAL_SHARDS; attempt++) {
          if (this.shards.some((s) => s.biome === biome.id)) continue;
          const a = rng.range(0, Math.PI * 2);
          const r = Math.sqrt(rng.next()) * 22;
          const x = Math.floor(CENTER_X + Math.cos(a) * r);
          const z = Math.floor(CENTER_Z + Math.sin(a) * r);
          if (x < 2 || z < 2 || x >= WORLD_X - 2 || z >= WORLD_Z - 2) continue;
          if (this.biomeAt(x, z, biome.island) !== biome.id) continue;
          const top = this.floorTopAt(x, z);
          if (biome.island === 'floor' && top > 5) {
            this.set(x, top, z, SHARD_BLOCK);
            this.shards.push({ x, y: top, z, biome: biome.id, island: 'floor', collected: false });
            total++;
          } else if (biome.island === 'ceiling') {
            const bottom = this.ceilingBottomAt(x, z);
            if (bottom > 9) {
              this.set(x, bottom, z, SHARD_BLOCK);
              this.shards.push({ x, y: bottom, z, biome: biome.id, island: 'ceiling', collected: false });
              total++;
            }
          }
        }
      }
    }
    this.shards.sort((a, b) => a.island.localeCompare(b.island) || a.biome.localeCompare(b.biome) || a.z - b.z || a.x - b.x);
  }

  findSpawn() {
    let best = null;
    for (let r = 0; r < 14; r++) {
      for (let dz = -r; dz <= r; dz++) {
        for (let dx = -r; dx <= r; dx++) {
          if (Math.max(Math.abs(dx), Math.abs(dz)) !== r) continue;
          const x = CENTER_X + dx;
          const z = CENTER_Z + 4 + dz;
          const top = this.floorTopAt(x, z);
          if (top < 8) continue;
          if (this.get(x, top + 1, z) !== AIR || this.get(x, top + 2, z) !== AIR) continue;
          if (this.get(x, top, z) === SHARD_BLOCK) continue;
          if (dx * dx + dz * dz < (best ? best.d : Infinity)) best = { x, z, y: top, d: dx * dx + dz * dz };
        }
      }
    }
    if (best) this.spawn = { x: best.x + 0.5, y: best.y + 1, z: best.z + 0.5 };
  }

  uncollectedShards() {
    return this.shards.filter((s) => !s.collected);
  }

  remainingShards() {
    return this.shards.filter((s) => !s.collected).length;
  }

  collectShardAt(x, y, z) {
    const shard = this.shards.find((s) => !s.collected && s.x === x && s.y === y && s.z === z);
    if (!shard) return null;
    shard.collected = true;
    this.set(x, y, z, AIR);
    return shard;
  }

  // The lowest floor column near a point; used for mobs and staged scenes.
  nearestFloorColumn(x, z, radius = 4) {
    let best = null;
    for (let dz = -radius; dz <= radius; dz++) {
      for (let dx = -radius; dx <= radius; dx++) {
        const top = this.floorTopAt(x + dx, z + dz);
        if (top < 8) continue;
        const d = dx * dx + dz * dz;
        if (!best || d < best.d) best = { x: x + dx, z: z + dz, top, d };
      }
    }
    return best;
  }

  nearestCeilingColumn(x, z, radius = 6) {
    let best = null;
    for (let dz = -radius; dz <= radius; dz++) {
      for (let dx = -radius; dx <= radius; dx++) {
        const bottom = this.ceilingBottomAt(x + dx, z + dz);
        if (bottom < 10) continue;
        const d = dx * dx + dz * dz;
        if (!best || d < best.d) best = { x: x + dx, z: z + dz, bottom, d };
      }
    }
    return best;
  }
}
