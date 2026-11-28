// The player: an axis-aligned box with voxel collision, a first-person camera, and the
// gravity sign that decides which way "down" is.
import { TUNING } from "./config.js";

const THREE = globalThis.THREE;

const HALF = 0.32;
const HEIGHT = 1.72;
const EYE = 1.55;
const SENSITIVITY = 0.0022;

export class Player {
  constructor(camera) {
    this.camera = camera;
    camera.rotation.order = "YXZ";
    this.pos = new THREE.Vector3();
    this.vel = new THREE.Vector3();
    this.yaw = 0;
    this.pitch = 0;
    this.gravitySign = -1; // -1 falls toward -Y, +1 falls toward +Y
    this.grounded = false;
    this.roll = 0;
    this.rollTarget = 0;
    this.walkPhase = 0;
  }

  spawn(world, x, z, side = -1) {
    const stand = world.standHeight(x, z, side);
    const y = stand ?? TUNING.floorSurface + 1;
    this.pos.set(x + 0.5, side < 0 ? y : y - HEIGHT, z + 0.5);
    this.vel.set(0, 0, 0);
    this.gravitySign = side;
    this.roll = side > 0 ? Math.PI : 0;
    this.rollTarget = this.roll;
    this.grounded = false;
    this.yaw = 0;
    this.pitch = 0;
  }

  flip() {
    this.gravitySign *= -1;
    this.rollTarget += Math.PI;
    this.grounded = false;
    this.vel.y = 0;
  }

  get facing() {
    const dir = new THREE.Vector3(0, 0, -1);
    dir.applyEuler(new THREE.Euler(this.pitch, this.yaw, 0, "YXZ"));
    return dir.normalize();
  }

  get eye() {
    return new THREE.Vector3(this.pos.x, this.pos.y + EYE, this.pos.z);
  }

  collides(world) {
    const minX = Math.floor(this.pos.x - HALF);
    const maxX = Math.floor(this.pos.x + HALF);
    const minY = Math.floor(this.pos.y);
    const maxY = Math.floor(this.pos.y + HEIGHT - 0.001);
    const minZ = Math.floor(this.pos.z - HALF);
    const maxZ = Math.floor(this.pos.z + HALF);
    for (let y = minY; y <= maxY; y++) {
      for (let z = minZ; z <= maxZ; z++) {
        for (let x = minX; x <= maxX; x++) {
          if (world.solidAt(x, y, z)) return true;
        }
      }
    }
    return false;
  }

  update(dt, move, jump, sprint, world) {
    this.roll += (this.rollTarget - this.roll) * Math.min(1, dt * 9);
    if (Math.abs(this.rollTarget - this.roll) < 0.002) this.roll = this.rollTarget;

    const forward = new THREE.Vector3(-Math.sin(this.yaw), 0, -Math.cos(this.yaw));
    const right = new THREE.Vector3(Math.cos(this.yaw), 0, -Math.sin(this.yaw));
    const wish = new THREE.Vector3();
    wish.addScaledVector(forward, move.z);
    wish.addScaledVector(right, move.x);
    if (wish.lengthSq() > 0) wish.normalize();

    const speed = sprint ? TUNING.sprintSpeed : TUNING.walkSpeed;
    const accel = this.grounded ? 15 : 5.5;
    const blend = Math.min(1, accel * dt);
    this.vel.x += (wish.x * speed - this.vel.x) * blend;
    this.vel.z += (wish.z * speed - this.vel.z) * blend;

    if (jump && this.grounded) {
      this.vel.y = -this.gravitySign * TUNING.jumpSpeed;
      this.grounded = false;
    }

    this.vel.y += this.gravitySign * TUNING.gravity * dt;
    this.vel.y = THREE.MathUtils.clamp(this.vel.y, -34, 34);

    this.integrate(dt, world);

    this.walkPhase += Math.hypot(this.vel.x, this.vel.z) * dt * 1.6;

    this.camera.position.copy(this.eye);
    this.camera.rotation.set(this.pitch, this.yaw, this.roll);
  }

  integrate(dt, world) {
    const steps = Math.max(1, Math.ceil(Math.max(Math.abs(this.vel.y), Math.hypot(this.vel.x, this.vel.z)) * dt / 0.18));
    const wasGrounded = this.grounded;
    this.grounded = false;
    for (let s = 0; s < steps; s++) {
      const sy = (this.vel.y * dt) / steps;
      this.pos.y += sy;
      if (this.collides(world)) {
        this.pos.y -= sy;
        if (this.vel.y * this.gravitySign > 0) this.grounded = true;
        this.vel.y = 0;
      }

      const sx = (this.vel.x * dt) / steps;
      this.pos.x += sx;
      if (this.collides(world)) {
        this.pos.x -= sx;
        this.vel.x = 0;
      }

      const sz = (this.vel.z * dt) / steps;
      this.pos.z += sz;
      if (this.collides(world)) {
        this.pos.z -= sz;
        this.vel.z = 0;
      }
    }
    if (this.pos.y < -6 || this.pos.y > TUNING.worldY + 6) {
      // Fell clear of the world entirely; the game notices and ends the run.
      this.grounded = false;
    }
    if (wasGrounded && this.grounded === false) {
      // Left the ground this frame; nothing to do yet, but keeps the flag honest.
    }
  }

  look(dx, dy) {
    this.yaw -= dx * SENSITIVITY;
    this.pitch -= dy * SENSITIVITY;
    const limit = Math.PI / 2 - 0.02;
    this.pitch = Math.max(-limit, Math.min(limit, this.pitch));
  }
}

// Walks the voxel grid from the eye along a ray, returning the first solid block and the
// empty cell just before it. Amanatides & Woo, so it never misses a thin wall.
export function raycastVoxel(world, origin, direction, maxDistance) {
  let x = Math.floor(origin.x);
  let y = Math.floor(origin.y);
  let z = Math.floor(origin.z);

  const stepX = direction.x > 0 ? 1 : -1;
  const stepY = direction.y > 0 ? 1 : -1;
  const stepZ = direction.z > 0 ? 1 : -1;

  const invX = direction.x !== 0 ? Math.abs(1 / direction.x) : Infinity;
  const invY = direction.y !== 0 ? Math.abs(1 / direction.y) : Infinity;
  const invZ = direction.z !== 0 ? Math.abs(1 / direction.z) : Infinity;

  let tMaxX = direction.x !== 0 ? ((direction.x > 0 ? x + 1 - origin.x : origin.x - x) * invX) : Infinity;
  let tMaxY = direction.y !== 0 ? ((direction.y > 0 ? y + 1 - origin.y : origin.y - y) * invY) : Infinity;
  let tMaxZ = direction.z !== 0 ? ((direction.z > 0 ? z + 1 - origin.z : origin.z - z) * invZ) : Infinity;

  let normal = [0, 0, 0];
  let distance = 0;

  for (let i = 0; i < 256; i++) {
    if (world.solidAt(x, y, z)) {
      return {
        block: { x, y, z },
        normal: { x: normal[0], y: normal[1], z: normal[2] },
        distance,
      };
    }
    if (tMaxX < tMaxY && tMaxX < tMaxZ) {
      x += stepX;
      distance = tMaxX;
      tMaxX += invX;
      normal = [-stepX, 0, 0];
    } else if (tMaxY < tMaxZ) {
      y += stepY;
      distance = tMaxY;
      tMaxY += invY;
      normal = [0, -stepY, 0];
    } else {
      z += stepZ;
      distance = tMaxZ;
      tMaxZ += invZ;
      normal = [0, 0, -stepZ];
    }
    if (distance > maxDistance) break;
  }
  return null;
}
