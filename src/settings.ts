import properties from '../lively/LivelyProperties.json';

export interface Settings {
  /** Index into the palette list. */
  palette: number;
  /** Sliders, 0-100. */
  waveSpeed: number;
  audioReactivity: number;
  density: number;
  cursorInteraction: boolean;
}

// LivelyProperties.json is the single source of defaults, ranges and palette order.
export const settings: Settings = {
  palette: properties.palette.value,
  waveSpeed: properties.waveSpeed.value,
  audioReactivity: properties.audioReactivity.value,
  density: properties.density.value,
  cursorInteraction: properties.cursorInteraction.value,
};

/** Applies one setting. Unknown names and invalid values are ignored. */
export function applySetting(name: string, value: unknown): void {
  switch (name) {
    case 'palette': {
      const items = properties.palette.items;
      const named = items.findIndex((item) => item.toLowerCase() === String(value).toLowerCase());
      const index = named >= 0 ? named : Number(value);
      if (Number.isInteger(index) && index >= 0 && index < items.length) settings.palette = index;
      break;
    }
    case 'waveSpeed':
    case 'audioReactivity':
    case 'density': {
      const { min, max } = properties[name];
      const number = Number(value);
      if (Number.isFinite(number)) settings[name] = Math.min(max, Math.max(min, number));
      break;
    }
    case 'cursorInteraction':
      settings.cursorInteraction = value === true || /^(true|1|on)$/i.test(String(value));
      break;
  }
}

/** Lively shows no Customise menu for URL wallpapers, so the query string fills that role. */
export function applyQuery(search: string): void {
  for (const [name, value] of new URLSearchParams(search)) applySetting(name, value);
}
