// Deterministic, seed-driven randomness for Upfall.
// Everything the world does is a pure function of the seed, so the same
// number always builds the same two islands.

export function hash32(a, b = 0, c = 0, d = 0) {
  let h = 0x9e3779b9 ^ (a | 0);
  h = Math.imul(h ^ (h >>> 16), 0x21f0aaad);
  h = Math.imul(h ^ (h >>> 15), 0x735a2d97);
  h = Math.imul(h ^ (b | 0), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  h = Math.imul(h ^ (c | 0), 0x27d4eb2f);
  h = Math.imul(h ^ (h >>> 16), 0x165667b1);
  h = Math.imul(h ^ (d | 0), 0x9e3779b1);
  h ^= h >>> 15;
  return h >>> 0;
}

export function randUnit(a, b = 0, c = 0, d = 0) {
  return hash32(a, b, c, d) / 4294967296;
}

// Smooth 2D value noise in [0, 1], deterministic across platforms.
export function valueNoise2(seed, x, z) {
  const xi = Math.floor(x);
  const zi = Math.floor(z);
  const fx = x - xi;
  const fz = z - zi;
  const ux = fx * fx * (3 - 2 * fx);
  const uz = fz * fz * (3 - 2 * fz);
  const a = randUnit(seed, xi, zi);
  const b = randUnit(seed, xi + 1, zi);
  const c = randUnit(seed, xi, zi + 1);
  const d = randUnit(seed, xi + 1, zi + 1);
  const ab = a + (b - a) * ux;
  const cd = c + (d - c) * ux;
  return ab + (cd - ab) * uz;
}

export function fbm2(seed, x, z, octaves = 4) {
  let total = 0;
  let amp = 0.5;
  let norm = 0;
  let fx = x;
  let fz = z;
  for (let i = 0; i < octaves; i++) {
    total += valueNoise2(seed + i * 1013, fx, fz) * amp;
    norm += amp;
    amp *= 0.5;
    fx *= 2.03;
    fz *= 2.03;
  }
  return total / norm;
}

// A tiny stateful generator for scattering props, shards and mobs.
export class Rng {
  constructor(seed) {
    this.state = (seed | 0) >>> 0 || 0x1a2b3c4d;
  }

  next() {
    let t = (this.state += 0x6d2b79f5);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  range(min, max) {
    return min + (max - min) * this.next();
  }

  int(min, max) {
    return Math.floor(this.range(min, max + 1));
  }

  pick(list) {
    return list[Math.floor(this.next() * list.length) % list.length];
  }

  chance(p) {
    return this.next() < p;
  }
}
