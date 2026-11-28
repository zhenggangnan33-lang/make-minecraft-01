// The creatures of Upfall: drifting Riftmoths, harmless Lumenmites and hopping Cinderlings.
// They are simple low-poly bodies built from primitives, animated in place.
import { CREATURES, TUNING } from "./config.js";
import { mulberry32 } from "./rng.js";

const THREE = globalThis.THREE;

const BY_KEY = Object.fromEntries(CREATURES.map((c) => [c.key, c]));

function makeBody(def) {
  const group = new THREE.Group();
  const size = def.size;

  const bodyMat = new THREE.MeshLambertMaterial({ color: def.colour, flatShading: true });
  const body = new THREE.Mesh(new THREE.IcosahedronGeometry(size, 0), bodyMat);
  body.scale.set(0.9, 0.7, 1.2);
  group.add(body);

  const eyeMat = new THREE.MeshBasicMaterial({ color: def.glow });
  for (const sx of [-1, 1]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(size * 0.16, 6, 5), eyeMat);
    eye.position.set(sx * size * 0.34, size * 0.14, size * 0.62);
    group.add(eye);
  }

  const wingMat = new THREE.MeshBasicMaterial({
    color: def.glow,
    transparent: true,
    opacity: def.hostile ? 0.2 : 0.34,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const wings = [];
  for (const sx of [-1, 1]) {
    const wing = new THREE.Mesh(new THREE.PlaneGeometry(size * 1.5, size * 0.72), wingMat);
    wing.position.set(sx * size * 0.62, size * 0.18, 0);
    group.add(wing);
    wings.push({ mesh: wing, sign: sx });
  }

  const halo = new THREE.Mesh(
    new THREE.SphereGeometry(size * 1.35, 10, 8),
    new THREE.MeshBasicMaterial({
      color: def.glow,
      transparent: true,
      opacity: def.hostile ? 0.04 : 0.07,
      depthWrite: false,
    })
  );
  group.add(halo);

  return { group, wings, body, halo };
}

export class Creatures {
  constructor(scene, world, seed) {
    this.scene = scene;
    this.world = world;
    this.seed = seed;
    this.list = [];
    this.root = new THREE.Group();
    scene.add(this.root);
    this.spawnAll();
  }

  spawn(key, x, y, z) {
    const def = BY_KEY[key];
    if (!def) return null;
    const built = makeBody(def);
    built.group.position.set(x, y, z);
    this.root.add(built.group);
    const creature = {
      key,
      def,
      pos: new THREE.Vector3(x, y, z),
      home: new THREE.Vector3(x, y, z),
      vel: new THREE.Vector3(),
      phase: Math.random() * Math.PI * 2,
      built,
      ttl: Infinity,
    };
    this.list.push(creature);
    return creature;
  }

  spawnAll() {
    const rnd = mulberry32(this.seed + 977);
    const cx = TUNING.worldX / 2;
    const cz = TUNING.worldZ / 2;
    const gapLow = TUNING.gapBottom;
    const gapHigh = TUNING.gapTop;

    for (let i = 0; i < 16; i++) {
      const a = rnd() * Math.PI * 2;
      const r = 5 + rnd() * 16;
      const x = cx + Math.cos(a) * r;
      const z = cz + Math.sin(a) * r;
      const y = gapLow + rnd() * (gapHigh - gapLow);
      this.spawn("riftmoth", x, y, z);
    }

    for (let i = 0; i < 10; i++) {
      const a = rnd() * Math.PI * 2;
      const r = 6 + rnd() * 14;
      const x = cx + Math.cos(a) * r;
      const z = cz + Math.sin(a) * r;
      const surface = this.world.standHeight(Math.floor(x), Math.floor(z), -1);
      if (surface === null) continue;
      this.spawn("lumenmite", x, surface + 0.9 + rnd() * 1.6, z);
    }

    for (let i = 0; i < 8; i++) {
      const a = rnd() * Math.PI * 2;
      const r = 8 + rnd() * 13;
      const x = cx + Math.cos(a) * r;
      const z = cz + Math.sin(a) * r;
      const surface = this.world.standHeight(Math.floor(x), Math.floor(z), -1);
      if (surface === null) continue;
      this.spawn("cinderling", x, surface + 0.4, z);
    }
  }

  // Hostile creatures close enough to bite the player this frame.
  threatNear(point, radius) {
    for (const c of this.list) {
      if (!c.def.hostile) continue;
      if (c.pos.distanceToSquared(point) < radius * radius) return c;
    }
    return null;
  }

  update(dt, player, time) {
    const target = new THREE.Vector3(player.pos.x, player.pos.y + 1.0, player.pos.z);
    for (const c of this.list) {
      c.phase += dt * (c.key === "riftmoth" ? 2.4 : 3.6);
      const b = c.built;

      if (c.key === "riftmoth") {
        const far = c.pos.distanceTo(target);
        const chase = far < 18;
        const desired = new THREE.Vector3();
        if (chase) {
          desired.copy(target).sub(c.pos).normalize().multiplyScalar(2.2);
        } else {
          desired.set(Math.cos(c.phase * 0.4), Math.sin(c.phase * 0.7) * 0.5, Math.sin(c.phase * 0.4)).multiplyScalar(1.1);
        }
        c.vel.lerp(desired, Math.min(1, dt * 1.1));
        c.pos.addScaledVector(c.vel, dt);
        c.pos.y += Math.sin(c.phase) * dt * 0.6;
        c.pos.y = Math.max(TUNING.gapBottom - 1, Math.min(TUNING.gapTop + 1, c.pos.y));
      } else if (c.key === "lumenmite") {
        c.pos.x = c.home.x + Math.cos(c.phase * 0.6) * 0.9;
        c.pos.z = c.home.z + Math.sin(c.phase * 0.45) * 0.9;
        c.pos.y = c.home.y + Math.sin(c.phase * 0.9) * 0.35;
      } else {
        const dx = target.x - c.pos.x;
        const dz = target.z - c.pos.z;
        const dist = Math.hypot(dx, dz);
        if (dist < 12) {
          const step = (2.6 * dt) / Math.max(0.001, dist);
          c.pos.x += dx * step;
          c.pos.z += dz * step;
        } else {
          c.pos.x += Math.cos(c.phase * 0.5) * dt * 0.8;
          c.pos.z += Math.sin(c.phase * 0.5) * dt * 0.8;
        }
        const floor = this.world.standHeight(Math.floor(c.pos.x), Math.floor(c.pos.z), -1);
        if (floor !== null) c.pos.y = floor + 0.4 + Math.abs(Math.sin(c.phase)) * 0.3;
      }

      b.group.position.copy(c.pos);
      b.group.rotation.y += dt * (c.def.hostile ? 0.5 : 0.9);

      for (const w of b.wings) {
        w.mesh.rotation.z = w.sign * Math.sin(c.phase * 3) * 0.6;
        w.mesh.rotation.x = Math.cos(c.phase * 3) * 0.3;
      }
      b.halo.material.opacity = (c.def.hostile ? 0.035 : 0.06) + Math.sin(c.phase * 2) * 0.02;
    }
  }
}
