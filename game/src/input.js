// Keyboard and mouse input for Lantern Hollow. Keys move one cell at a time
// (WASD and arrows, buffered so a held direction keeps answering at once);
// mouse clicks step to an adjacent cell, queue a click-to-walk path, or
// press the on-canvas buttons. All handlers report through callbacks.
export const KEY_DIRECTIONS = {
  ArrowUp: { dx: 0, dy: -1 },
  ArrowDown: { dx: 0, dy: 1 },
  ArrowLeft: { dx: -1, dy: 0 },
  ArrowRight: { dx: 1, dy: 0 },
  w: { dx: 0, dy: -1 },
  W: { dx: 0, dy: -1 },
  s: { dx: 0, dy: 1 },
  S: { dx: 0, dy: 1 },
  a: { dx: -1, dy: 0 },
  A: { dx: -1, dy: 0 },
  d: { dx: 1, dy: 0 },
  D: { dx: 1, dy: 0 },
};

export class InputHandler {
  constructor(canvas, callbacks) {
    this.canvas = canvas;
    this.callbacks = callbacks;
    this.heldDirection = null;
    this.onKeyDown = this.onKeyDown.bind(this);
    this.onKeyUp = this.onKeyUp.bind(this);
    this.onPointerDown = this.onPointerDown.bind(this);
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    canvas.addEventListener('pointerdown', this.onPointerDown);
  }

  onKeyDown(event) {
    const direction = KEY_DIRECTIONS[event.key];
    if (direction) {
      event.preventDefault();
      if (!event.repeat) this.heldDirection = direction;
      this.callbacks.onStep(direction);
      return;
    }
    if (event.key === ' ' || event.key === 'f' || event.key === 'F') {
      event.preventDefault();
      this.callbacks.onBreakWall();
    }
    if (event.key === 'l' || event.key === 'L') {
      this.callbacks.onFlare();
    }
    if (event.key === 'm' || event.key === 'M') {
      this.callbacks.onMute();
    }
    if (event.key === 'Enter' || event.key === ' ') {
      this.callbacks.onConfirm();
    }
    if (event.key === 'r' || event.key === 'R') {
      this.callbacks.onRestart();
    }
  }

  onKeyUp(event) {
    const direction = KEY_DIRECTIONS[event.key];
    if (direction && this.heldDirection === direction) this.heldDirection = null;
  }

  onPointerDown(event) {
    const rect = this.canvas.getBoundingClientRect();
    const x = ((event.clientX - rect.left) / rect.width) * this.canvas.width;
    const y = ((event.clientY - rect.top) / rect.height) * this.canvas.height;
    this.callbacks.onPointer(x, y);
  }

  // Repeat the held direction while a key stays down, for instant movement.
  repeatHeld() {
    if (this.heldDirection) this.callbacks.onStep(this.heldDirection);
  }
}
