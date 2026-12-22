/** Every book sound is computed, not recorded: filtered noise for paper, air and
    friction, damped modes for the board meeting the table. Pure functions, so the
    same code runs in the browser and in tests. */

export type BookSoundKind = "page" | "cover" | "lift" | "rotate" | "slide" | "place";

export const SOUND_SAMPLE_RATE = 44_100;

/** The turn itself ends at durationMs; the rest is the natural decay after it. */
const TAIL_MS: Record<BookSoundKind, number> = {
  page: 140,
  cover: 260,
  lift: 60,
  rotate: 120,
  slide: 90,
  place: 0,
};

/** Level of the loudest 30ms. Page turns repeat, so they stay among the softest. */
const LEVEL: Record<BookSoundKind, number> = {
  page: 0.05,
  cover: 0.085,
  lift: 0.02,
  rotate: 0.06,
  slide: 0.045,
  place: 0.22,
};

type Random = () => number;

function createRandom(seed: number): Random {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let value = Math.imul(state ^ (state >>> 15), 1 | state);
    value = (value + Math.imul(value ^ (value >>> 7), 61 | value)) ^ value;
    return ((value ^ (value >>> 14)) >>> 0) / 4_294_967_296;
  };
}

/** State-variable filter that stays stable while its cutoff moves. */
function createFilter() {
  let low = 0;
  let band = 0;
  return (input: number, cutoff: number, q: number) => {
    const g = Math.tan((Math.PI * Math.min(cutoff, 18_000)) / SOUND_SAMPLE_RATE);
    const k = 1 / q;
    const a1 = 1 / (1 + g * (g + k));
    const v3 = input - low;
    const v1 = a1 * band + g * a1 * v3;
    const v2 = low + g * v1;
    band = 2 * v1 - band;
    low = 2 * v2 - low;
    return { low: v2, band: v1 * k };
  };
}

const bump = (x: number, center: number, width: number) =>
  Math.exp(-(((x - center) / width) ** 2));

/** Speed of a cubic-bezier ease, scaled to peak at 1, so sound follows the CSS motion. */
export function easeSpeed(x1: number, y1: number, x2: number, y2: number): (x: number) => number {
  const steps = 240;
  const at = (t: number, a: number, b: number) =>
    3 * (1 - t) ** 2 * t * a + 3 * (1 - t) * t * t * b + t ** 3;
  const progress: number[] = [];
  let t = 0;
  for (let step = 0; step <= steps; step += 1) {
    while (t < 1 && at(t, x1, x2) < step / steps) t += 0.0005;
    progress.push(at(Math.min(1, t), y1, y2));
  }
  const speed = progress.slice(1).map((value, index) => Math.max(0, value - progress[index]));
  const smooth = speed.map((_, index) => {
    const near = speed.slice(Math.max(0, index - 4), index + 5);
    return near.reduce((sum, value) => sum + value, 0) / near.length;
  });
  const max = Math.max(...smooth);
  return (x) => (x < 0 || x >= 1 ? 0 : smooth[Math.floor(x * steps)] / max);
}

const rotateSpeed = easeSpeed(0.2, 0.7, 0.2, 1);
const slideSpeed = easeSpeed(0.22, 0.61, 0.36, 1);

function addThud(
  out: Float32Array,
  random: Random,
  startSeconds: number,
  gain: number,
  modes: ReadonlyArray<readonly [frequency: number, gain: number, decaySeconds: number]>,
  slap: { cutoff: number; gain: number; decaySeconds: number },
) {
  const start = Math.max(0, Math.round(startSeconds * SOUND_SAMPLE_RATE));
  const filter = createFilter();
  const detune = 0.97 + random() * 0.06;
  for (let index = start; index < out.length; index += 1) {
    const time = (index - start) / SOUND_SAMPLE_RATE;
    const attack = Math.min(1, time / 0.0015);
    let value = filter(random() * 2 - 1, slap.cutoff, 0.7).low *
      slap.gain * Math.exp(-time / slap.decaySeconds);
    for (const [frequency, modeGain, decay] of modes) {
      value += Math.sin(2 * Math.PI * frequency * detune * time) * modeGain * Math.exp(-time / decay);
    }
    out[index] += value * attack * gain;
  }
}

/** Two cascaded low-passes: takes the hiss off noise without a ringing edge. */
function createSoftener(cutoff: number) {
  const first = createFilter();
  const second = createFilter();
  return (value: number) => second(first(value, cutoff, 0.6).low, cutoff, 0.6).low;
}

/** Slow uneven drift around 1, so moving air never sounds like a steady machine. */
function createDrift(random: Random, rate: number, depth: number) {
  const filter = createFilter();
  const scale = depth * 34 * Math.sqrt(20 / rate);
  return () => Math.min(1.6, Math.max(0.4, 1 + filter(random() * 2 - 1, rate, 0.7).low * scale));
}

