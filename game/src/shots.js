// Four fixed scenes used by tools/shoot.mjs. Each one selects a real place in
// the generated world, poses the player and camera there, and sets the run
// summary the HUD should show. Nothing here draws a fake picture: the browser
// renders the same game the player gets.

import { CENTER_X, CENTER_Z } from './world.js';

const FEATS_PLAY = ['first-fall', 'upfaller', 'downreacher', 'emberbitten', 'twinlight', 'deep-delver', 'sky-mason'];
const FEATS_FLIP = ['first-fall', 'upfaller', 'downreacher', 'emberbitten', 'twinlight', 'emberheart', 'deep-delver', 'sky-mason'];
const FEATS_FAIL = ['first-fall', 'upfaller', 'downreacher', 'emberbitten', 'twinlight', 'deep-delver'];

export const SHOT_NAMES = ['title', 'play', 'flip', 'fail'];

function shardNear(world, island, biome, x, z) {
  let best = null;
  for (const shard of world.shards) {
    if (shard.island !== island || shard.collected) continue;
    if (biome && shard.biome !== biome) continue;
    const d = Math.hypot(shard.x - x, shard.z - z);
    if (!best || d < best.d) best = { shard, d };
  }
  return best ? best.shard : null;
}

function lineOfSight(world, ax, ay, az, bx, by, bz, skip) {
  const steps = Math.ceil(Math.hypot(bx - ax, by - ay, bz - az) * 6);
  for (let i = 1; i < steps; i++) {
    const t = i / steps;
    const x = Math.floor(ax + (bx - ax) * t);
    const y = Math.floor(ay + (by - ay) * t);
    const z = Math.floor(az + (bz - az) * t);
    if (skip && x === skip.x && y === skip.y && z === skip.z) continue;
    if (world.get(x, y, z) !== 0) return false;
  }
  return true;
}

// Pick a standing place that can see the shard, with as much open sky beyond
// the shard as possible. This keeps the staged screenshots from being buried
// in a hillside.
function openSpot(world, shard, island) {
  let best = null;
  for (let r = 5; r <= 8; r += 1) {
    for (let i = 0; i < 32; i++) {
      const a = (i / 32) * Math.PI * 2;
      const x = Math.floor(shard.x + 0.5 + Math.cos(a) * r);
      const z = Math.floor(shard.z + 0.5 + Math.sin(a) * r);
      const dx = shard.x + 0.5 - (x + 0.5);
      const dz = shard.z + 0.5 - (z + 0.5);
      const len = Math.hypot(dx, dz) || 1;
      const fx = dx / len;
      const fz = dz / len;
      let sky = 0;
      for (let k = 3; k <= 12; k++) {
        const px = Math.floor(shard.x + 0.5 + (dx / len) * k);
        const pz = Math.floor(shard.z + 0.5 + (dz / len) * k);
        if (island === 'floor') {
          if (world.floorTopAt(px, pz) < 8) sky++;
        } else if (world.ceilingBottomAt(px, pz) < 10) {
          sky++;
        }
      }
      let clutter = 0;
      const px0 = -fz;
      const pz0 = fx;
      for (let d = 2; d <= 5; d++) {
        for (let side = -2; side <= 2; side++) {
          for (let lift = -1; lift <= 1; lift++) {
            const cx = Math.floor(x + 0.5 + fx * d + px0 * side);
            const cz = Math.floor(z + 0.5 + fz * d + pz0 * side);
            const cy = island === 'floor'
              ? Math.floor(shard.y + 1.5 + lift)
              : Math.floor(shard.y - 1.5 + lift);
            if (world.get(cx, cy, cz) !== 0) clutter++;
          }
        }
      }
      const baseScore = sky * 4 + r * 0.3 - clutter * 0.55;
      if (island === 'floor') {
        const top = world.floorTopAt(x, z);
        if (top < 8 || Math.abs(top - shard.y) > 1) continue;
        if (world.get(x, top + 1, z) !== 0 || world.get(x, top + 2, z) !== 0) continue;
        if (!lineOfSight(world, x + 0.5, top + 1.7, z + 0.5, shard.x + 0.5, shard.y + 0.9, shard.z + 0.5, shard)) continue;
        if (!best || baseScore > best.score) best = { x: x + 0.5, y: top + 1.9, z: z + 0.5, top, r, sky, score: baseScore };
      } else {
        const bottom = world.ceilingBottomAt(x, z);
        if (bottom < 10 || Math.abs(bottom - shard.y) > 1) continue;
        if (world.get(x, bottom - 1, z) !== 0 || world.get(x, bottom - 2, z) !== 0) continue;
        if (!lineOfSight(world, x + 0.5, bottom - 1.7, z + 0.5, shard.x + 0.5, shard.y - 0.2, shard.z + 0.5, shard)) continue;
        if (!best || baseScore > best.score) best = { x: x + 0.5, y: bottom - 0.9, z: z + 0.5, bottom, r, sky, score: baseScore };
      }
    }
  }
  if (best) return best;
  // Fallback: stand straight inward from the shard.
  const a = Math.atan2(CENTER_Z - shard.z, CENTER_X - shard.x);
  const x = Math.floor(shard.x + 0.5 + Math.cos(a) * 5);
  const z = Math.floor(shard.z + 0.5 + Math.sin(a) * 5);
  if (island === 'floor') {
    const top = world.floorTopAt(x, z);
    return { x: x + 0.5, y: Math.max(top, shard.y) + 1.9, z: z + 0.5, top: Math.max(top, shard.y) };
  }
  const bottom = world.ceilingBottomAt(x, z);
  return { x: x + 0.5, y: (bottom > 0 ? bottom : shard.y) - 0.9, z: z + 0.5, bottom };
}

