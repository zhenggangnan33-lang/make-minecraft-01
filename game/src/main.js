// Upfall: a two-island voxel sandbox.
// This file owns the renderer, the run economy, mining and building, input,
// camera roll, particles, sound and the title / victory / failure flow.

import {
  World, BLOCKS, HOTBAR_BLOCKS, TOTAL_SHARDS, SHARD_BLOCK,
  biomeById, CENTER_X, CENTER_Z,
} from './world.js';
import { WorldMesh } from './mesher.js';
import { Player, PLAYER_HALF_H } from './player.js';
import { MobManager } from './mobs.js';
import { createHud, FEATS } from './hud.js';
import { stageShot, describeShot } from './shots.js';

const THREE = globalThis.THREE;
if (!THREE) throw new Error('three.min.js did not load');

// ------------------------------------------------------------------ setup --

const params = new URLSearchParams(location.search);
const rawSeed = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isFinite(rawSeed) && rawSeed !== 0 ? Math.abs(rawSeed) % 2147483647 : 7;
const shotParam = params.get('shot');
const shotName = describeShot(shotParam);
const shotMode = !!shotName;

const AETHER_MAX = 120;
const AETHER_DRAIN = 0.18;
const FLIP_COST = 12;
const MINE_COST = 0.3;
const PLACE_COST = 0.15;
const SHARD_GAIN = 10;
const MINE_TIME = 0.36;
const REACH = 6.2;

const canvas = document.getElementById('scene');
const renderer = new THREE.WebGLRenderer({
  canvas,
  antialias: true,
  alpha: true,
  powerPreference: 'high-performance',
});
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.setSize(window.innerWidth, window.innerHeight, false);
renderer.setClearColor(0x000000, 0);

const scene = new THREE.Scene();
scene.fog = new THREE.Fog(0x0b1723, 78, 215);

const camera = new THREE.PerspectiveCamera(72, window.innerWidth / window.innerHeight, 0.06, 500);

const hemi = new THREE.HemisphereLight(0xcdefff, 0x1b2230, 1.15);
scene.add(hemi);
const sun = new THREE.DirectionalLight(0xffe2b8, 1.4);
sun.position.set(42, 90, 55);
scene.add(sun);
const rim = new THREE.DirectionalLight(0x7fe8de, 0.5);
rim.position.set(-40, 30, -50);
scene.add(rim);

const hud = createHud();
document.getElementById('hud-seed').textContent = String(seed);

// A quiet drift of dust in the sky between the islands.
const dustCount = 420;
const dustPositions = new Float32Array(dustCount * 3);
const dustSpeeds = new Float32Array(dustCount);
for (let i = 0; i < dustCount; i++) {
  dustPositions[i * 3] = Math.random() * 84 - 10;
  dustPositions[i * 3 + 1] = 8 + Math.random() * 64;
  dustPositions[i * 3 + 2] = Math.random() * 84 - 10;
  dustSpeeds[i] = 0.15 + Math.random() * 0.5;
}
const dustGeometry = new THREE.BufferGeometry();
dustGeometry.setAttribute('position', new THREE.BufferAttribute(dustPositions, 3));
const dust = new THREE.Points(dustGeometry, new THREE.PointsMaterial({
  color: 0x9fd8d2, size: 0.18, transparent: true, opacity: 0.38, depthWrite: false,
}));
scene.add(dust);

// --------------------------------------------------------------- gameplay --

let world;
let worldMesh;
let player;
let mobs;
let shardGlows = new Map();
let glowTime = 0;

const state = {
  mode: 'title',
  aether: AETHER_MAX,
  shards: 0,
  mined: 0,
  placed: 0,
  flips: 0,
  timeSurvived: 0,
  feats: new Set(),
  shardIslands: new Set(),
  visitedCeiling: false,
  hotbarIndex: 0,
  mining: 0,
  miningKey: null,
  target: null,
  warning: '',
  hurt: 0,
  shake: 0,
  flipCooldown: 0,
  stagedMining: 0,
  shotFreeze: false,
  shotCam: null,
  locked: false,
  lastNow: 0,
};

const input = { forward: 0, strafe: 0, jump: false };
const keys = new Set();
let mouseLeft = false;
let frames = 0;

