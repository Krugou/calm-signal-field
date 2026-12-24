import { connectLively } from './lively';
import { palettes, type Palette } from './palettes';
import { Pointer } from './pointer';
import { Renderer } from './renderer';
import { applyQuery, settings } from './settings';
import { ease, Signal } from './signal';

applyQuery(location.search);

const signal = new Signal();
const pointer = new Pointer();
const renderer = new Renderer(document.querySelector<HTMLCanvasElement>('#field')!);

/** Must match the `c.z & 255` wrap in the height shader. */
const LATTICE_PERIOD = 256;
const PHASE_RATES = [0.021, 0.017, 0.03, 0.043] as const;
const phase: [number, number, number, number] = [3.1, 41.7, 12.4, 87.9];

const targetPalette = () => palettes[settings.palette]!;
let palette: Palette = targetPalette();
let density = settings.density;
let reactivity = settings.audioReactivity;
let fieldTime = 40;

function blend(from: Palette, to: Palette, dt: number): Palette {
  const mix = (key: keyof Palette) =>
    [0, 1, 2].map((i) => ease(from[key][i]!, to[key][i]!, dt, 0.5)) as [number, number, number];
  return { deep: mix('deep'), rise: mix('rise'), line: mix('line'), glow: mix('glow') };
}

function step(now: number, dt: number): void {
  // Settings glide too, so nothing jumps while sliders are dragged.
  density = ease(density, settings.density, dt, 0.35);
  reactivity = ease(reactivity, settings.audioReactivity, dt, 0.35);
  palette = blend(palette, targetPalette(), dt);

  const fieldDt = dt * (settings.waveSpeed / 40);
  fieldTime += fieldDt;
  PHASE_RATES.forEach((rate, i) => (phase[i] = (phase[i]! + rate * fieldDt) % LATTICE_PERIOD));
  signal.update(now, dt, fieldDt);
  pointer.update(now, dt, settings.cursorInteraction);

  // At zero reactivity the field keeps its ambient motion only while nothing plays.
  const audio = signal.presence * (reactivity / 50);
  const wide = window.innerWidth >= window.innerHeight;
  const roam = [0.42 * Math.sin(fieldTime * 0.031), 0.2 * Math.cos(fieldTime * 0.023)] as const;

  renderer.draw({
    phase,
    drift: [1.5 * Math.sin(fieldTime * 0.0061), 1.5 * Math.cos(fieldTime * 0.0047)],
    source: wide ? roam : [roam[1], roam[0]],
    pointer,
    history: signal.history,
    swell: 0.3 * audio * signal.mid.value,
    ripple: 0.3 * (1 - signal.presence) + 0.26 * audio,
    bloom: 0.3 * signal.level * (1 - signal.presence) + 0.7 * audio * signal.low.value,
    shimmer: audio * signal.high.value,
    levels: 7 + density * 0.17,
    lattice: 9 + density * 0.24,
    palette,
  });
}

// --- Frame loop -------------------------------------------------------------

/** Nothing moves fast enough to need more; 30 is plenty when only the terrain drifts. */
const ACTIVE_FPS = 60;
const IDLE_FPS = 30;

let request = 0;
let last = 0;
let pausedByLively = false;

function loop(milliseconds: number): void {
  request = requestAnimationFrame(loop);
  const now = milliseconds / 1000;
  const active = pointer.strength > 0.01 || signal.presence > 0.05;
  // The small allowance stops a 60 Hz display from missing every other frame.
  if (now - last < 1 / (active ? ACTIVE_FPS : IDLE_FPS) - 0.003) return;
  // Clamped so the field resumes where it stopped after a pause.
  const dt = Math.min(now - last, 0.1);
  last = now;
  step(now, dt);
}

function updatePlayback(): void {
  const run = !pausedByLively && !document.hidden;
  if (run && !request) {
    request = requestAnimationFrame(loop);
  } else if (!run && request) {
    cancelAnimationFrame(request);
    request = 0;
  }
}

connectLively({
  onAudio: (bins) => signal.feed(bins, performance.now() / 1000),
  onPause: (paused) => {
    pausedByLively = paused;
    updatePlayback();
  },
});
document.addEventListener('visibilitychange', updatePlayback);
updatePlayback();
