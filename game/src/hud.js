// The heads-up display: the goal, the Aether meter, the feats list, the hotbar and toasts.
// Everything here is DOM, so text stays crisp over the WebGL canvas.
import { FEATS, HOTBAR, TUNING } from "./config.js";

export class Hud {
  constructor() {
    this.root = document.getElementById("hud");
    this.shards = document.getElementById("shards");
    this.aether = document.getElementById("aether");
    this.gravity = document.getElementById("gravity");
    this.featList = document.getElementById("featlist");
    this.slots = [...document.querySelectorAll(".slot")];
    this.toastBox = document.getElementById("toast");

    this.featList.innerHTML = FEATS.map(
      (f) => `<li data-feat="${f.key}" title="${f.hint}">${f.name}</li>`
    ).join("");
  }

  show() {
    this.root.hidden = false;
  }

  hide() {
    this.root.hidden = true;
  }

  setShards(count) {
    this.shards.textContent = `Emberglass ${count} / ${TUNING.shardGoal}`;
  }

  setAether(value) {
    const pct = Math.max(0, Math.min(100, (value / TUNING.aetherMax) * 100));
    this.aether.style.width = `${pct}%`;
    this.aether.classList.toggle("low", pct < 35);
  }

  setGravity(sign) {
    const up = sign > 0;
    this.gravity.textContent = up ? "Gravity: up — hanging from The Upfall" : "Gravity: down — standing on Underreach";
    this.gravity.classList.toggle("up", up);
  }

  setHotbar(index) {
    this.slots.forEach((slot, i) => slot.classList.toggle("on", i === index));
  }

  setFeats(unlocked) {
    for (const li of this.featList.children) {
      li.classList.toggle("on", unlocked.has(li.dataset.feat));
    }
  }

  toast(text) {
    const line = document.createElement("div");
    line.className = "toastline";
    line.textContent = text;
    this.toastBox.appendChild(line);
    setTimeout(() => line.remove(), 2600);
  }

  pulseShard() {
    this.shards.animate(
      [
        { transform: "scale(1)", color: "#fff6e2" },
        { transform: "scale(1.14)", color: "#ffb45c" },
        { transform: "scale(1)", color: "#fff6e2" },
      ],
      { duration: 520, easing: "ease-out" }
    );
  }

  static hotbarNames() {
    return HOTBAR.map((h) => h.name);
  }
}
