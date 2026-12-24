import { applySetting } from './settings';

declare global {
  interface Window {
    livelyPropertyListener?: (name: string, value: unknown) => void;
    livelyAudioListener?: (bins: number[]) => void;
    livelyWallpaperPlaybackChanged?: (data: string | { IsPaused: boolean }) => void;
  }
}

interface LivelyHandlers {
  onAudio(bins: ArrayLike<number>): void;
  onPause(paused: boolean): void;
}

/** Registers the global functions Lively calls into. */
export function connectLively({ onAudio, onPause }: LivelyHandlers): void {
  window.livelyPropertyListener = applySetting;
  window.livelyAudioListener = (bins) => {
    if (bins?.length) onAudio(bins);
  };
  window.livelyWallpaperPlaybackChanged = (data) => {
    const state = typeof data === 'string' ? JSON.parse(data) : data;
    onPause(Boolean(state?.IsPaused));
  };
}
