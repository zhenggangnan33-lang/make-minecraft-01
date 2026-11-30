// The five living things of the two islands.
// Loamgrazers and Cinderlings wander the floor; Glimmerwisps and Riftmoths fly;
// the Aether Leech hunts the player and drinks the clock when it gets close.

import { Rng } from './random.js';
import { CENTER_X, CENTER_Z } from './world.js';

const THREE = globalThis.THREE;

export const MOB_KINDS = {
  loamgrazer: { name: 'Loamgrazer', behaviour: 'wander-floor', speed: 1.25, size: 1 },
  cinderling: { name: 'Cinderling', behaviour: 'wander-floor', speed: 1.9, size: 0.8 },
  glimmerwisp: { name: 'Glimmerwisp', behaviour: 'fly-orbit', speed: 1.4, size: 0.7 },
  riftmoth: { name: 'Riftmoth', behaviour: 'fly-eight', speed: 2.2, size: 1.5 },
  aetherleech: { name: 'Aether Leech', behaviour: 'hunt', speed: 2.35, size: 1.2 },
};

function lambert(color, emissive = 0x000000) {
  return new THREE.MeshLambertMaterial({ color, emissive, flatShading: true });
}

function glow(color, opacity = 1) {
  return new THREE.MeshBasicMaterial({ color, transparent: opacity < 1, opacity });
}

function box(w, h, d, material, x = 0, y = 0, z = 0) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
  mesh.position.set(x, y, z);
  return mesh;
}

function buildLoamgrazer() {
  const root = new THREE.Group();
  const hide = lambert(0x6f9d54);
  const belly = lambert(0xc4d98a);
  const hoof = lambert(0x31452a);
  root.add(box(1.25, 0.72, 0.86, hide, 0, 0.2, 0));
  root.add(box(1.05, 0.3, 0.7, belly, 0, -0.18, 0));
  const head = box(0.56, 0.52, 0.55, hide, 0.72, 0.36, 0);
  root.add(head);
  root.add(box(0.12, 0.12, 0.12, glow(0xffd36a), 0.86, 0.45, 0.2));
  root.add(box(0.12, 0.12, 0.12, glow(0xffd36a), 0.86, 0.45, -0.2));
  root.add(box(0.18, 0.28, 0.18, hoof, 0.56, 0.7, 0.15));
  root.add(box(0.18, 0.28, 0.18, hoof, 0.56, 0.7, -0.15));
  const legs = [];
  for (const [x, z] of [[-0.42, 0.28], [-0.42, -0.28], [0.42, 0.28], [0.42, -0.28]]) {
    const leg = box(0.18, 0.55, 0.18, hoof, x, -0.4, z);
    legs.push(leg);
    root.add(leg);
  }
  root.userData.legs = legs;
  return root;
}

function buildCinderling() {
  const root = new THREE.Group();
  const coal = lambert(0x552a26);
  const ember = glow(0xff8a3c);
  root.add(box(0.82, 0.68, 0.82, coal, 0, 0, 0));
  root.add(box(0.1, 0.5, 0.12, ember, 0.4, 0.02, 0.16));
  root.add(box(0.12, 0.42, 0.1, ember, -0.36, -0.06, -0.14));
  root.add(box(0.14, 0.14, 0.14, glow(0xffe08a), 0.22, 0.2, 0.43));
  root.add(box(0.14, 0.14, 0.14, glow(0xffe08a), -0.22, 0.2, 0.43));
  root.add(box(0.56, 0.16, 0.56, lambert(0x301512), 0, 0.42, 0));
  const legs = [];
  for (const [x, z] of [[-0.25, 0.25], [-0.25, -0.25], [0.25, 0.25], [0.25, -0.25]]) {
    const leg = box(0.12, 0.28, 0.12, coal, x, -0.44, z);
    legs.push(leg);
    root.add(leg);
  }
  root.userData.legs = legs;
  return root;
}

function buildGlimmerwisp() {
  const root = new THREE.Group();
  const core = new THREE.Mesh(new THREE.IcosahedronGeometry(0.4, 1), glow(0x9ef5ff));
  root.add(core);
  const halo = new THREE.Mesh(new THREE.IcosahedronGeometry(0.62, 1), glow(0x68d8ff, 0.22));
  root.add(halo);
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2;
    const mote = box(0.13, 0.13, 0.13, glow(0xdcffff), Math.cos(a) * 0.72, -0.2, Math.sin(a) * 0.72);
    mote.userData.phase = a;
    root.add(mote);
  }
  root.userData.core = core;
  root.userData.halo = halo;
  return root;
}