function faceYaw(fromX, fromZ, toX, toZ) {
  return Math.atan2(toX - fromX, -(toZ - fromZ));
}

function edit(world, mesh, x, y, z, block) {
  if (world.get(x, y, z) === 0) {
    world.set(x, y, z, block);
    mesh.rebuildAt(x, y, z);
  }
}

function carve(world, mesh, x, y, z) {
  if (world.get(x, y, z) !== 0) {
    world.set(x, y, z, 0);
    mesh.rebuildAt(x, y, z);
  }
}

function placeMob(mobs, index, x, y, z, lookX = x + 1, lookZ = z) {
  const mob = mobs.mobs[index];
  if (!mob) return;
  mob.mesh.position.set(x, y, z);
  mob.home.set(x, y, z);
  mob.mesh.rotation.y = Math.atan2(lookX - x, lookZ - z);
}

function stageBuild(world, mesh, px, pz, top, yaw, island, ceilingY) {
  const fx = Math.sin(yaw);
  const fz = -Math.cos(yaw);
  const rx = -fz;
  const rz = fx;
  if (island === 'floor') {
    // A short placed staircase climbing away to the left: three steps of
    // real blocks, low enough to frame the shard rather than hide it.
    const steps = [7, 3, 1];
    for (let i = 0; i < steps.length; i++) {
      const bx = Math.round(px + fx * (4.4 + i * 1.15) + rx * 3.5);
      const bz = Math.round(pz + fz * (4.4 + i * 1.15) + rz * 3.5);
      const base = world.floorTopAt(bx, bz);
      if (base < 7 || Math.abs(base - top) > 1) continue;
      for (let h = 1; h <= i + 1; h++) edit(world, mesh, bx, base + h, bz, steps[i]);
    }
    // A shallow mined scrape on the other side.
    const crx = Math.round(px + fx * 4.4 - rx * 3.4);
    const crz = Math.round(pz + fz * 4.4 - rz * 3.4);
    for (let ox = 0; ox < 2; ox++) {
      for (let oz = 0; oz < 2; oz++) {
        const ct = world.floorTopAt(crx + ox, crz + oz);
        if (ct > 6) {
          carve(world, mesh, crx + ox, ct, crz + oz);
          carve(world, mesh, crx + ox, ct - 1, crz + oz);
        }
      }
    }
  } else {
    // Hanging steps growing down out of the ceiling, two blocks deep at most.
    const steps = [10, 11, 19];
    const palette = [10, 11, 16];
    for (let i = 0; i < steps.length; i++) {
      const bx = Math.round(px + fx * (4.4 + i * 1.15) + rx * 3.5);
      const bz = Math.round(pz + fz * (4.4 + i * 1.15) + rz * 3.5);
      const b = world.ceilingBottomAt(bx, bz);
      if (b < 10) continue;
      for (let h = 1; h <= 2; h++) edit(world, mesh, bx, b - h, bz, palette[i]);
    }
    const crx = Math.round(px + fx * 4.4 - rx * 3.4);
    const crz = Math.round(pz + fz * 4.4 - rz * 3.4);
    for (let ox = 0; ox < 2; ox++) {
      for (let oz = 0; oz < 2; oz++) {
        const cb = world.ceilingBottomAt(crx + ox, crz + oz);
        if (cb > 10) {
          carve(world, mesh, crx + ox, cb, crz + oz);
          carve(world, mesh, crx + ox, cb + 1, crz + oz);
        }
      }
    }
  }
}

