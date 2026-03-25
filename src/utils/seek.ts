import type { BeatRow } from '../types'

export function timeToBeatIndex(beats: BeatRow[], t: number) {
  if (!beats.length) return -1
  let lo = 0, hi = beats.length - 1, ans = -1
  while (lo <= hi) {
    const mid = (lo + hi) >> 1
    if (beats[mid].t <= t) { ans = mid; lo = mid + 1 } else hi = mid - 1
  }
  return ans
}

/** If near a beat (<= thresh), return that, else return next index */
export function indexFromTime(beats: BeatRow[], t: number, thresh = 0.04) {
  if (!beats.length) return -1
  const idx = timeToBeatIndex(beats, t)
  if (idx >= 0 && Math.abs(beats[idx].t - t) <= thresh) return idx
  return Math.min(idx + 1, beats.length - 1)
}