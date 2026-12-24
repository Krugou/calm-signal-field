import { ease } from './signal';

/** A parked cursor lets the field close over it again after this many seconds. */
const IDLE_AFTER = 5;

/** Tracks the cursor with enough lag that the field feels viscous. Coordinates are CSS pixels. */
export class Pointer {
  x = 0;
  y = 0;
  /** 0-1, how far the field is currently parted. */
  strength = 0;
  private targetX = 0;
  private targetY = 0;
  private lastMove = -Infinity;

  constructor() {
    const move = (event: PointerEvent) => {
      this.targetX = event.clientX;
      this.targetY = event.clientY;
      this.lastMove = performance.now() / 1000;
      if (this.strength < 0.02) {
        this.x = this.targetX;
        this.y = this.targetY;
      }
    };
    window.addEventListener('pointermove', move, { passive: true });
    window.addEventListener('pointerdown', move, { passive: true });
    document.documentElement.addEventListener('pointerleave', () => (this.lastMove = -Infinity));
  }

  update(now: number, dt: number, enabled: boolean): void {
    const active = enabled && now - this.lastMove < IDLE_AFTER;
    this.strength = ease(this.strength, active ? 1 : 0, dt, active ? 0.45 : 1.4);
    this.x = ease(this.x, this.targetX, dt, 0.16);
    this.y = ease(this.y, this.targetY, dt, 0.16);
  }
}
