// Entry point: read the query string, build the world, and either play or stage a shot.
import { Game } from "./game.js";
import { applyShot } from "./shots.js";

const params = new URLSearchParams(location.search);
const seedParam = Number(params.get("seed"));
const seed = Number.isFinite(seedParam) && seedParam !== 0 ? seedParam : 7;
const shot = params.get("shot");

const canvas = document.getElementById("view");
const game = new Game(canvas, seed);

window.__upfall = game;
window.__shotReady = false;

if (shot) {
  applyShot(game, shot);
  // Draw twice so textures and the canvas size are settled before the shutter.
  requestAnimationFrame(() => {
    game.render();
    requestAnimationFrame(() => {
      game.render();
      window.__shotReady = true;
    });
  });
} else {
  game.start();
  window.__shotReady = true;
}