// --------------------------------------------------------------- particles --

class Particles {
  constructor(sceneRef) {
    this.group = new THREE.Group();
    sceneRef.add(this.group);
    this.geometry = new THREE.BoxGeometry(0.15, 0.15, 0.15);
    this.items = [];
    for (let i = 0; i < 110; i++) {
      const material = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true });
      const mesh = new THREE.Mesh(this.geometry, material);
      mesh.visible = false;
      this.group.add(mesh);
      this.items.push({ mesh, life: 0, maxLife: 1, vel: new THREE.Vector3() });
    }
    this.cursor = 0;
  }

  burst(x, y, z, color, count = 10, power = 3.2) {
    for (let i = 0; i < count; i++) {
      const item = this.items[this.cursor];
      this.cursor = (this.cursor + 1) % this.items.length;
      item.mesh.position.set(x, y, z);
      item.mesh.material.color.setHex(color);
      item.mesh.material.opacity = 1;
      item.mesh.scale.setScalar(0.5 + Math.random() * 0.9);
      item.mesh.visible = true;
      item.vel.set(
        (Math.random() - 0.5) * power,
        (Math.random() - 0.2) * power,
        (Math.random() - 0.5) * power,
      );
      item.life = 0.5 + Math.random() * 0.55;
      item.maxLife = item.life;
    }
  }

  update(dt) {
    for (const item of this.items) {
      if (!item.mesh.visible) continue;
      item.life -= dt;
      if (item.life <= 0) {
        item.mesh.visible = false;
        continue;
      }
      item.vel.y -= 9 * dt;
      item.mesh.position.addScaledVector(item.vel, dt);
      item.mesh.rotation.x += dt * 5;
      item.mesh.rotation.y += dt * 3.5;
      item.mesh.material.opacity = Math.max(0, item.life / item.maxLife);
      item.mesh.scale.multiplyScalar(Math.max(0.9, 1 - dt * 1.6));
    }
  }
}

const particles = new Particles(scene);

// ------------------------------------------------------------------ audio --

const sound = {
  ctx: null,
  master: null,
  init() {
    if (this.ctx) return;
    try {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) return;
      this.ctx = new Ctx();
      this.master = this.ctx.createGain();
      this.master.gain.value = 0.42;
      this.master.connect(this.ctx.destination);
    } catch {
      this.ctx = null;
    }
  },
  tone(freq, duration, type = 'sine', gain = 0.05, slide = 0) {
    if (!this.ctx) return;
    try {
      const t = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const amp = this.ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, t);
      if (slide) osc.frequency.exponentialRampToValueAtTime(Math.max(20, freq + slide), t + duration);
      amp.gain.setValueAtTime(gain, t);
      amp.gain.exponentialRampToValueAtTime(0.0001, t + duration);
      osc.connect(amp);
      amp.connect(this.master);
      osc.start(t);
      osc.stop(t + duration + 0.02);
    } catch { /* a muted tab is fine */ }
  },
  mine() { this.tone(150, 0.09, 'square', 0.035, -70); },
  place() { this.tone(310, 0.09, 'triangle', 0.05, 60); },
  flip() {
    this.tone(90, 0.55, 'sawtooth', 0.045, 340);
    this.tone(48, 0.5, 'sine', 0.08, 60);
  },
  shard() {
    this.tone(660, 0.2, 'sine', 0.06, 240);
    setTimeout(() => this.tone(990, 0.26, 'sine', 0.05, 180), 90);
  },
  feat() { this.tone(520, 0.16, 'triangle', 0.045, 120); },
  hurt() { this.tone(78, 0.22, 'sawtooth', 0.035, -30); },
  fail() {
    this.tone(180, 0.7, 'sawtooth', 0.05, -120);
    setTimeout(() => this.tone(90, 1.0, 'sine', 0.06, -40), 160);
  },
  win() {
    [523, 659, 784, 1046].forEach((f, i) => setTimeout(() => this.tone(f, 0.55, 'sine', 0.055, 30), i * 130));
  },
};

// ------------------------------------------------------------------ world --

function clearShardGlows() {
  for (const glow of shardGlows.values()) {
    scene.remove(glow.group);
    glow.group.traverse((obj) => {
      if (obj.geometry) obj.geometry.dispose();
      if (obj.material) obj.material.dispose();
    });
  }
  shardGlows = new Map();
}