function buildRiftmoth() {
  const root = new THREE.Group();
  const body = lambert(0x36284f);
  root.add(box(0.5, 0.4, 1.3, body, 0, 0, 0));
  root.add(box(0.42, 0.36, 0.42, lambert(0x493566), 0, 0.02, 0.8));
  root.add(box(0.12, 0.14, 0.12, glow(0xe38bff), 0.14, 0.1, 1.02));
  root.add(box(0.12, 0.14, 0.12, glow(0xe38bff), -0.14, 0.1, 1.02));
  const left = new THREE.Group();
  const right = new THREE.Group();
  const wingMat = new THREE.MeshLambertMaterial({
    color: 0x5a3a75, transparent: true, opacity: 0.82, side: THREE.DoubleSide, flatShading: true,
  });
  const lw = box(1.5, 0.05, 1.0, wingMat, -0.8, 0, 0);
  const rw = box(1.5, 0.05, 1.0, wingMat, 0.8, 0, 0);
  left.add(lw);
  right.add(rw);
  left.position.set(-0.2, 0.18, 0);
  right.position.set(0.2, 0.18, 0);
  root.add(left, right);
  root.userData.leftWing = left;
  root.userData.rightWing = right;
  root.userData.trail = [
    box(0.09, 0.09, 0.09, glow(0xb66bff), 0.2, 0.05, -0.8),
    box(0.07, 0.07, 0.07, glow(0xb66bff), -0.24, 0.02, -1.05),
  ];
  for (const t of root.userData.trail) root.add(t);
  return root;
}

function buildLeech() {
  const root = new THREE.Group();
  const flesh = lambert(0x3a1d3f);
  const pale = lambert(0xb98cbc);
  const core = glow(0xff4f9a);
  root.add(box(0.9, 0.9, 1.15, flesh, 0, 0, 0.2));
  root.add(box(0.75, 0.75, 0.9, pale, 0, 0.05, 1.15));
  root.add(box(0.85, 0.55, 0.35, core, 0, 0, 1.66));
  root.add(box(0.16, 0.16, 0.16, glow(0xffd4e8), 0.22, 0.2, 1.28));
  root.add(box(0.16, 0.16, 0.16, glow(0xffd4e8), -0.22, 0.2, 1.28));
  const tail = [];
  for (let i = 0; i < 3; i++) {
    const seg = box(0.6 - i * 0.12, 0.6 - i * 0.12, 0.6, flesh, 0, 0, -0.75 - i * 0.62);
    tail.push(seg);
    root.add(seg);
  }
  root.userData.tail = tail;
  root.userData.aura = new THREE.Mesh(new THREE.SphereGeometry(1.25, 12, 8), glow(0xff3f8f, 0.09));
  root.add(root.userData.aura);
  return root;
}

const BUILDERS = {
  loamgrazer: buildLoamgrazer,
  cinderling: buildCinderling,
  glimmerwisp: buildGlimmerwisp,
  riftmoth: buildRiftmoth,
  aetherleech: buildLeech,
};

export class MobManager {
  constructor(world, scene, seed = 7) {
    this.world = world;
    this.scene = scene;
    this.rng = new Rng(seed * 7331 + 99);
    this.group = new THREE.Group();
    this.group.name = 'mobs';
    scene.add(this.group);
    this.mobs = [];
    this.time = 0;
    this.spawnAll();
  }

  addMob(kind, x, y, z) {
    const mesh = BUILDERS[kind]();
    mesh.position.set(x, y, z);
    const scale = MOB_KINDS[kind].size;
    mesh.scale.setScalar(scale);
    this.group.add(mesh);
    const mob = {
      kind,
      mesh,
      home: new THREE.Vector3(x, y, z),
      targetAngle: this.rng.range(0, Math.PI * 2),
      timer: this.rng.range(0, 2),
      phase: this.rng.range(0, Math.PI * 2),
      speed: MOB_KINDS[kind].speed,
      drainCooldown: 0,
    };
    this.mobs.push(mob);
    return mob;
  }

