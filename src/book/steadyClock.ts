/** Slowest frame rate that still counts as normal: iPhones in Low Power Mode
    draw every 33ms. Anything longer is a stall, not motion. */
export const MAX_FRAME_STEP_MS = 40;

/** Turns frame timestamps into animation time. A stalled frame only advances by
    one normal step, so a busy phone pauses a turning page instead of skipping it. */
export function createSteadyClock(maxStepMs = MAX_FRAME_STEP_MS): (timestamp: number) => number {
  let previous: number | null = null;
  let elapsed = 0;
  return (timestamp) => {
    if (previous !== null) elapsed += Math.min(maxStepMs, Math.max(0, timestamp - previous));
    previous = timestamp;
    return elapsed;
  };
}
