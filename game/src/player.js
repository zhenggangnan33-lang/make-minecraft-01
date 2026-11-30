// The player: a small voxel body that can walk on either side of the sky.
// Gravity is a sign, so a flip only changes which way "down" points; collision,
// step-up, jump and the block raycast all work the same on both islands.

import { AIR } from './world.js';

const THREE = globalThis.THREE;

export const PLAYER_HALF_W = 0.34;
export const PLAYER_HALF_H = 0.9;
export const EYE_OFFSET = 0.56;
const STEP_HEIGHT = 1.06;
const GRAVITY_ACCEL = 34;
const WALK_SPEED = 5.4;
const AIR_CONTROL = 0.62;
const JUMP_SPEED = 8.6;

export class Player {
  constructor(world) {
    this.world = world;
    this.position = new THREE.Vector3(world.spawn.x, world.spawn.y + PLAYER_HALF_H, world.spawn.z);
    this.velocity = new THREE.Vector3();
    this.yaw = Math.PI;
    this.pitch = -0.08;
    this.gravity = -1;
    this.grounded = false;
    this.roll = 0;
    this.rollTarget = 0;
    this.bob = 0;
    this.moveAmount = 0;
    this.spawn = { ...world.spawn };
  }

  reset(spawn = this.world.spawn) {
    this.spawn = { ...spawn };
    this.position.set(spawn.x, spawn.y + PLAYER_HALF_H, spawn.z);
    this.velocity.set(0, 0, 0);
    this.gravity = -1;
    this.yaw = Math.PI;
    this.pitch = -0.08;
    this.roll = 0;
    this.rollTarget = 0;
    this.grounded = false;
  }

  get eyePosition() {
    const up = -this.gravity;
    return new THREE.Vector3(
      this.position.x,
      this.position.y + up * (EYE_OFFSET + this.bob),
      this.position.z,
    );
  }

  setGravity(sign) {
    if (sign === this.gravity) return false;
    this.gravity = sign;
    this.rollTarget = sign > 0 ? Math.PI : 0;
    this.velocity.y = 0;
    this.grounded = false;
    return true;
  }

  // Screen-up is world-up until the camera finishes its half roll.
  viewBasis() {
    const cp = Math.cos(this.pitch);
    const dir = new THREE.Vector3(
      Math.sin(this.yaw) * cp,
      Math.sin(this.pitch) * -this.gravity,
      -Math.cos(this.yaw) * cp,
    ).normalize();
    const rollAngle = this.roll;
    if (Math.abs(rollAngle) < 0.0001) {
      return { forward: dir, screenUp: new THREE.Vector3(0, 1, 0) };
    }
    const worldUp = new THREE.Vector3(0, 1, 0);
    const q = new THREE.Quaternion().setFromAxisAngle(dir, rollAngle);
    const screenUp = worldUp.applyQuaternion(q).normalize();
    return { forward: dir, screenUp };
  }

  update(dt, input) {
    const g = this.gravity;
    const grounded = this.touchingGround();
    this.grounded = grounded;

    const forward = new THREE.Vector3(Math.sin(this.yaw), 0, -Math.cos(this.yaw));
    const right = new THREE.Vector3(Math.cos(this.yaw), 0, Math.sin(this.yaw)).multiplyScalar(-g);
    const wish = new THREE.Vector3()
      .addScaledVector(forward, input.forward || 0)
      .addScaledVector(right, input.strafe || 0);
    if (wish.lengthSq() > 1) wish.normalize();
    const speed = WALK_SPEED;
    const accel = grounded ? 34 : 34 * AIR_CONTROL;
    this.velocity.x += (wish.x * speed - this.velocity.x) * Math.min(1, accel * dt);
    this.velocity.z += (wish.z * speed - this.velocity.z) * Math.min(1, accel * dt);
    if (!wish.lengthSq() && grounded) {
      const damping = Math.max(0, 1 - 12 * dt);
      this.velocity.x *= damping;
      this.velocity.z *= damping;
    }

    if (input.jump && grounded) {
      this.velocity.y = -g * JUMP_SPEED;
      this.grounded = false;
    }

    this.velocity.y += g * GRAVITY_ACCEL * dt;
    this.velocity.y = Math.max(-30, Math.min(30, this.velocity.y));

    this.moveHorizontal(dt, grounded);
    this.moveVertical(dt);

    const horizontal = Math.hypot(this.velocity.x, this.velocity.z);
    this.moveAmount += (Math.min(1, horizontal / WALK_SPEED) - this.moveAmount) * Math.min(1, 10 * dt);
    if (grounded && horizontal > 0.4) {
      this.bob = Math.sin(performance.now() * 0.012) * 0.035 * this.moveAmount;
    } else {
      this.bob *= Math.max(0, 1 - 8 * dt);
    }

    this.roll += (this.rollTarget - this.roll) * Math.min(1, 7 * dt);
    if (Math.abs(this.rollTarget - this.roll) < 0.002) this.roll = this.rollTarget;
  }

  moveHorizontal(dt, grounded) {
    const steps = Math.max(1, Math.ceil(Math.max(Math.abs(this.velocity.x), Math.abs(this.velocity.z)) * dt / 0.18));
    const dx = (this.velocity.x * dt) / steps;
    const dz = (this.velocity.z * dt) / steps;
    for (let i = 0; i < steps; i++) {
      if (dx) this.moveAxis('x', dx, grounded);
      if (dz) this.moveAxis('z', dz, grounded);
    }
  }