  spawnAll() {
    const floorSpots = [
      [CENTER_X - 12, CENTER_Z + 9], [CENTER_X + 11, CENTER_Z - 7],
      [CENTER_X - 6, CENTER_Z - 13], [CENTER_X + 14, CENTER_Z + 10],
    ];
    for (let i = 0; i < 2; i++) {
      const c = this.world.nearestFloorColumn(floorSpots[i][0], floorSpots[i][1], 5);
      if (c) this.addMob('loamgrazer', c.x + 0.5, c.top + 1.65, c.z + 0.5);
    }
    for (let i = 2; i < 4; i++) {
      const c = this.world.nearestFloorColumn(floorSpots[i][0], floorSpots[i][1], 5);
      if (c) this.addMob('cinderling', c.x + 0.5, c.top + 1.15, c.z + 0.5);
    }
    const ceilingSpots = [
      [CENTER_X - 10, CENTER_Z + 8], [CENTER_X + 12, CENTER_Z - 5], [CENTER_X + 2, CENTER_Z + 14],
    ];
    for (let i = 0; i < 2; i++) {
      const c = this.world.nearestCeilingColumn(ceilingSpots[i][0], ceilingSpots[i][1], 6);
      if (c) this.addMob('glimmerwisp', c.x + 0.5, c.bottom - 3.2, c.z + 0.5);
    }
    this.addMob('riftmoth', CENTER_X + 2, 42, CENTER_Z - 3);
    const ceilingLeech = this.world.nearestCeilingColumn(CENTER_X - 3, CENTER_Z - 8, 6);
    this.addMob('aetherleech', CENTER_X - 4, 46, CENTER_Z - 6);
    this.addMob('aetherleech', ceilingLeech ? ceilingLeech.x + 0.5 : CENTER_X + 5, 44, ceilingLeech ? ceilingLeech.z + 0.5 : CENTER_Z + 2);
  }

  reset() {
    for (const mob of this.mobs) this.group.remove(mob.mesh);
    this.mobs.length = 0;
    this.time = 0;
    this.spawnAll();
  }

  update(dt, player, callbacks = {}) {
    this.time += dt;
    const t = this.time;
    for (const mob of this.mobs) {
      if (mob.kind === 'loamgrazer' || mob.kind === 'cinderling') this.updateWanderer(mob, dt, t);
      else if (mob.kind === 'glimmerwisp') this.updateWisp(mob, dt, t);
      else if (mob.kind === 'riftmoth') this.updateMoth(mob, dt, t);
      else if (mob.kind === 'aetherleech') this.updateLeech(mob, dt, t, player, callbacks);
    }
  }

  nearestLeech(player) {
    let best = null;
    for (const mob of this.mobs) {
      if (mob.kind !== 'aetherleech') continue;
      const d = mob.mesh.position.distanceTo(player.position);
      if (!best || d < best.d) best = { mob, d };
    }
    return best;
  }

  updateWanderer(mob, dt, t) {
    const p = mob.mesh.position;
    mob.timer -= dt;
    if (mob.timer <= 0) {
      mob.timer = this.rng.range(2.4, 5.5);
      mob.targetAngle += this.rng.range(-2.2, 2.2);
      if (this.rng.chance(0.18)) mob.targetAngle = this.rng.range(0, Math.PI * 2);
    }
    const move = mob.speed * dt;
    const nx = p.x + Math.cos(mob.targetAngle) * move;
    const nz = p.z + Math.sin(mob.targetAngle) * move;
    const top = this.world.floorTopAt(Math.floor(nx), Math.floor(nz));
    const here = this.world.floorTopAt(Math.floor(p.x), Math.floor(p.z));
    if (top > 0 && here > 0 && Math.abs(top - here) <= 1 && this.world.biomeAt(Math.floor(nx), Math.floor(nz), 'floor')) {
      p.x = nx;
      p.z = nz;
      const lift = mob.kind === 'cinderling' ? 1.15 : 1.65;
      const hop = mob.kind === 'cinderling' ? Math.max(0, Math.sin(t * 7 + mob.phase)) * 0.28 : 0;
      p.y += (top + 1 + lift + hop - p.y) * Math.min(1, 8 * dt);
      mob.mesh.rotation.y = -mob.targetAngle + Math.PI / 2;
      mob.mesh.rotation.z = Math.sin(t * (mob.kind === 'cinderling' ? 10 : 6) + mob.phase) * 0.08;
      const legs = mob.mesh.userData.legs || [];
      legs.forEach((leg, i) => {
        leg.rotation.x = Math.sin(t * 7 + mob.phase + i * Math.PI * 0.5) * 0.55;
      });
    } else {
      mob.targetAngle += Math.PI * (0.7 + this.rng.next());
    }
  }

