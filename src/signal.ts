/** Eases toward a target, framerate-independent. `tau` is the time constant in seconds. */
export const ease = (from: number, to: number, dt: number, tau: number): number =>
  to + (from - to) * Math.exp(-dt / tau);

/** Slow attack and slower release keep beats as swells and never flashes. */
const ATTACK = 0.22;
const RELEASE = 1.1;
/** Lively's loopback capture stops sending data during silence, so staleness means quiet. */
const STALE_AFTER = 0.6;
const SILENCE = 1e-4;

/** One frequency range, normalised to its own recent peak so system volume barely matters. */
class Band {
  value = 0;
  private raw = 0;
  private peak: number;

  constructor(
    private readonly from: number,
    private readonly to: number,
    private readonly floor: number,
  ) {
    this.peak = floor;
  }

  read(bins: ArrayLike<number>): number {
    let sum = 0;
    const end = Math.min(this.to, bins.length);
    for (let i = this.from; i < end; i++) {
      const v = Math.abs(bins[i] ?? 0);
      if (Number.isFinite(v)) sum += v * v;
    }
    this.raw = Math.sqrt(sum / Math.max(1, end - this.from));
    return this.raw;
  }

  update(dt: number, live: boolean): void {
    const raw = live ? this.raw : 0;
    this.peak = Math.max(this.floor, raw, ease(this.peak, this.floor, dt, 25));
    const target = Math.min(1, raw / this.peak);
    this.value = ease(this.value, target, dt, target > this.value ? ATTACK : RELEASE);
  }
}

/** Seconds of field time between stored samples. */
const STEP = 0.05;
export const HISTORY = 256;

/**
 * Turns system audio into three calm envelopes, blended with a synthetic swell
 * when nothing is playing. The main envelope is also recorded over time, and the
 * renderer lays that record out as rings travelling away from the source.
 */
export class Signal {
  readonly low = new Band(0, 10, 0.02);
  readonly mid = new Band(10, 48, 0.008);
  readonly high = new Band(48, 128, 0.003);
  /** 0 = ambient only, 1 = audio is driving the field. */
  presence = 0;
  level = 0;
  /** Newest sample first. */
  readonly history = new Float32Array(HISTORY);

  private readonly ring = new Float32Array(HISTORY + 1);
  private head = 0;
  private carry = 0;
  private time = 0;
  private lastAudio = -Infinity;
  /** Audio envelope smoothed once more, so a drum beat becomes a broad ring. */
  private swell = 0;

  constructor() {
    // Start with a full record so the first frame already has ripples in it.
    for (let i = 0; i < this.ring.length; i++) this.advance(STEP);
  }

  feed(bins: ArrayLike<number>, now: number): void {
    const loudest = Math.max(this.low.read(bins), this.mid.read(bins), this.high.read(bins));
    if (loudest > SILENCE) this.lastAudio = now;
  }

  /** `dt` is wall time; `fieldDt` is scaled by the wave speed setting. */
  update(now: number, dt: number, fieldDt: number): void {
    const live = now - this.lastAudio < STALE_AFTER;
    for (const band of [this.low, this.mid, this.high]) band.update(dt, live);
    this.presence = ease(this.presence, live ? 1 : 0, dt, live ? 0.8 : 2.5);
    this.advance(fieldDt);
  }

  private advance(fieldDt: number): void {
    this.time += fieldDt;
    this.swell = ease(this.swell, 0.75 * this.low.value + 0.35 * this.mid.value, fieldDt, 0.35);
    this.level = ambient(this.time) * (1 - this.presence) + this.swell * this.presence;

    this.carry += fieldDt;
    while (this.carry >= STEP) {
      this.carry -= STEP;
      this.head = (this.head + 1) % this.ring.length;
      this.ring[this.head] = this.level;
    }

    // Interpolate between stored samples so the rings glide between steps.
    const fraction = this.carry / STEP;
    const size = this.ring.length;
    for (let i = 0; i < HISTORY; i++) {
      const newer = i === 0 ? this.level : this.ring[(this.head - i + 1 + size) % size]!;
      const older = this.ring[(this.head - i + size) % size]!;
      this.history[i] = older + (newer - older) * fraction;
    }
  }
}

/** Overlapping slow swells with unrelated periods, so the pattern never visibly loops. */
function ambient(t: number): number {
  const swell = 0.5 + 0.5 * Math.sin(t * 0.23);
  return 0.2 + 0.13 * Math.sin(t * 1.7) * (0.4 + 0.6 * swell) + 0.07 * Math.sin(t * 2.63 + 1.3);
}
