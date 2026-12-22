// Whisper reads about 28 seconds in one piece. A longer recording is divided at pauses.
export const WHOLE_SECONDS = 28;

/** Text for the recording pill: a countdown to the first division, then the total time. */
export function recordingClock(seconds, wholeSeconds) {
  if (!Number.isFinite(seconds) || seconds < 0 || !(wholeSeconds > 0)) return null;
  const left = Math.ceil(wholeSeconds - seconds);
  if (left > 0) return { text: `${left}s`, soon: left <= 5, divided: false };
  const total = Math.floor(seconds);
  return { text: `${Math.floor(total / 60)}:${String(total % 60).padStart(2, "0")}`, soon: false, divided: true };
}
