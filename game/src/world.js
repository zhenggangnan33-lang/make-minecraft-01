// The voxel world: a flat Uint8Array of block ids plus the deterministic generation that
// hangs Underreach below the Rift and The Upfall above it, in six named biomes.
import { BLOCK, BIOMES, TUNING } from "./config.js";
import { fbm2, scatter } from "./rng.js";

const SX = TUNING.worldX;
const SY = TUNING.worldY;
const SZ = TUNING.worldZ;
const CX = SX / 2;
const CZ = SZ / 2;

export class World {
  constructor(seed) {
    this.seed = seed >>> 0;
    this.sizeX = SX;
    this.sizeY = SY;
    this.sizeZ = SZ;
    this.data = new Uint8Array(SX * SY * SZ);
    this.shardCells = new Map();
    this.driftstones = [];
    // Recorded while the columns are built: the walkable surface of each island.
    this.floorTop = new Int16Array(SX * SZ).fill(-1);
    this.ceilingBottom = new Int16Array(SX * SZ).fill(-1);
    this.generate();
  }

  index(x, y, z) {
    return x + SX * (z + SZ * y);
  }

  inside(x, y, z) {
    return x >= 0 && y >= 0 && z >= 0 && x < SX && y < SY && z < SZ;
  }

  get(x, y, z) {
    if (!this.inside(x, y, z)) return BLOCK.AIR;
    return this.data[this.index(x, y, z)];
  }

  set(x, y, z, id) {
    if (!this.inside(x, y, z)) return;
    this.data[this.index(x, y, z)] = id;
  }

  solidAt(x, y, z) {
    return this.get(x, y, z) !== BLOCK.AIR;
  }

  // ---------- generation ----------

  generate() {
    const seed = this.seed;
    for (let z = 0; z < SZ; z++) {
      for (let x = 0; x < SX; x++) {
        this.column(x, z, -1, seed);
        this.column(x, z, 1, seed);
      }
    }
    this.placeShards();
    this.placeDriftstones();
    this.placeSpires(seed);
  }

  // side -1 is the floor island, side +1 the ceiling island.
  column(x, z, side, seed) {
    const dx = x - CX;
    const dz = z - CZ;
    const dist = Math.hypot(dx, dz);
    const edgeSeed = seed + (side < 0 ? 11 : 29);
    const edge = 25 + (fbm2(x * 0.07, z * 0.07, edgeSeed, 3) - 0.5) * 12;
    if (dist > edge) return;

    const biome = this.biomeAt(x, z, side);
    const relief = (fbm2(x * 0.045, z * 0.045, seed + (side < 0 ? 3 : 7), 4) - 0.5) * 5;
    const base = side < 0 ? TUNING.floorSurface : TUNING.ceilingSurface;
    const thickness = 4 + Math.round(fbm2(x * 0.09, z * 0.09, seed + 19, 2) * 4);
    const taper = dist > edge - 3 ? 2 : 0;
    const surface = Math.round(base + relief);

    for (let i = 0; i < thickness - taper; i++) {
      const y = side < 0 ? surface - i : surface + i;
      if (y < 1 || y >= SY - 1) continue;
      let id = i === 0 ? biome.top : i < 3 ? biome.sub : biome.deep;
      if (i > 0 && scatter(x, y, z, seed + 61) < biome.accentChance) id = biome.accent;
      if (i > 1 && scatter(x, y, z, seed + 71) < 0.03) id = BLOCK.RIFTSHALE;
      this.set(x, y, z, id);
      if (i === 0) {
        const cell = x + SX * z;
        if (side < 0) this.floorTop[cell] = y;
        else this.ceilingBottom[cell] = y;
      }
    }
  }

  biomeAt(x, z, side) {
    const angle = Math.atan2(z - CZ, x - CX);
    const sector = Math.floor(((angle + Math.PI) / (Math.PI * 2)) * 3) % 3;
    const pool = BIOMES.filter((b) => b.side === side);
    return pool[sector] ?? pool[0];
  }