function buildShardGlow(shard) {
  const group = new THREE.Group();
  const up = shard.island === 'floor' ? 1 : -1;
  const baseY = shard.y + (up > 0 ? 1.58 : -0.58);
  group.position.set(shard.x + 0.5, baseY, shard.z + 0.5);

  const core = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.3, 0),
    new THREE.MeshBasicMaterial({ color: 0xcafff4 }),
  );
  group.add(core);
  const halo = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.52, 0),
    new THREE.MeshBasicMaterial({
      color: 0x63f3d3, transparent: true, opacity: 0.22,
      blending: THREE.AdditiveBlending, depthWrite: false,
    }),
  );
  group.add(halo);
  const ring = new THREE.Mesh(
    new THREE.TorusGeometry(0.62, 0.025, 5, 22),
    new THREE.MeshBasicMaterial({
      color: 0x9dfff0, transparent: true, opacity: 0.62, depthWrite: false,
    }),
  );
  ring.rotation.x = Math.PI / 2;
  group.add(ring);
  const beam = new THREE.Mesh(
    new THREE.CylinderGeometry(0.035, 0.2, 3.2, 6, 1, true),
    new THREE.MeshBasicMaterial({
      color: 0x5fe8cf, transparent: true, opacity: 0.11,
      blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide,
    }),
  );
  beam.position.y = up * 1.7;
  group.add(beam);

  scene.add(group);
  shardGlows.set(`${shard.x},${shard.y},${shard.z}`, {
    group, core, halo, ring, baseY, up, phase: (shard.x * 7 + shard.z * 13) % 6.28,
  });
}

function buildShardGlows() {
  clearShardGlows();
  for (const shard of world.shards) {
    if (!shard.collected) buildShardGlow(shard);
  }
}

function removeShardGlow(shard) {
  const key = `${shard.x},${shard.y},${shard.z}`;
  const glow = shardGlows.get(key);
  if (!glow) return;
  scene.remove(glow.group);
  glow.group.traverse((obj) => {
    if (obj.geometry) obj.geometry.dispose();
    if (obj.material) obj.material.dispose();
  });
  shardGlows.delete(key);
}

function buildWorld() {
  if (worldMesh) worldMesh.dispose();
  if (mobs) mobs.dispose();
  clearShardGlows();
  world = new World(seed);
  player = new Player(world);
  worldMesh = new WorldMesh(world, scene);
  mobs = new MobManager(world, scene, seed);
  buildShardGlows();
}

function resetRunState() {
  state.aether = AETHER_MAX;
  state.shards = 0;
  state.mined = 0;
  state.placed = 0;
  state.flips = 0;
  state.timeSurvived = 0;
  state.feats = new Set();
  state.shardIslands = new Set();
  state.visitedCeiling = false;
  state.hotbarIndex = 0;
  state.mining = 0;
  state.miningKey = null;
  state.target = null;
  state.warning = '';
  state.hurt = 0;
  state.shake = 0;
  state.flipCooldown = 0;
  state.stagedMining = 0;
  state.shotCam = null;
  state.lastNow = 0;
  mouseLeft = false;
}

// ------------------------------------------------------------ game actions --