export function stageShot(name, ctx) {
  const { world, player, worldMesh, mobs, state } = ctx;

  if (name === 'title') {
    return {
      overlay: 'title',
      cameraMode: 'external',
      cameraPos: [CENTER_X + 8, 45, CENTER_Z + 79],
      cameraTarget: [CENTER_X - 1, 42, CENTER_Z],
      titleCamera: true,
    };
  }

  if (name === 'play') {
    const shard = shardNear(world, 'floor', 'cinderreach', 32, 51)
      || shardNear(world, 'floor', null, 32, 46);
    const target = shard || { x: CENTER_X, y: 30, z: CENTER_Z + 8 };
    const spot = openSpot(world, target, 'floor');
    player.reset({ x: spot.x, y: spot.y - 0.9, z: spot.z });
    player.gravity = -1;
    player.roll = 0;
    player.rollTarget = 0;
    player.position.set(spot.x, spot.y, spot.z);
    player.yaw = faceYaw(spot.x, spot.z, target.x + 0.5, target.z + 0.5);
    player.pitch = -0.12;
    player.velocity.set(0, 0, 0);
    player.grounded = true;

    stageBuild(world, worldMesh, spot.x, spot.z, spot.top, player.yaw, 'floor');

    const top = spot.top;
    placeMob(mobs, 3, spot.x + 5, top + 1.15, spot.z + 3, spot.x, spot.z);
    placeMob(mobs, 0, spot.x - 5, top + 1.65, spot.z - 4, spot.x, spot.z);

    state.aether = 78;
    state.shards = 6;
    state.mined = 47;
    state.placed = 26;
    state.flips = 4;
    state.timeSurvived = 186.4;
    state.feats = new Set(FEATS_PLAY);
    state.stagedMining = 0.58;
    return { overlay: null, cameraMode: 'first', freeCam: false };
  }

  if (name === 'flip') {
    const shard = shardNear(world, 'ceiling', 'rimehollow', 45, 38)
      || shardNear(world, 'ceiling', null, CENTER_X - 10, CENTER_Z - 10);
    const target = shard || { x: CENTER_X, y: 55, z: CENTER_Z };
    const spot = openSpot(world, target, 'ceiling');
    player.reset({ x: spot.x, y: spot.y, z: spot.z });
    player.gravity = 1;
    player.roll = Math.PI;
    player.rollTarget = Math.PI;
    player.position.set(spot.x, spot.y, spot.z);
    player.yaw = faceYaw(spot.x, spot.z, target.x + 0.5, target.z + 0.5);
    player.pitch = 0.03;
    player.velocity.set(0, 0, 0);
    player.grounded = true;

    stageBuild(world, worldMesh, spot.x, spot.z, spot.bottom, player.yaw, 'ceiling', spot.bottom);

    placeMob(mobs, 5, spot.x + 4, spot.bottom - 2.6, spot.z - 3, spot.x, spot.z);
    placeMob(mobs, 6, CENTER_X + 8, 47, CENTER_Z - 12);
    placeMob(mobs, 8, spot.x - 6, spot.bottom - 3.6, spot.z - 4, spot.x, spot.z);

    state.aether = 53;
    state.shards = 9;
    state.mined = 63;
    state.placed = 31;
    state.flips = 6;
    state.timeSurvived = 311.2;
    state.feats = new Set(FEATS_FLIP);
    state.stagedMining = 0;
    return { overlay: null, cameraMode: 'first', freeCam: false };
  }

  // fail: stand under the ceiling island at the edge, with the leech closing in.
  player.reset(world.spawn);
  player.gravity = 1;
  player.roll = Math.PI;
  player.rollTarget = Math.PI;
  const c = world.nearestCeilingColumn(CENTER_X - 6, CENTER_Z + 6, 9);
  if (c) player.position.set(c.x + 0.5, c.bottom - 0.9, c.z + 0.5);
  placeMob(mobs, 7, CENTER_X - 2, 44, CENTER_Z + 12);

  state.aether = 0;
  state.shards = 9;
  state.mined = 58;
  state.placed = 22;
  state.flips = 5;
  state.timeSurvived = 402.8;
  state.feats = new Set(FEATS_FAIL);
  state.stagedMining = 0;
  return {
    overlay: 'fail',
    cameraMode: 'external',
    cameraPos: [CENTER_X + 10, 48, CENTER_Z + 66],
    cameraTarget: [CENTER_X - 2, 42, CENTER_Z],
  };
}

export function describeShot(name) {
  return SHOT_NAMES.includes(name) ? name : null;
}
