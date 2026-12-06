// The voice sheet's waveform: bar heights from the microphone level (Web
// Audio AnalyserNode frequency data, 0-255 per bin). Pure, so it is tested.

export const BAR_COUNT = 13;
/** The height of a bar with no sound, as a fraction of full height. */
export const QUIET = 0.12;

/** Bar heights (QUIET to 1), skipping the lowest bin (hum) and the top of the spectrum. */
export function levelsFrom(data: ArrayLike<number>, bars = BAR_COUNT): number[] {
  const usable = Math.max(bars, Math.floor(data.length * 0.4));
  const per = Math.max(1, Math.floor(usable / bars));
  const out: number[] = [];
  for (let i = 0; i < bars; i++) {
    let sum = 0;
    for (let j = 0; j < per; j++) sum += data[1 + i * per + j] ?? 0;
    out.push(Math.max(QUIET, Math.min(1, sum / per / 200)));
  }
  return out;
}
