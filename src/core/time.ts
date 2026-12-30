/** Convert a count duration and tempo into seconds. */
export function countsToSeconds(counts: number, bpm: number): number {
  if (!Number.isFinite(counts) || counts < 0) {
    throw new RangeError('Counts must be a finite, non-negative number.')
  }
  if (!Number.isFinite(bpm) || bpm <= 0) {
    throw new RangeError('BPM must be a finite, positive number.')
  }

  return (counts * 60) / bpm // one beat (count) takes 60 / bpm seconds
}