/** Paper: a soft breath as the sheet travels, a dull rustle as it bends, a light landing. */
function renderPaper(out: Float32Array, seconds: number, random: Random, landing: boolean) {
  const breath = createFilter();
  const body = createFilter();
  const rustle = createFilter();
  const soften = createSoftener(3_100);
  const drift = createDrift(random, 11, 0.4);
  const phase = random() * 0.08;
  for (let index = 0; index < out.length; index += 1) {
    const x = index / SOUND_SAMPLE_RATE / seconds;
    const noise = random() * 2 - 1;
    const sweep = bump(x, 0.5 + phase, 0.22);
    const swell = (0.3 * bump(x, 0.13, 0.09) + sweep + 0.28 * bump(x, 0.88, 0.08)) * drift();
    const bending = bump(x, 0.13, 0.08) + 0.4 * bump(x, 0.55, 0.18) + 0.5 * bump(x, 0.86, 0.07);
    const fold = random() < (bending * 240) / SOUND_SAMPLE_RATE
      ? (random() * 2 - 1) * (0.5 + random())
      : 0;
    const value = breath(noise, 760 + 1_050 * sweep, 0.6).band * swell * 0.5 +
      body(noise, 330, 0.6).band * swell * 0.35 +
      rustle(fold, 1_600, 0.7).band * 0.8;
    out[index] = soften(value) * (x > 1 ? Math.exp((-(x - 1) * seconds) / 0.03) : 1);
  }
  if (landing) {
    addThud(out, random, seconds * 0.9, 0.09, [[210, 0.5, 0.03], [340, 0.3, 0.02]], {
      cutoff: 700,
      gain: 1.4,
      decaySeconds: 0.03,
    });
  }
}

/** Light board: a little air, then a small dry tap as it comes to rest. */
function renderCover(out: Float32Array, seconds: number, random: Random) {
  const air = createFilter();
  const soften = createSoftener(1_500);
  const drift = createDrift(random, 9, 0.3);
  for (let index = 0; index < out.length; index += 1) {
    const x = index / SOUND_SAMPLE_RATE / seconds;
    const sweep = bump(x, 0.52, 0.25);
    out[index] = soften(air(random() * 2 - 1, 340 + 420 * sweep, 0.6).band * sweep * drift() * 0.3);
  }
  addThud(
    out, random, seconds * 0.97, 0.17,
    [[205, 0.5, 0.034], [318, 0.42, 0.027], [470, 0.22, 0.018]],
    { cutoff: 950, gain: 1.2, decaySeconds: 0.018 },
  );
}

/** The whole book swinging over: one round, low rush of air. */
function renderRotate(out: Float32Array, seconds: number, random: Random) {
  const air = createFilter();
  const soften = createSoftener(1_400);
  const drift = createDrift(random, 7, 0.25);
  let level = 0;
  for (let index = 0; index < out.length; index += 1) {
    const x = index / SOUND_SAMPLE_RATE / seconds;
    const target = rotateSpeed(x) ** 0.8;
    level += (target - level) * (target > level ? 0.00035 : 0.0003);
    out[index] = soften(air(random() * 2 - 1, 240 + 480 * level, 0.6).band) * level * drift();
  }
}

/** The closed book gliding sideways: felt on wood, no grain. */
function renderSlide(out: Float32Array, seconds: number, random: Random) {
  const glide = createFilter();
  const soften = createSoftener(1_200);
  const drift = createDrift(random, 9, 0.25);
  let level = 0;
  for (let index = 0; index < out.length; index += 1) {
    const x = index / SOUND_SAMPLE_RATE / seconds;
    level += (slideSpeed(x) - level) * 0.0005;
    out[index] = soften(glide(random() * 2 - 1, 320 + 300 * level, 0.6).band) * level * drift();
  }
}

/** The closed book set down flat: air pushed out, one weighty knock, one tiny settle. */
function renderPlace(out: Float32Array, random: Random) {
  const contact = 0.035;
  const puff = createFilter();
  for (let index = 0; index < out.length; index += 1) {
    const time = index / SOUND_SAMPLE_RATE - contact;
    const level = time < 0 ? Math.exp(time / 0.014) : Math.exp(-time / 0.075);
    out[index] = puff(random() * 2 - 1, 640, 0.6).band * level * 0.34;
  }
  const modes = [
    [74, 0.8, 0.1], [121, 0.9, 0.085], [183, 0.6, 0.065],
    [287, 0.5, 0.045], [436, 0.34, 0.032], [690, 0.18, 0.02],
  ] as const;
  addThud(out, random, contact, 1, modes, { cutoff: 1_500, gain: 1.7, decaySeconds: 0.016 });
  addThud(out, random, contact + 0.062 + random() * 0.012, 0.2, modes.slice(1), {
    cutoff: 1_300, gain: 1.3, decaySeconds: 0.012,
  });
}

export function renderBookSound(kind: BookSoundKind, durationMs: number, seed: number): Float32Array {
  const seconds = Math.max(0.08, durationMs / 1_000);
  const out = new Float32Array(Math.round((seconds + TAIL_MS[kind] / 1_000) * SOUND_SAMPLE_RATE));
  const random = createRandom(seed);
  if (kind === "page") renderPaper(out, seconds, random, true);
  else if (kind === "lift") renderPaper(out, seconds, random, false);
  else if (kind === "cover") renderCover(out, seconds, random);
  else if (kind === "rotate") renderRotate(out, seconds, random);
  else if (kind === "slide") renderSlide(out, seconds, random);
  else renderPlace(out, random);

  const window = Math.round(0.03 * SOUND_SAMPLE_RATE);
  let loudest = 0;
  for (let start = 0; start < out.length; start += window) {
    let energy = 0;
    for (const value of out.subarray(start, start + window)) energy += value * value;
    loudest = Math.max(loudest, Math.sqrt(energy / window));
  }
  const gain = loudest > 0 ? LEVEL[kind] / loudest : 0;
  const ceiling = Math.min(0.9, LEVEL[kind] * 4.5);
  const fade = Math.round(0.006 * SOUND_SAMPLE_RATE);
  for (let index = 0; index < out.length; index += 1) {
    const edge = Math.min(1, index / 60, (out.length - 1 - index) / fade);
    // Soft ceiling: a stray crackle rounds off instead of spiking out.
    out[index] = Math.tanh((out[index] * gain) / ceiling) * ceiling * edge;
  }
  return out;
}
