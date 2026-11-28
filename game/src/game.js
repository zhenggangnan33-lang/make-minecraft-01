// Upfall: the game itself. A title screen, a run of mining and building between two islands,
// the gravity flip that crosses the Rift, six shards to find, and a HUD that keeps score.
import { TUNING, HOTBAR, BLOCK, FEATS } from "./config.js";
import { World } from "./world.js";
import { buildWorldGeometry } from "./mesher.js";
import { Player, raycastVoxel } from "./player.js";
import { Input } from "./input.js";
import { Hud } from "./hud.js";
import { Sound } from "./audio.js";
import { Creatures } from "./mobs.js";
import { buildAtlasCanvas } from "./blocks.js";

const THREE = globalThis.THREE;

const MID_Y = (TUNING.gapBottom + TUNING.gapTop) / 2;

export class Game {
  constructor(canvas, seed = 7) {
    this.canvas = canvas;
    this.seed = seed;
    this.state = "title";
    this.clock = 0;
    this.runs = 0;

    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(window.innerWidth, window.innerHeight, false);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x080b16);
    this.scene.fog = new THREE.Fog(0x0a0f1d, 46, 168);

    this.camera = new THREE.PerspectiveCamera(74, window.innerWidth / window.innerHeight, 0.05, 400);

    this.atlasTexture = this.makeAtlas();
    this.solidMaterial = new THREE.MeshLambertMaterial({ map: this.atlasTexture, vertexColors: true });
    this.glowMaterial = new THREE.MeshBasicMaterial({ map: this.atlasTexture, vertexColors: true });

    this.buildSky();
    this.buildLights();

    this.highlight = new THREE.LineSegments(
      new THREE.EdgesGeometry(new THREE.BoxGeometry(1.004, 1.004, 1.004)),
      new THREE.LineBasicMaterial({ color: 0xfff0c8, transparent: true, opacity: 0.9 })
    );
    this.highlight.visible = false;
    this.scene.add(this.highlight);

    this.input = new Input(canvas);
    this.hud = new Hud();
    this.sound = new Sound();
    this.player = new Player(this.camera);

    this.titleGroup = null;
    this.elapsed = 0;
    this.selected = 0;
    this.mineTimer = 0;
    this.placeTimer = 0;
    this.hurtTimer = 0;
    this.lastTime = performance.now();

