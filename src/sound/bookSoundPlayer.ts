import {
  renderBookSound,
  SOUND_SAMPLE_RATE,
  type BookSoundKind,
} from "./bookSounds";

export type PlayOptions = {
  durationMs: number;
  /** -1 is the left page, 1 is the right page. A pair sweeps between them. */
  pan?: readonly [from: number, to: number];
  gain?: number;
};

export type BookSoundPlayer = {
  /** Must run inside a real user gesture; browsers keep audio locked until then. */
  unlock(): void;
  setEnabled(enabled: boolean): void;
  play(kind: BookSoundKind, options: PlayOptions): void;
  /** Computes one missing variant. Returns false once everything is ready. */
  prepareNext(sounds: ReadonlyArray<readonly [BookSoundKind, number]>): boolean;
};

/** One knob for every book sound together. */
export const BOOK_VOLUME = 0.1;
const VARIANTS = 4;
const PAN_WIDTH = 0.35;
/** Sound that could not start in time is dropped, never played late. */
const MAX_LATENESS_MS = 140;

export function createBookSoundPlayer(
  createContext: () => AudioContext | null = () =>
    typeof AudioContext === "undefined" ? null : new AudioContext(),
): BookSoundPlayer {
  let context: AudioContext | null = null;
  let output: GainNode | null = null;
  let enabled = true;
  const samplesCache = new Map<string, Float32Array>();
  const cache = new Map<string, AudioBuffer>();
  const lastVariant = new Map<string, number>();

  const ensureContext = () => {
    if (context) return context;
    context = createContext();
    if (!context) return null;
    output = context.createGain();
    output.gain.value = enabled ? BOOK_VOLUME : 0;
    output.connect(context.destination);
    return context;
  };

  const samplesFor = (kind: BookSoundKind, durationMs: number, variant: number) => {
    const key = `${kind}:${durationMs}:${variant}`;
    let samples = samplesCache.get(key);
    if (!samples) {
      samples = renderBookSound(kind, durationMs, 101 + variant * 7_919);
      samplesCache.set(key, samples);
    }
    return samples;
  };

  const bufferFor = (audio: AudioContext, kind: BookSoundKind, durationMs: number) => {
    const name = `${kind}:${durationMs}`;
    let variant = Math.floor(Math.random() * VARIANTS);
    if (variant === lastVariant.get(name)) variant = (variant + 1) % VARIANTS;
    lastVariant.set(name, variant);

    const key = `${name}:${variant}`;
    const cached = cache.get(key);
    if (cached) return cached;
    const samples = samplesFor(kind, durationMs, variant);
    const buffer = audio.createBuffer(1, samples.length, SOUND_SAMPLE_RATE);
    buffer.getChannelData(0).set(samples);
    cache.set(key, buffer);
    return buffer;
  };

  const start = (audio: AudioContext, kind: BookSoundKind, options: PlayOptions) => {
    if (!output) return;
    const source = audio.createBufferSource();
    source.buffer = bufferFor(audio, kind, options.durationMs);
    source.playbackRate.value = 0.97 + Math.random() * 0.06;

    const level = audio.createGain();
    level.gain.value = options.gain ?? 1;
    source.connect(level);

    if (options.pan && typeof audio.createStereoPanner === "function") {
      const panner = audio.createStereoPanner();
      const [from, to] = options.pan;
      const now = audio.currentTime;
      panner.pan.setValueAtTime(from * PAN_WIDTH, now);
      panner.pan.linearRampToValueAtTime(to * PAN_WIDTH, now + options.durationMs / 1_000);
      level.connect(panner);
      panner.connect(output);
    } else {
      level.connect(output);
    }
    source.start();
  };

  return {
    unlock() {
      const audio = ensureContext();
      if (audio && audio.state !== "running") void audio.resume().catch(() => undefined);
    },
    setEnabled(next) {
      enabled = next;
      if (context && output) output.gain.setTargetAtTime(next ? BOOK_VOLUME : 0, context.currentTime, 0.015);
    },
    play(kind, options) {
      if (!enabled) return;
      // Sound is decoration: it must never be able to break a page turn.
      try {
        const audio = ensureContext();
        if (!audio) return;
        if (audio.state === "running") {
          start(audio, kind, options);
          return;
        }
        const requestedAt = performance.now();
        void audio.resume().then(() => {
          if (enabled && performance.now() - requestedAt < MAX_LATENESS_MS) start(audio, kind, options);
        }).catch(() => undefined);
      } catch {
        // Unsupported or blocked audio stays silent.
      }
    },
    prepareNext(sounds) {
      for (const [kind, durationMs] of sounds) {
        for (let variant = 0; variant < VARIANTS; variant += 1) {
          if (samplesCache.has(`${kind}:${durationMs}:${variant}`)) continue;
          samplesFor(kind, durationMs, variant);
          return true;
        }
      }
      return false;
    },
  };
}

export const bookSounds = createBookSoundPlayer();

const GESTURES = ["pointerdown", "pointerup", "touchend", "click", "keydown"] as const;

export function installBookSoundUnlock(target: Window, player: BookSoundPlayer = bookSounds): () => void {
  const unlock = () => player.unlock();
  // Stays installed: iOS suspends audio again after a call or an app switch.
  for (const name of GESTURES) target.addEventListener(name, unlock, { capture: true, passive: true });
  return () => {
    for (const name of GESTURES) target.removeEventListener(name, unlock, true);
  };
}

/** Computes sounds a few milliseconds at a time while the closed book rests, so
    none of that work lands inside a turn. */
export function prepareBookSounds(
  sounds: ReadonlyArray<readonly [BookSoundKind, number]>,
  player: BookSoundPlayer = bookSounds,
): () => void {
  let timer = 0;
  const step = () => {
    if (player.prepareNext(sounds)) timer = window.setTimeout(step, 24);
  };
  timer = window.setTimeout(step, 120);
  return () => window.clearTimeout(timer);
}