  moveAxis(axis, delta, grounded) {
    this.position[axis] += delta;
    if (!this.collides()) return;
    this.position[axis] -= delta;
    this.velocity[axis] = 0;
    if (!grounded && !this.touchingGround()) return;
    const step = -this.gravity * STEP_HEIGHT;
    this.position.y += step;
    this.position[axis] += delta;
    if (!this.collides()) {
      this.grounded = true;
    } else {
      this.position[axis] -= delta;
      this.position.y -= step;
    }
  }

  moveVertical(dt) {
    let remaining = this.velocity.y * dt;
    const dir = Math.sign(remaining);
    while (Math.abs(remaining) > 0.00001) {
      const step = dir * Math.min(0.16, Math.abs(remaining));
      this.position.y += step;
      remaining -= step;
      if (this.collides()) {
        this.position.y -= step;
        const landed = step * this.gravity > 0;
        if (landed) this.grounded = true;
        this.velocity.y = 0;
        break;
      }
    }
  }

  get aabb() {
    return {
      minX: this.position.x - PLAYER_HALF_W,
      maxX: this.position.x + PLAYER_HALF_W,
      minY: this.position.y - PLAYER_HALF_H,
      maxY: this.position.y + PLAYER_HALF_H,
      minZ: this.position.z - PLAYER_HALF_W,
      maxZ: this.position.z + PLAYER_HALF_W,
    };
  }

  collides() {
    const b = this.aabb;
    const x0 = Math.floor(b.minX + 0.001);
    const x1 = Math.floor(b.maxX - 0.001);
    const y0 = Math.floor(b.minY + 0.001);
    const y1 = Math.floor(b.maxY - 0.001);
    const z0 = Math.floor(b.minZ + 0.001);
    const z1 = Math.floor(b.maxZ - 0.001);
    for (let y = y0; y <= y1; y++) {
      for (let z = z0; z <= z1; z++) {
        for (let x = x0; x <= x1; x++) {
          if (this.world.get(x, y, z) !== AIR) return true;
        }
      }
    }
    return false;
  }

  touchingGround() {
    const b = this.aabb;
    const y = this.gravity > 0 ? Math.floor(b.maxY + 0.06) : Math.floor(b.minY - 0.06);
    const x0 = Math.floor(b.minX + 0.01);
    const x1 = Math.floor(b.maxX - 0.01);
    const z0 = Math.floor(b.minZ + 0.01);
    const z1 = Math.floor(b.maxZ - 0.01);
    for (let z = z0; z <= z1; z++) {
      for (let x = x0; x <= x1; x++) {
        if (this.world.get(x, y, z) !== AIR) return true;
      }
    }
    return false;
  }

  intersectsVoxel(x, y, z, pad = 0.01) {
    const b = this.aabb;
    return (
      b.maxX > x + pad && b.minX < x + 1 - pad &&
      b.maxY > y + pad && b.minY < y + 1 - pad &&
      b.maxZ > z + pad && b.minZ < z + 1 - pad
    );
  }

  // Amanatides-Woo voxel walk: returns the first solid voxel, its face normal
  // and the distance.
  raycast(origin, direction, maxDistance = 6.2) {
    let dx = direction.x;
    let dy = direction.y;
    let dz = direction.z;
    const len = Math.hypot(dx, dy, dz) || 1;
    dx /= len;
    dy /= len;
    dz /= len;

    let x = Math.floor(origin.x);
    let y = Math.floor(origin.y);
    let z = Math.floor(origin.z);
    const stepX = dx > 0 ? 1 : -1;
    const stepY = dy > 0 ? 1 : -1;
    const stepZ = dz > 0 ? 1 : -1;
    const tDeltaX = dx === 0 ? Infinity : Math.abs(1 / dx);
    const tDeltaY = dy === 0 ? Infinity : Math.abs(1 / dy);
    const tDeltaZ = dz === 0 ? Infinity : Math.abs(1 / dz);
    let tMaxX = dx === 0 ? Infinity : (dx > 0 ? (x + 1 - origin.x) : (origin.x - x)) / Math.abs(dx);
    let tMaxY = dy === 0 ? Infinity : (dy > 0 ? (y + 1 - origin.y) : (origin.y - y)) / Math.abs(dy);
    let tMaxZ = dz === 0 ? Infinity : (dz > 0 ? (z + 1 - origin.z) : (origin.z - z)) / Math.abs(dz);

    if (this.world.get(x, y, z) !== AIR) return null;

    let normal = new THREE.Vector3(0, 1, 0);
    let t = 0;
    for (let i = 0; i < 80; i++) {
      if (tMaxX < tMaxY && tMaxX < tMaxZ) {
        x += stepX;
        t = tMaxX;
        tMaxX += tDeltaX;
        normal.set(-stepX, 0, 0);
      } else if (tMaxY < tMaxZ) {
        y += stepY;
        t = tMaxY;
        tMaxY += tDeltaY;
        normal.set(0, -stepY, 0);
      } else {
        z += stepZ;
        t = tMaxZ;
        tMaxZ += tDeltaZ;
        normal.set(0, 0, -stepZ);
      }
      if (t > maxDistance) break;
      const id = this.world.get(x, y, z);
      if (id !== AIR) {
        return { x, y, z, id, normal, distance: t };
      }
    }
    return null;
  }
}