    this.resetRun(seed, true);
    this.bindEvents();
  }

  makeAtlas() {
    const canvas = buildAtlasCanvas();
    const tex = new THREE.CanvasTexture(canvas);
    tex.magFilter = THREE.NearestFilter;
    tex.minFilter = THREE.NearestFilter;
    tex.generateMipmaps = false;
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.needsUpdate = true;
    return tex;
  }

  buildSky() {
    const c = document.createElement("canvas");
    c.width = 4;
    c.height = 256;
    const ctx = c.getContext("2d");
    const grad = ctx.createLinearGradient(0, 0, 0, 256);
    grad.addColorStop(0, "#15304d");
    grad.addColorStop(0.42, "#101a30");
    grad.addColorStop(0.72, "#0b0f1e");
    grad.addColorStop(1, "#1b1226");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 4, 256);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    const sky = new THREE.Mesh(
      new THREE.SphereGeometry(260, 24, 18),
      new THREE.MeshBasicMaterial({ map: tex, side: THREE.BackSide, fog: false, depthWrite: false })
    );
    this.scene.add(sky);

    const starCount = 900;
    const positions = new Float32Array(starCount * 3);
    let s = 12345;
    const rnd = () => {
      s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
      return s / 4294967296;
    };
    for (let i = 0; i < starCount; i++) {
      const theta = rnd() * Math.PI * 2;
      const phi = Math.acos(rnd() * 2 - 1);
      const r = 200 + rnd() * 40;
      positions[i * 3] = Math.sin(phi) * Math.cos(theta) * r;
      positions[i * 3 + 1] = Math.cos(phi) * r;
      positions[i * 3 + 2] = Math.sin(phi) * Math.sin(theta) * r;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    const stars = new THREE.Points(
      geo,
      new THREE.PointsMaterial({ color: 0xcfe4ff, size: 1.1, sizeAttenuation: true, fog: false, transparent: true, opacity: 0.85 })
    );
    this.scene.add(stars);
    this.stars = stars;

    // The Warden Star: the warm light the Upfall's lantern answers to.
    const halo = document.createElement("canvas");
    halo.width = 128;
    halo.height = 128;
    const hc = halo.getContext("2d");
    const rg = hc.createRadialGradient(64, 64, 2, 64, 64, 64);
    rg.addColorStop(0, "rgba(255,244,220,1)");
    rg.addColorStop(0.18, "rgba(255,190,110,0.85)");
    rg.addColorStop(0.55, "rgba(255,140,70,0.18)");
    rg.addColorStop(1, "rgba(255,120,60,0)");
    hc.fillStyle = rg;
    hc.fillRect(0, 0, 128, 128);
    const sprite = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: new THREE.CanvasTexture(halo),
        transparent: true,
        depthWrite: false,
        fog: false,
        blending: THREE.AdditiveBlending,
      })
    );
    sprite.position.set(-120, 78, -150);
    sprite.scale.set(90, 90, 1);
    this.scene.add(sprite);
  }

  buildLights() {
    this.scene.add(new THREE.HemisphereLight(0x9fd0ff, 0x2a2038, 0.82));
    const sun = new THREE.DirectionalLight(0xffe7c4, 0.95);
    sun.position.set(-40, 70, 30);
    this.scene.add(sun);
    const under = new THREE.DirectionalLight(0x8fc2ff, 0.64);
    under.position.set(30, -60, -20);
    this.scene.add(under);
    this.scene.add(new THREE.AmbientLight(0x2c3550, 1.0));
  }

  resetRun(seed, first = false) {
    this.seed = seed >>> 0;
    if (this.worldMesh) {
      this.scene.remove(this.worldMesh);
      this.scene.remove(this.worldGlow);
      this.worldMesh.geometry.dispose();
      this.worldGlow.geometry.dispose();
    }
    if (this.creatures) this.scene.remove(this.creatures.root);

    this.world = new World(this.seed);
    this.rebuildMesh();
    this.creatures = new Creatures(this.scene, this.world, this.seed);

    this.player.spawn(this.world, 32, 40, -1);
    this.player.yaw = -0.55;
    this.player.pitch = -0.08;

    this.shards = 0;
    this.mined = 0;
    this.placed = 0;
    this.aether = TUNING.aetherMax;
    this.elapsed = 0;
    this.visited = new Set();
    this.feats = new Set();
    this.selected = 0;
    this.runOver = false;
    this.hud.setShards(0);
    this.hud.setAether(this.aether);
    this.hud.setGravity(this.player.gravitySign);
    this.hud.setHotbar(0);
    this.hud.setFeats(this.feats);
    if (!first) this.runs++;
  }

  rebuildMesh() {
    const { solid, glow } = buildWorldGeometry(this.world);
    if (!this.worldMesh) {
      this.worldMesh = new THREE.Mesh(solid, this.solidMaterial);
      this.worldGlow = new THREE.Mesh(glow, this.glowMaterial);
      this.scene.add(this.worldMesh);
      this.scene.add(this.worldGlow);
    } else {
      this.worldMesh.geometry.dispose();
      this.worldGlow.geometry.dispose();
      this.worldMesh.geometry = solid;
      this.worldGlow.geometry = glow;
    }
  }

  bindEvents() {
    window.addEventListener("resize", () => {
      this.renderer.setSize(window.innerWidth, window.innerHeight, false);
      this.camera.aspect = window.innerWidth / window.innerHeight;
      this.camera.updateProjectionMatrix();
    });

    document.getElementById("title").addEventListener("click", () => {
      this.sound.ensure();
      if (this.state === "paused") {
        this.restoreTitleText();
        document.getElementById("title").hidden = true;
        this.state = "play";
        this.lastTime = performance.now();
        this.input.lock();
      } else {
        this.beginRun();
      }
    });

    document.getElementById("ending").addEventListener("click", () => this.restart());

    this.input.onLockChange = (locked) => {
      if (!locked && this.state === "play") this.pause();
    };
  }

  restoreTitleText() {
    const h1 = document.querySelector("#title h1");
    const start = document.querySelector("#title .start");
    if (h1) h1.textContent = "UPFALL";
    if (start) start.textContent = "Click to fall in";
  }

  beginRun() {
    this.restoreTitleText();
    this.state = "play";
    document.getElementById("title").hidden = true;
    document.getElementById("ending").hidden = true;
    this.hud.show();
    this.input.lock();
    this.hud.toast("Find six Emberglass shards — press F to flip gravity");
  }

  pause() {
    this.state = "paused";
    document.getElementById("title").hidden = false;
    document.querySelector("#title .start").textContent = "Click to resume";
    document.querySelector("#title h1").textContent = "PAUSED";
    this.input.unlock();
  }

  endRun(kind, title, text) {
    this.state = kind;
    this.runOver = true;
    this.input.unlock();
    const overlay = document.getElementById("ending");
    overlay.hidden = false;
    overlay.dataset.kind = kind;
    document.getElementById("endtitle").textContent = title;
    document.getElementById("endtext").textContent = text;
    if (kind === "win") this.sound.win();
    else this.sound.fail();
  }

  restart() {
    this.input.pressed.clear();
    this.input.mineHeld = false;
    this.input.placeHeld = false;
    document.getElementById("ending").hidden = true;
    document.getElementById("title").hidden = true;
    this.restoreTitleText();
    this.resetRun(this.seed + 1);
    this.state = "play";
    this.hud.show();
    this.input.lock();
  }

  award(key) {
    if (this.feats.has(key)) return;
    const feat = FEATS.find((f) => f.key === key);
    if (!feat) return;
    this.feats.add(key);
    this.hud.setFeats(this.feats);
    this.hud.toast(`Feat — ${feat.name}`);
  }

  mine() {
    if (!this.target) return;
    const { x, y, z } = this.target.block;
    const id = this.world.get(x, y, z);
    if (id === BLOCK.AIR) return;
    this.world.set(x, y, z, BLOCK.AIR);
    this.mined++;
    this.sound.mine(id);
    this.award("first_mine");
    if (this.mined >= 20) this.award("deep_dig");

    const shardBiome = this.world.takeShard(x, y, z);
    if (shardBiome) {
      this.shards++;
      this.hud.setShards(this.shards);
      this.hud.pulseShard();
      this.sound.shard();
      this.hud.toast(`Emberglass shard — ${shardBiome}`);
      this.award("first_shard");
      if (this.shards >= TUNING.shardGoal) {
        this.endRun(
          "win",
          "The Upfall is lit",
          `Six shards, one from each biome, and the lantern answers. ${this.mined} blocks mined, ${this.placed} placed, ${this.elapsed.toFixed(0)}s in the Rift.`
        );
      }
    }
    this.rebuildMesh();
  }

  place() {
    if (!this.target) return;
    const n = this.target.normal;
    const x = this.target.block.x + n.x;
    const y = this.target.block.y + n.y;
    const z = this.target.block.z + n.z;
    if (!this.world.inside(x, y, z)) return;
    if (this.world.get(x, y, z) !== BLOCK.AIR) return;
    if (this.overlapsPlayer(x, y, z)) return;
    this.world.set(x, y, z, HOTBAR[this.selected].block);
    this.placed++;
    this.award("first_place");
    this.sound.place();
    this.rebuildMesh();
  }

  overlapsPlayer(x, y, z) {
    const p = this.player.pos;
    const hw = 0.32;
    const h = 1.72;
    return (
      p.x + hw > x && p.x - hw < x + 1 &&
      p.y + h > y && p.y < y + 1 &&
      p.z + hw > z && p.z - hw < z + 1
    );
  }

  trackBiome() {
    const side = this.player.pos.y < MID_Y ? -1 : 1;
    const biome = this.world.biomeAt(Math.floor(this.player.pos.x), Math.floor(this.player.pos.z), side);
    if (biome) {
      this.visited.add(biome.name);
      if (this.visited.size >= 6) this.award("all_biomes");
    }
  }

  update(dt) {
    this.clock += dt;

    // R restarts from any state the run can be in, including a finished one.
    if (this.state !== "title" && this.input.wasPressed("KeyR")) {
      this.input.endFrame();
      this.restart();
      return;
    }

    if (this.state === "title" || this.state === "win" || this.state === "fail") {
      this.input.endFrame();
      const t = this.clock * 0.12;
      const radius = 62;
      this.camera.position.set(Math.cos(t) * radius, 26 + Math.sin(t * 0.7) * 4, Math.sin(t) * radius);
      this.camera.up.set(0, 1, 0);
      this.camera.lookAt(0, 25, 0);
      this.creatures.update(dt, this.player, this.clock);
      return;
    }

    if (this.state === "paused") return;

    this.elapsed += dt;

    const mouse = this.input.takeMouse();
    if (this.input.locked) this.player.look(mouse.dx, mouse.dy);

    const move = {
      x: (this.input.held("KeyD") ? 1 : 0) - (this.input.held("KeyA") ? 1 : 0),
      z: (this.input.held("KeyW") ? 1 : 0) - (this.input.held("KeyS") ? 1 : 0),
    };
    const jump = this.input.held("Space");
    const sprint = this.input.held("ShiftLeft") || this.input.held("ShiftRight");

    this.player.update(dt, move, jump, sprint, this.world);

    if (this.input.wasPressed("KeyF")) {
      this.player.flip();
      this.hud.setGravity(this.player.gravitySign);
      this.sound.flip();
      this.award("first_flip");
    }

    for (let i = 0; i < 4; i++) {
      if (this.input.wasPressed(`Digit${i + 1}`)) {
        this.selected = i;
        this.hud.setHotbar(i);
      }
    }

    if (this.input.wasPressed("KeyR")) {
      this.restart();
      return;
    }

    this.trackBiome();
    if (this.player.grounded && this.player.gravitySign > 0) this.award("ceiling_walk");

    this.target = raycastVoxel(this.world, this.player.eye, this.player.facing, TUNING.reach);
    if (this.target) {
      this.highlight.visible = true;
      this.highlight.position.set(this.target.block.x + 0.5, this.target.block.y + 0.5, this.target.block.z + 0.5);
    } else {
      this.highlight.visible = false;
    }

    this.mineTimer -= dt;
    this.placeTimer -= dt;
    if (this.input.mineHeld && this.mineTimer <= 0) {
      this.mine();
      this.mineTimer = 0.24;
    }
    if (this.input.placeHeld && this.placeTimer <= 0) {
      this.place();
      this.placeTimer = 0.2;
    }

    this.creatures.update(dt, this.player, this.clock);

    const threat = this.creatures.threatNear(this.player.eye, 2.6);
    let drain = 0;
    if (this.player.grounded) {
      this.aether = Math.min(TUNING.aetherMax, this.aether + 20 * dt);
    } else {
      drain += 7;
    }
    if (threat) {
      drain += 20;
      this.hurtTimer -= dt;
      if (this.hurtTimer <= 0) {
        this.sound.hurt();
        this.hurtTimer = 0.5;
      }
    }
    this.aether -= drain * dt;
    this.hud.setAether(this.aether);

    if (this.elapsed > 60 && this.aether >= TUNING.aetherMax) this.award("unharmed");

    if (this.aether <= 0) {
      this.aether = 0;
      this.hud.setAether(0);
      this.endRun(
        "fail",
        "Lost to the Rift",
        `Your Aether ran out. ${this.shards} of 6 shards recovered, ${this.mined} blocks mined, ${this.elapsed.toFixed(0)}s adrift. Press R to try again.`
      );
    }

    this.input.endFrame();
  }

  render() {
    this.renderer.render(this.scene, this.camera);
  }

  loop() {
    const now = performance.now();
    const dt = Math.min(0.05, (now - this.lastTime) / 1000);
    this.lastTime = now;
    this.update(dt);
    this.render();
    requestAnimationFrame(() => this.loop());
  }

  start() {
    this.loop();
  }
}
