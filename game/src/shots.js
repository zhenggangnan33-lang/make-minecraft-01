// Staged scenes for the entry's screenshots: ?shot=<name>&seed=<n> freezes the game in a
// frame worth photographing and sets window.__shotReady once it has been drawn.
import { BLOCK, TUNING } from "./config.js";

function stageCamera(game, pos, look, roll = 0) {
  game.camera.position.set(pos[0], pos[1], pos[2]);
  game.camera.up.set(0, 1, 0);
  game.camera.lookAt(look[0], look[1], look[2]);
  if (roll) game.camera.rotateZ(roll);
}

function hideOverlays() {
  document.getElementById("title").hidden = true;
  document.getElementById("ending").hidden = true;
}

function showHud(game) {
  game.hud.show();
  game.hud.setShards(game.shards);
  game.hud.setAether(game.aether);
  game.hud.setGravity(game.player.gravitySign);
  game.hud.setHotbar(game.selected);
  game.hud.setFeats(game.feats);
}

function carve(game, cells) {
  for (const [x, y, z] of cells) game.world.set(x, y, z, BLOCK.AIR);
}

function buildTower(game, x, y, z, height, block) {
  for (let h = 0; h < height; h++) game.world.set(x, y + h, z, block);
}

export function applyShot(game, name) {
  game.clock = 12.5;
  game.state = "paused";

  if (name === "start") {
    hideOverlays();
    document.getElementById("title").hidden = false;
    game.hud.hide();
    stageCamera(game, [46, 24.5, 66], [32, 27, 30]);
    return;
  }

  hideOverlays();

  if (name === "play") {
    const surface = game.world.surfaceOf(32, 47, -1) ?? TUNING.floorSurface;
    // A two-block scaffold the player built, a mined trench, and a small tower ahead.
    buildTower(game, 32, surface, 47, 2, BLOCK.EMBERBRICK);
    carve(game, [
      [30, surface, 42], [31, surface, 42], [30, surface - 1, 42],
      [31, surface, 43], [31, surface + 1, 38],
    ]);
    buildTower(game, 28, surface + 1, 42, 4, BLOCK.PALEPLANK);
    buildTower(game, 29, surface + 1, 42, 2, BLOCK.EMBERBRICK);
    buildTower(game, 28, surface + 1, 43, 1, BLOCK.LUMENMOSS);
    buildTower(game, 29, surface + 1, 43, 1, BLOCK.RIFTSHALE);
    game.world.set(27, surface + 1, 41, BLOCK.AMBERGLASS);
    game.rebuildMesh();

    game.player.pos.set(32.5, surface + 2, 47.5);
    game.player.gravitySign = -1;
    game.player.grounded = true;
    game.shards = 2;
    game.mined = 17;
    game.placed = 6;
    game.aether = 74;
    game.elapsed = 96;
    game.feats = new Set(["first_mine", "first_place", "first_flip", "first_shard", "ceiling_walk"]);
    game.visited = new Set(["Mossgloam", "Cinderreach", "Pale Vault"]);
    game.selected = 0;
    showHud(game);
    game.player.yaw = 0.06;
    game.player.pitch = 0.2;
    game.camera.position.copy(game.player.eye);
    game.camera.rotation.set(game.player.pitch, game.player.yaw, 0);
    game.highlight.visible = true;
    game.highlight.position.set(33.5, surface + 1.5, 41.5);
    return;
  }

  if (name === "flip") {
    const sx = 32;
    const sz = 30;
    if (game.world.get(sx, 27, sz) === BLOCK.AIR) game.world.set(sx, 27, sz, BLOCK.RIFTSHALE);
    game.world.set(sx + 1, 27, sz, BLOCK.AMBERGLASS);
    game.rebuildMesh();

    game.player.pos.set(31.2, 26.4, 32.2);
    game.player.gravitySign = 1;
    game.player.grounded = false;
    game.player.roll = Math.PI;
    game.player.yaw = 0.3;
    game.player.pitch = 0.06;
    game.shards = 4;
    game.mined = 41;
    game.placed = 12;
    game.aether = 58;
    game.elapsed = 148;
    game.feats = new Set(["first_mine", "first_place", "first_flip", "first_shard", "ceiling_walk", "deep_dig"]);
    showHud(game);
    game.camera.position.copy(game.player.eye);
    game.camera.rotation.set(game.player.pitch, game.player.yaw, Math.PI);
    game.highlight.visible = false;
    return;
  }

  if (name === "fail") {
    showHud(game);
    game.hud.setAether(0);
    game.shards = 3;
    game.aether = 0;
    game.hud.setShards(3);
    game.endRun(
      "fail",
      "Lost to the Rift",
      "Your Aether ran out. 3 of 6 shards recovered, 28 blocks mined, 212s adrift. Press R to try again."
    );
    stageCamera(game, [46, 30, 58], [32, 24, 32]);
    return;
  }

  if (name === "win") {
    showHud(game);
    game.shards = 6;
    game.aether = 88;
    game.hud.setShards(6);
    game.hud.setAether(88);
    game.endRun(
      "win",
      "The Upfall is lit",
      "Six shards, one from each biome, and the lantern answers. 63 blocks mined, 19 placed, 304s in the Rift."
    );
    stageCamera(game, [40, 34, 52], [32, 28, 32]);
    return;
  }

  stageCamera(game, [52, 40, 66], [30, 26, 30]);
}
