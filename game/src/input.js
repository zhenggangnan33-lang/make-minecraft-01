// Keyboard, mouse and pointer lock, kept apart from the game rules: this module only says
// what is held and what was pressed this frame.

export class Input {
  constructor(canvas) {
    this.canvas = canvas;
    this.keys = new Set();
    this.pressed = new Set();
    this.mouse = { dx: 0, dy: 0 };
    this.mineHeld = false;
    this.placeHeld = false;
    this.locked = false;
    this.enabled = false;

    this.onLockChange = null;

    window.addEventListener("keydown", (e) => {
      if (e.repeat) return;
      const code = e.code;
      this.keys.add(code);
      this.pressed.add(code);
      if (["Space", "KeyW", "KeyA", "KeyS", "KeyD"].includes(code) && this.locked) e.preventDefault();
    });
    window.addEventListener("keyup", (e) => this.keys.delete(e.code));
    window.addEventListener("blur", () => {
      this.keys.clear();
      this.mineHeld = false;
      this.placeHeld = false;
    });

    canvas.addEventListener("contextmenu", (e) => e.preventDefault());

    document.addEventListener("mousemove", (e) => {
      if (!this.locked) return;
      this.mouse.dx += e.movementX;
      this.mouse.dy += e.movementY;
    });

    canvas.addEventListener("mousedown", (e) => {
      if (!this.locked) return;
      if (e.button === 0) {
        this.mineHeld = true;
        this.pressed.add("Mouse0");
      }
      if (e.button === 2) {
        this.placeHeld = true;
        this.pressed.add("Mouse2");
      }
    });
    window.addEventListener("mouseup", (e) => {
      if (e.button === 0) this.mineHeld = false;
      if (e.button === 2) this.placeHeld = false;
    });

    document.addEventListener("pointerlockchange", () => {
      this.locked = document.pointerLockElement === this.canvas;
      if (!this.locked) {
        this.mineHeld = false;
        this.placeHeld = false;
      }
      if (this.onLockChange) this.onLockChange(this.locked);
    });
  }

  lock() {
    if (this.locked) return;
    const p = this.canvas.requestPointerLock();
    if (p && typeof p.catch === "function") p.catch(() => {});
  }

  unlock() {
    if (document.pointerLockElement) document.exitPointerLock();
  }

  held(code) {
    return this.keys.has(code);
  }

  wasPressed(code) {
    return this.pressed.has(code);
  }

  takeMouse() {
    const out = { dx: this.mouse.dx, dy: this.mouse.dy };
    this.mouse.dx = 0;
    this.mouse.dy = 0;
    return out;
  }

  endFrame() {
    this.pressed.clear();
  }
}