function fmtTime(seconds) {
  const total = Math.max(0, Math.floor(seconds));
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`;
}

function currentScore(win = state.mode === 'won') {
  let score = state.shards * 120
    + state.mined * 4
    + state.placed * 6
    + state.flips * 10
    + state.feats.size * 40
    + Math.floor(state.timeSurvived * 2);
  if (win) score += Math.floor(state.aether) * 3;
  return score;
}

function earn(featId) {
  if (state.mode !== 'play' || state.feats.has(featId)) return;
  state.feats.add(featId);
  const feat = FEATS.find((f) => f.id === featId);
  if (feat) hud.toast(`FEAT · ${feat.name.toUpperCase()}`, 'feat');
  sound.feat();
}

function addAether(amount) {
  state.aether = Math.min(AETHER_MAX, state.aether + amount);
}

function flipGravity() {
  if (state.mode !== 'play' || state.flipCooldown > 0) return;
  if (state.aether < FLIP_COST) {
    hud.toast('NOT ENOUGH AETHER TO FLIP', 'bad');
    return;
  }
  state.aether -= FLIP_COST;
  state.flips++;
  state.flipCooldown = 0.45;
  const flipped = player.setGravity(-player.gravity);
  if (!flipped) return;
  const footprint = player.position;
  particles.burst(footprint.x, footprint.y, footprint.z, 0xffc45a, 22, 5.5);
  state.shake = 0.32;
  sound.flip();
  earn('first-fall');
  hud.toast(
    player.gravity > 0 ? 'GRAVITY FLIPPED · FALLING UP' : 'GRAVITY FLIPPED · FALLING DOWN',
    'warn',
  );
}

function collectShard(voxel) {
  const shard = world.collectShardAt(voxel.x, voxel.y, voxel.z);
  if (!shard) return false;
  state.shards++;
  state.shardIslands.add(shard.island);
  addAether(SHARD_GAIN);
  removeShardGlow(shard);
  particles.burst(voxel.x + 0.5, voxel.y + 0.5, voxel.z + 0.5, 0x8dffe7, 28, 6.2);
  sound.shard();
  hud.flashShard();
  hud.toast(`EMBERGLASS ${state.shards}/15 · +${SHARD_GAIN} AETHER`, 'feat');
  earn('emberbitten');
  if (state.shardIslands.size >= 2) earn('twinlight');
  if (state.shards >= 8) earn('emberheart');
  if (state.shards >= TOTAL_SHARDS) {
    setTimeout(() => {
      if (state.mode === 'play') presentEnd(true);
    }, 380);
  }
  return true;
}

function breakBlock(target) {
  if (!target) return;
  if (state.aether < MINE_COST) {
    hud.toast('NOT ENOUGH AETHER TO BREAK STONE', 'bad');
    state.mining = 0;
    return;
  }
  const id = world.get(target.x, target.y, target.z);
  if (id === SHARD_BLOCK) {
    state.aether -= MINE_COST;
    state.mined++;
    collectShard(target);
    worldMesh.rebuildAt(target.x, target.y, target.z);
    return;
  }
  const def = BLOCKS[id];
  if (!def) return;
  world.set(target.x, target.y, target.z, 0);
  worldMesh.rebuildAt(target.x, target.y, target.z);
  state.aether = Math.max(0, state.aether - MINE_COST);
  state.mined++;
  particles.burst(target.x + 0.5, target.y + 0.5, target.z + 0.5, def.color, 14, 4.2);
  sound.mine();
  if (state.mined >= 25) earn('deep-delver');
}

function placeBlock() {
  if (state.mode !== 'play') return;
  const target = state.target;
  if (!target) return;
  if (state.aether < PLACE_COST) {
    hud.toast('NOT ENOUGH AETHER TO PLACE', 'bad');
    return;
  }
  const x = target.x + target.normal.x;
  const y = target.y + target.normal.y;
  const z = target.z + target.normal.z;
  if (!world.inside(x, y, z) || world.get(x, y, z) !== 0) return;
  if (player.intersectsVoxel(x, y, z)) return;
  const blockId = HOTBAR_BLOCKS[state.hotbarIndex];
  world.set(x, y, z, blockId);
  worldMesh.rebuildAt(x, y, z);
  state.aether = Math.max(0, state.aether - PLACE_COST);
  state.placed++;
  const def = BLOCKS[blockId];
  particles.burst(x + 0.5, y + 0.5, z + 0.5, def.color, 8, 3);
  sound.place();
  if (state.placed >= 20) earn('sky-mason');
}

function presentEnd(win, failTitle = 'THE AETHER RUNS DRY', failSub = 'The last light goes out between the islands.') {
  if (state.mode !== 'play') return;
  state.mode = win ? 'won' : 'lost';
  mouseLeft = false;
  if (document.pointerLockElement) document.exitPointerLock();

  const rows = [
    { label: `Emberglass × ${state.shards}`, value: state.shards * 120 },
    { label: `Blocks mined × ${state.mined}`, value: state.mined * 4 },
    { label: `Blocks placed × ${state.placed}`, value: state.placed * 6 },
    { label: `Gravity flips × ${state.flips}`, value: state.flips * 10 },
    { label: `Feats × ${state.feats.size}`, value: state.feats.size * 40 },
    { label: `Time survived ${fmtTime(state.timeSurvived)}`, value: Math.floor(state.timeSurvived * 2) },
  ];
  if (win) rows.push({ label: 'Aether remaining', value: Math.floor(state.aether) * 3 });

  hud.hideTitle();
  hud.showEnd({
    win,
    title: failTitle,
    sub: failSub,
    score: currentScore(win),
    breakdown: rows,
    feats: state.feats,
    timeText: fmtTime(state.timeSurvived),
  }, seed);

  if (win) sound.win();
  else sound.fail();
}

function failRun(title, sub) {
  presentEnd(false, title, sub);
}

function startRun() {
  buildWorld();
  resetRunState();
  state.mode = 'play';
  state.shotFreeze = false;
  hud.hideTitle();
  hud.hideEnd();
  hud.resetBiome();
  hud.setVisible(true);
  hud.setHotbar(HOTBAR_BLOCKS.map((id) => BLOCKS[id]), state.hotbarIndex);
  updateHud();
  hud.toast('THE AETHER IS LIT · FIND ALL 15 SHARDS');
  sound.init();
  if (!shotMode) {
    setTimeout(() => {
      if (state.mode === 'play' && !document.pointerLockElement) {
        canvas.requestPointerLock?.();
      }
    }, 60);
  }
}

// ------------------------------------------------------------------ input --

function updateInput() {
  input.forward = (keys.has('KeyW') || keys.has('ArrowUp') ? 1 : 0) - (keys.has('KeyS') || keys.has('ArrowDown') ? 1 : 0);
  input.strafe = (keys.has('KeyD') || keys.has('ArrowRight') ? 1 : 0) - (keys.has('KeyA') || keys.has('ArrowLeft') ? 1 : 0);
  input.jump = keys.has('Space');
}

window.addEventListener('keydown', (event) => {
  if (event.repeat) {
    if (['Space', 'KeyF', 'KeyR'].includes(event.code)) event.preventDefault();
    return;
  }
  sound.init();
  if (['Space', 'KeyF', 'KeyR', 'Digit1', 'Digit2', 'Digit3', 'Digit4', 'Tab'].includes(event.code)) {
    event.preventDefault();
  }
  keys.add(event.code);
  if (event.code === 'Space') input.jump = true;

  if (state.mode === 'title' && (event.code === 'Enter' || event.code === 'Space' || event.code === 'KeyR')) {
    startRun();
    return;
  }
  if ((state.mode === 'lost' || state.mode === 'won') && (event.code === 'KeyR' || event.code === 'Enter')) {
    startRun();
    return;
  }
  if (state.mode === 'play') {
    if (event.code === 'KeyF') flipGravity();
    if (event.code === 'KeyR') startRun();
    if (event.code === 'KeyE' || event.code === 'Digit0') return;
    if (event.code.startsWith('Digit')) {
      const n = Number(event.code.slice(5));
      if (n >= 1 && n <= 4) {
        state.hotbarIndex = n - 1;
        hud.setHotbar(HOTBAR_BLOCKS.map((id) => BLOCKS[id]), state.hotbarIndex);
      }
    }
    if (event.code === 'Escape') document.exitPointerLock?.();
  }
});

window.addEventListener('keyup', (event) => {
  keys.delete(event.code);
  if (event.code === 'Space') input.jump = false;
});

window.addEventListener('blur', () => {
  keys.clear();
  input.jump = false;
  mouseLeft = false;
});

canvas.addEventListener('mousedown', (event) => {
  if (state.mode !== 'play') return;
  sound.init();
  if (!document.pointerLockElement) {
    canvas.requestPointerLock?.();
    return;
  }
  if (event.button === 0) {
    mouseLeft = true;
  } else if (event.button === 2) {
    placeBlock();
  }
});

window.addEventListener('mouseup', (event) => {
  if (event.button === 0) mouseLeft = false;
});

window.addEventListener('contextmenu', (event) => event.preventDefault());

document.addEventListener('pointerlockchange', () => {
  state.locked = document.pointerLockElement === canvas;
  if (!state.locked) {
    mouseLeft = false;
    state.mining = 0;
  }
});

window.addEventListener('mousemove', (event) => {
  if (!state.locked || state.mode !== 'play') return;
  const sens = 0.0023;
  player.yaw += event.movementX * sens * -player.gravity;
  player.pitch -= event.movementY * sens;
  player.pitch = Math.max(-1.42, Math.min(1.42, player.pitch));
});

document.getElementById('start-button').addEventListener('click', () => {
  startRun();
});

document.getElementById('restart-button').addEventListener('click', () => {
  startRun();
});

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(window.innerWidth, window.innerHeight, false);
});

// --------------------------------------------------------- target + camera --

const highlight = new THREE.LineSegments(
  new THREE.EdgesGeometry(new THREE.BoxGeometry(1.006, 1.006, 1.006)),
  new THREE.LineBasicMaterial({ color: 0xffe6a8, transparent: true, opacity: 0.95 }),
);
highlight.visible = false;
scene.add(highlight);

const ghostMaterial = new THREE.MeshBasicMaterial({
  color: 0xffffff, transparent: true, opacity: 0.18, depthWrite: false,
});
const ghost = new THREE.Mesh(new THREE.BoxGeometry(1.002, 1.002, 1.002), ghostMaterial);
ghost.visible = false;
scene.add(ghost);

function updateTarget() {
  state.target = null;
  if (state.mode !== 'play') {
    highlight.visible = false;
    ghost.visible = false;
    return;
  }
  const eye = player.eyePosition;
  const dir = new THREE.Vector3();
  camera.getWorldDirection(dir);
  const hit = player.raycast(eye, dir, REACH);
  state.target = hit;
  if (hit) {
    highlight.position.set(hit.x + 0.5, hit.y + 0.5, hit.z + 0.5);
    highlight.visible = true;
    highlight.material.color.setHex(hit.id === SHARD_BLOCK ? 0x9dffe7 : 0xffe6a8);
    const gx = hit.x + hit.normal.x;
    const gy = hit.y + hit.normal.y;
    const gz = hit.z + hit.normal.z;
    if (world.inside(gx, gy, gz) && world.get(gx, gy, gz) === 0 && !player.intersectsVoxel(gx, gy, gz)) {
      ghost.position.set(gx + 0.5, gy + 0.5, gz + 0.5);
      ghostMaterial.color.setHex(BLOCKS[HOTBAR_BLOCKS[state.hotbarIndex]].color);
      ghost.visible = true;
    } else {
      ghost.visible = false;
    }
  } else {
    highlight.visible = false;
    ghost.visible = false;
  }
}

function updateCamera(now) {
  if (state.mode === 'title') {
    if (shotMode && state.shotCam) {
      camera.position.fromArray(state.shotCam.pos);
      camera.up.set(0, 1, 0);
      camera.lookAt(new THREE.Vector3().fromArray(state.shotCam.target));
    } else if (shotMode) {
      camera.position.set(CENTER_X + 9, 45, CENTER_Z + 79);
      camera.up.set(0, 1, 0);
      camera.lookAt(CENTER_X - 2, 42, CENTER_Z);
    } else {
      const a = now * 0.000045;
      camera.position.set(CENTER_X + 7 + Math.sin(a) * 9, 45 + Math.sin(a * 1.7) * 1.4, CENTER_Z + 81 + Math.cos(a) * 5);
      camera.up.set(0, 1, 0);
      camera.lookAt(CENTER_X - 2, 42, CENTER_Z);
    }
    setFov(61);
    return;
  }

  if (state.shotCam && (state.shotFreeze || state.mode === 'lost' || state.mode === 'won')) {
    camera.position.fromArray(state.shotCam.pos);
    camera.up.set(0, 1, 0);
    camera.lookAt(new THREE.Vector3().fromArray(state.shotCam.target));
    setFov(66);
    return;
  }

  const eye = player.eyePosition;
  const basis = player.viewBasis();
  camera.position.copy(eye);
  if (state.shake > 0.001) {
    camera.position.x += (Math.random() - 0.5) * state.shake;
    camera.position.y += (Math.random() - 0.5) * state.shake;
    camera.position.z += (Math.random() - 0.5) * state.shake;
  }
  camera.up.copy(basis.screenUp);
  camera.lookAt(eye.x + basis.forward.x, eye.y + basis.forward.y, eye.z + basis.forward.z);
  setFov(72);
}

let currentFov = 72;
function setFov(value) {
  if (Math.abs(currentFov - value) < 0.01) return;
  currentFov = value;
  camera.fov = value;
  camera.updateProjectionMatrix();
}

// -------------------------------------------------------------------- HUD --

function compass(dx, dz) {
  const angle = (Math.atan2(dx, -dz) * 180) / Math.PI;
  const dirs = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
  return dirs[Math.round(((angle + 360) % 360) / 45) % 8];
}

function nearestShard() {
  let best = null;
  for (const shard of world.shards) {
    if (shard.collected) continue;
    const dx = shard.x + 0.5 - player.position.x;
    const dy = shard.y + 0.5 - player.position.y;
    const dz = shard.z + 0.5 - player.position.z;
    const d = Math.hypot(dx, dy, dz);
    if (!best || d < best.d) best = { shard, dx, dy, dz, d };
  }
  return best;
}

function currentBiome() {
  const island = player.position.y > 43 ? 'ceiling' : 'floor';
  const id = world.biomeAt(Math.floor(player.position.x), Math.floor(player.position.z), island);
  return biomeById(id);
}

function updateHud() {
  const near = nearestShard();
  let nearestText = 'all fifteen recovered';
  if (near) {
    const where = near.shard.island === 'ceiling' ? 'up' : 'below';
    const vertical = Math.abs(near.dy) > 4 ? ` · ${where}` : '';
    nearestText = `${biomeById(near.shard.biome).name} · ${Math.round(near.d)}m ${compass(near.dx, near.dz)}${vertical}`;
  }

  let warning = '';
  let hurt = state.hurt;
  if (state.mode === 'play') {
    const leech = mobs.nearestLeech(player);
    if (leech && leech.d < 9.5) {
      warning = `AETHER LEECH · ${Math.max(1, Math.round(leech.d))}m · CLOCK DRAINING`;
      hurt = Math.max(hurt, (1 - leech.d / 9.5) * 0.42);
    }
  }

  hud.update({
    aether: state.aether,
    maxAether: AETHER_MAX,
    shards: state.shards,
    score: currentScore(),
    time: state.timeSurvived,
    targeting: !!state.target,
    mining: state.shotFreeze ? state.stagedMining : state.mining,
    gravity: player.gravity,
    biome: currentBiome(),
    nearest: nearestText,
    warning,
    hurt,
    feats: state.feats,
  });
}

// --------------------------------------------------------------- shot mode --

async function prepareShot() {
  state.shotFreeze = true;
  const sceneDef = stageShot(shotName, {
    world, player, worldMesh, mobs, state, seed, camera, renderer,
  });
  state.shotCam = sceneDef.cameraMode === 'external'
    ? { pos: sceneDef.cameraPos, target: sceneDef.cameraTarget }
    : null;
  state.mode = sceneDef.overlay === 'title' ? 'title' : sceneDef.overlay === 'fail' ? 'play' : 'play';

  if (sceneDef.overlay === 'title') {
    hud.showTitle(seed);
    updateCamera(performance.now());
  } else if (sceneDef.overlay === 'fail') {
    // presentEnd only runs from a live run, so enter play for the call and let
    // it move the state to 'lost' and raise the ending overlay.
    presentEnd(false, 'THE AETHER RUNS DRY', 'Nine shards recovered. The sky keeps the rest.');
  } else {
    hud.hideTitle();
    hud.hideEnd();
    hud.resetBiome();
    hud.setVisible(true);
    hud.setHotbar(HOTBAR_BLOCKS.map((id) => BLOCKS[id]), state.hotbarIndex);
    updateCamera(performance.now());
    updateTarget();
    updateHud();
  }
  await (document.fonts ? document.fonts.ready.catch(() => {}) : Promise.resolve());
  window.__shotReady = false;
}

// --------------------------------------------------------------- main loop --

let hudAccumulator = 0;

function update(dt, now) {
  if (state.mode === 'play' && !state.shotFreeze) {
    updateInput();
    player.update(dt, input);
    state.flipCooldown = Math.max(0, state.flipCooldown - dt);
    state.timeSurvived += dt;
    state.aether -= AETHER_DRAIN * dt;
    state.hurt = Math.max(0, state.hurt - dt * 1.6);
    state.shake = Math.max(0, state.shake - dt * 2.2);

    mobs.update(dt, player, {
      drain(amount) {
        if (state.mode !== 'play') return;
        state.aether -= amount;
        state.hurt = Math.min(0.55, state.hurt + 0.13);
        state.shake = Math.max(state.shake, 0.16);
        sound.hurt();
      },
    });

    if (player.grounded) {
      if (player.gravity > 0 && player.position.y > 43) {
        state.visitedCeiling = true;
        earn('upfaller');
      } else if (player.gravity < 0 && player.position.y < 43 && state.visitedCeiling) {
        earn('downreacher');
      }
    }

    if (mouseLeft) {
      if (state.target) {
        const key = `${state.target.x},${state.target.y},${state.target.z}`;
        if (state.miningKey !== key) {
          state.miningKey = key;
          state.mining = 0;
        }
        state.mining += dt / MINE_TIME;
        if (state.mining >= 1) {
          const target = state.target;
          state.mining = 0;
          state.miningKey = null;
          breakBlock(target);
        }
      } else {
        state.mining = 0;
        state.miningKey = null;
      }
    } else {
      state.mining = Math.max(0, state.mining - dt * 4);
      state.miningKey = null;
    }

    if (state.aether <= 0) {
      state.aether = 0;
      failRun('THE AETHER RUNS DRY', 'The last light goes out between the islands.');
    }
    if (player.position.y < -6 || player.position.y > 86) {
      failRun('LOST TO THE VOID', 'You stepped off the world. The sky kept you.');
    }
  } else if (state.mode === 'title') {
    mobs.update(dt * 0.55, player, {});
    state.shake = Math.max(0, state.shake - dt * 2);
  } else if (state.mode === 'lost' || state.mode === 'won') {
    state.shake = Math.max(0, state.shake - dt * 2);
  }

  // Glow and dust animation.
  glowTime += dt;
  for (const glow of shardGlows.values()) {
    glow.group.position.y = glow.baseY + Math.sin(glowTime * 1.6 + glow.phase) * 0.16;
    glow.group.rotation.y = glowTime * 0.8 + glow.phase;
    const pulse = 1 + Math.sin(glowTime * 3 + glow.phase) * 0.12;
    glow.ring.scale.setScalar(pulse);
    glow.ring.rotation.z = glowTime * 0.7;
    glow.halo.scale.setScalar(1 + Math.sin(glowTime * 2.2 + glow.phase) * 0.16);
  }
  const pos = dust.geometry.getAttribute('position');
  for (let i = 0; i < dustCount; i++) {
    let y = pos.array[i * 3 + 1] + dustSpeeds[i] * dt;
    if (y > 72) y = 8;
    pos.array[i * 3 + 1] = y;
  }
  pos.needsUpdate = true;

  particles.update(dt);
}

function animate(now) {
  const raw = state.lastNow ? (now - state.lastNow) / 1000 : 0.016;
  state.lastNow = now;
  const dt = Math.min(0.05, Math.max(0.001, raw));

  update(dt, now);
  updateCamera(now);

  if (state.mode === 'play') updateTarget();

  hudAccumulator += dt;
  if (state.mode === 'play' && hudAccumulator > 0.075) {
    hudAccumulator = 0;
    updateHud();
  } else if (state.mode === 'title' && hudAccumulator > 0.4) {
    hudAccumulator = 0;
  }

  renderer.render(scene, camera);
  frames++;

  if (shotMode && !window.__shotReady && frames >= 5) {
    window.__shotReady = true;
  }
  requestAnimationFrame(animate);
}

// ------------------------------------------------------------------- boot --

buildWorld();
resetRunState();
hud.setHotbar(HOTBAR_BLOCKS.map((id) => BLOCKS[id]), 0);

if (shotMode) {
  prepareShot().catch((err) => {
    console.error(`shot staging failed: ${err.message}`);
    window.__shotReady = false;
  });
} else {
  state.mode = 'title';
  hud.showTitle(seed);
  updateHud();
  updateCamera(performance.now());
}

requestAnimationFrame(animate);
