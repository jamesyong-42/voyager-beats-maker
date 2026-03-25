import type { BeatRow, DetectParams } from '../types'

function toMono(buffer: AudioBuffer): Float32Array {
  const { numberOfChannels, length } = buffer
  if (numberOfChannels === 1) return buffer.getChannelData(0).slice()
  const L = buffer.getChannelData(0)
  const R = buffer.getChannelData(1)
  const out = new Float32Array(length)
  for (let i = 0; i < length; i++) out[i] = 0.5 * (L[i] + R[i])
  return out
}

function movingAvg(arr: Float32Array, win: number): Float32Array {
  const out = new Float32Array(arr.length)
  let sum = 0
  for (let i = 0; i < arr.length; i++) {
    sum += arr[i]
    if (i >= win) sum -= arr[i - win]
    out[i] = sum / Math.min(i + 1, win)
  }
  return out
}

function peakPick(
  odf: Float32Array,
  sr: number,
  hop: number,
  delta: number,
  minSepSec: number
): number[] {
  const thr = movingAvg(odf, 16) // simple adaptive threshold
  const minSepFrames = Math.max(1, Math.round((minSepSec * sr) / hop))
  const peaks: number[] = []
  let last = -Infinity

  for (let i = 1; i < odf.length - 1; i++) {
    const isPeak = odf[i] > odf[i - 1] && odf[i] >= odf[i + 1]
    const above = odf[i] > thr[i] + delta
    if (isPeak && above && i - last >= minSepFrames) {
      peaks.push(i)
      last = i
    }
  }
  return peaks
}

/**
 * Lightweight onset detection:
 * - Short-time energy envelope
 * - Half-wave rectified first-difference (energy flux)
 * - Adaptive threshold + peak picking
 * - Optional min separation (avoid double triggers)
 */
export function detectOnsets(
  buffer: AudioBuffer,
  params: DetectParams = {}
): BeatRow[] {
  const sr = buffer.sampleRate
  const x = toMono(buffer)
  const N = params.frameSize ?? 1024
  const H = params.hopSize ?? 256
  const delta = params.delta ?? 0.07         // threshold offset
  const minSep = params.minSeparationSec ?? 0.05
  const ampWin = Math.max(1, Math.round((params.ampWindowSec ?? 0.05) * sr))

  // Short-time energy envelope
  const frames = 1 + Math.floor((x.length - N) / H)
  const energy = new Float32Array(frames)
  for (let f = 0; f < frames; f++) {
    let sum = 0
    const i0 = f * H
    for (let i = 0; i < N; i++) {
      const s = x[i0 + i] || 0
      sum += s * s
    }
    energy[f] = sum
  }

  // Smooth
  const E = movingAvg(energy, 4)

  // Energy flux (half-wave rectified diff)
  const flux = new Float32Array(E.length)
  for (let i = 1; i < E.length; i++) {
    const d = E[i] - E[i - 1]
    flux[i] = d > 0 ? d : 0
  }

  // Normalize flux to 0..1 (robust-ish)
  const maxFlux = Math.max(1e-9, ...flux)
  for (let i = 0; i < flux.length; i++) flux[i] /= maxFlux

  // Peaks in ODF
  const onsetFrames = peakPick(flux, sr, H, delta, minSep)

  // Convert to times + amplitude in small post-onset window
  const beats: BeatRow[] = []
  for (let k = 0; k < onsetFrames.length; k++) {
    const frame = onsetFrames[k]
    const t = (frame * H) / sr
    const i0 = Math.min(x.length - 1, Math.max(0, Math.floor(t * sr)))
    const i1 = Math.min(x.length, i0 + ampWin)
    let peak = 0
    for (let i = i0; i < i1; i++) {
      const a = Math.abs(x[i])
      if (a > peak) peak = a
    }
    beats.push({ idx: k, t, amp: Math.min(1, peak), diff: [false, false, false] })
  }
  return beats
}