  setShard(x, y, z, biomeName) {
    this.set(x, y, z, BLOCK.AMBERGLASS);
    this.shardCells.set(`${x},${y},${z}`, biomeName);
  }

  placeShards() {
    // One Emberglass shard per biome, buried just under its surface, at a fixed bearing.
    for (const biome of BIOMES) {
      const pool = BIOMES.filter((b) => b.side === biome.side);
      const sector = pool.indexOf(biome);
      const angle = -Math.PI + (sector + 0.5) * (Math.PI * 2 / 3);
      const radius = 15;
      const x = Math.round(CX + Math.cos(angle) * radius);
      const z = Math.round(CZ + Math.sin(angle) * radius);
      if (biome.side < 0) {
        for (let y = SY - 2; y > 0; y--) {
          if (this.solidAt(x, y, z)) {
            this.setShard(x, Math.max(1, y - 1), z, biome.name);
            break;
          }
        }
      } else {
        for (let y = 1; y < SY - 1; y++) {
          if (this.solidAt(x, y, z)) {
            this.setShard(x, Math.min(SY - 2, y + 1), z, biome.name);
            break;
          }
        }
      }
    }
  }

  placeDriftstones() {
    // Small floating shelves in the Rift: a place to catch your breath mid-flip.
    const spots = [
      [-14, 0.35, -6], [-6, 0.62, 12], [9, 0.42, -13],
      [14, 0.68, 5], [1, 0.5, -2], [-11, 0.72, -14],
    ];
    for (const [ox, t, oz] of spots) {
      const y = Math.round(TUNING.gapBottom + (TUNING.gapTop - TUNING.gapBottom) * t);
      const x = Math.round(CX + ox);
      const z = Math.round(CZ + oz);
      for (let dx = -1; dx <= 1; dx++) {
        for (let dz = -1; dz <= 1; dz++) {
          if (Math.abs(dx) + Math.abs(dz) > 1) continue;
          this.set(x + dx, y, z + dz, BLOCK.RIFTSHALE);
        }
      }
      this.set(x, y + 1, z, BLOCK.LUMENMOSS);
      this.driftstones.push({ x, y: y + 1, z });
    }
  }

  placeSpires(seed) {
    // A few pillars and hanging roots break the silhouette, so each island reads as terrain.
    for (let i = 0; i < 9; i++) {
      const a = scatter(i, 3, 7, seed) * Math.PI * 2;
      const r = 7 + scatter(i, 9, 2, seed) * 12;
      const x = Math.round(CX + Math.cos(a) * r);
      const z = Math.round(CZ + Math.sin(a) * r);
      const side = scatter(i, 5, 11, seed) < 0.5 ? -1 : 1;
      const up = this.surfaceOf(x, z, side);
      if (up === null) continue;
      const height = 2 + Math.floor(scatter(i, 13, 17, seed) * 4);
      for (let h = 1; h <= height; h++) {
        const y = side < 0 ? up + h : up - h;
        if (y < 1 || y >= SY - 1) break;
        if (this.solidAt(x, y, z)) break;
        this.set(x, y, z, side < 0 ? BLOCK.PALEWOOD : BLOCK.HANGROOT);
      }
    }
  }

  surfaceOf(x, z, side) {
    if (x < 0 || z < 0 || x >= SX || z >= SZ) return null;
    const cell = x + SX * z;
    const recorded = side < 0 ? this.floorTop[cell] : this.ceilingBottom[cell];
    return recorded < 0 ? null : recorded;
  }

  // Where a player stands on this island near a column, or null over the Rift.
  standHeight(x, z, side) {
    const y = this.surfaceOf(x, z, side);
    if (y === null) return null;
    return side < 0 ? y + 1 : y - 1;
  }

  shardAt(x, y, z) {
    return this.shardCells.get(`${x},${y},${z}`) ?? null;
  }

  takeShard(x, y, z) {
    const name = this.shardCells.get(`${x},${y},${z}`);
    if (name) this.shardCells.delete(`${x},${y},${z}`);
    return name ?? null;
  }
}
