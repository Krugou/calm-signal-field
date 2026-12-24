type Rgb = readonly [number, number, number];

export interface Palette {
  /** Valley floor. */
  deep: Rgb;
  /** High ground fill. */
  rise: Rgb;
  /** Contour lines and lattice. */
  line: Rgb;
  /** Peaks and bloom. */
  glow: Rgb;
}

const rgb = (hex: string): Rgb => {
  const n = parseInt(hex, 16);
  return [(n >> 16) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
};

const palette = (deep: string, rise: string, line: string, glow: string): Palette => ({
  deep: rgb(deep),
  rise: rgb(rise),
  line: rgb(line),
  glow: rgb(glow),
});

/** Same order as the dropdown in lively/LivelyProperties.json. */
export const palettes: readonly Palette[] = [
  palette('050c12', '0f2a35', '5aa0a8', 'e3c98f'), // Tidewater
  palette('0c0807', '2a1712', '9a6650', 'f0a868'), // Ember
  palette('070b08', '16241a', '6d8f6c', 'c9d48e'), // Moss
  palette('0a0911', '211b33', '7d76a6', 'e3a5b0'), // Dusk
  palette('090a0b', '1b1d20', '7c8288', 'd5d9dc'), // Graphite
];