  updateWisp(mob, dt, t) {
    const p = mob.mesh.position;
    const home = mob.home;
    const top = this.world.ceilingBottomAt(Math.floor(home.x), Math.floor(home.z));
    const ceilingY = top > 0 ? top : home.y + 4;
    p.x = home.x + Math.cos(t * 0.55 + mob.phase) * 4.4;
    p.z = home.z + Math.sin(t * 0.47 + mob.phase) * 4.4;
    p.y = ceilingY - 3.1 + Math.sin(t * 1.7 + mob.phase) * 0.7;
    mob.mesh.rotation.y = t * 0.7 + mob.phase;
    const core = mob.mesh.userData.core;
    if (core) core.scale.setScalar(1 + Math.sin(t * 4 + mob.phase) * 0.12);
    for (const child of mob.mesh.children) {
      if (child.userData.phase === undefined) continue;
      const a = child.userData.phase + t * 1.3;
      child.position.set(Math.cos(a) * 0.72, -0.2 + Math.sin(t * 2 + a) * 0.16, Math.sin(a) * 0.72);
    }
  }

  updateMoth(mob, dt, t) {
    const p = mob.mesh.position;
    p.x = CENTER_X + Math.sin(t * 0.31 + mob.phase) * 17;
    p.z = CENTER_Z + Math.sin(t * 0.19 + mob.phase * 2) * 11;
    p.y = 42 + Math.sin(t * 0.57 + mob.phase) * 3.4;
    mob.mesh.rotation.y = Math.sin(t * 0.31) * 0.8 + Math.PI / 2;
    const flap = Math.sin(t * 8.2 + mob.phase) * 0.75;
    if (mob.mesh.userData.leftWing) mob.mesh.userData.leftWing.rotation.z = flap;
    if (mob.mesh.userData.rightWing) mob.mesh.userData.rightWing.rotation.z = -flap;
    for (const tr of mob.mesh.userData.trail || []) tr.position.y = 0.05 + Math.sin(t * 3 + tr.position.z) * 0.08;
  }

  updateLeech(mob, dt, t, player, callbacks = {}) {
    const p = mob.mesh.position;
    const target = player.position;
    const dx = target.x - p.x;
    const dy = target.y - p.y;
    const dz = target.z - p.z;
    const dist = Math.hypot(dx, dy, dz);
    const hunting = dist < 38;

    if (hunting) {
      const speed = mob.speed * (dist < 7 ? 1.25 : 1);
      const step = Math.min(1, (speed * dt) / Math.max(0.001, dist));
      p.x += dx * step;
      p.y += dy * step;
      p.z += dz * step;
      mob.mesh.rotation.y = Math.atan2(dx, dz);
      mob.mesh.rotation.z = Math.sin(t * 5 + mob.phase) * 0.16;
      if (dist < 3.2) {
        mob.drainCooldown += dt;
        if (mob.drainCooldown > 0.18) {
          mob.drainCooldown = 0;
          if (callbacks.drain) callbacks.drain(0.7, mob);
        }
      }
      const aura = mob.mesh.userData.aura;
      if (aura) {
        aura.scale.setScalar(1 + Math.sin(t * 7) * 0.12 + (dist < 4 ? 0.25 : 0));
        aura.material.opacity = dist < 4 ? 0.2 : 0.08;
      }
    } else {
      const home = mob.home;
      p.x += (home.x + Math.cos(t * 0.6 + mob.phase) * 3 - p.x) * Math.min(1, 0.8 * dt);
      p.y += (home.y + Math.sin(t * 0.8 + mob.phase) * 1.4 - p.y) * Math.min(1, 0.8 * dt);
      p.z += (home.z + Math.sin(t * 0.5 + mob.phase) * 3 - p.z) * Math.min(1, 0.8 * dt);
      mob.mesh.rotation.y = t * 0.8 + mob.phase;
    }

    const tail = mob.mesh.userData.tail || [];
    tail.forEach((seg, i) => {
      seg.position.y = Math.sin(t * 4 + mob.phase - i * 0.8) * 0.12;
      seg.position.x = Math.sin(t * 3 + mob.phase - i * 0.7) * 0.1;
    });
  }

  dispose() {
    this.scene.remove(this.group);
    this.group.traverse((obj) => {
      if (obj.geometry) obj.geometry.dispose();
    });
  }
}
