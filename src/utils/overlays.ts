import type { BeatRow, TrackSettings } from '../types'
import type { Peaks } from './waveform'

export function buildDiffOverlays(
  beats: BeatRow[],
  diffs: TrackSettings[],
  diffPeaks: Array<Peaks | undefined>
) {
  const arr: { peaks: Peaks; timestamps: number[]; color: string }[] = []
  for (let i = 0; i < 3; i++) {
    if (!diffs[i]?.enabled || !diffs[i]?.buffer || !diffPeaks[i]) continue
    const timestamps = beats.filter(b => b.diff[i]).map(b => b.t)
    if (timestamps.length) {
      arr.push({ peaks: diffPeaks[i]!, timestamps, color: diffs[i].color })
    }
  }
  return arr
}