// Efficient min/max peak building for drawing waveforms
export type Peaks = { mins: Float32Array; maxs: Float32Array; binSize: number; length: number; duration: number }

function toMono(buf: AudioBuffer): Float32Array {
  const { numberOfChannels, length } = buf
  if (numberOfChannels === 1) return buf.getChannelData(0).slice()
  const L = buf.getChannelData(0), R = buf.getChannelData(1)
  const out = new Float32Array(length)
  for (let i = 0; i < length; i++) out[i] = 0.5 * (L[i] + R[i])
  return out
}

/**
 * Build min/max peaks over fixed-size bins (samplesPerBin).
 * Keep this once; render is O(visiblePixels).
 */
export function buildPeaks(buffer: AudioBuffer, samplesPerBin = 1024): Peaks {
  const sr = buffer.sampleRate
  const x = toMono(buffer)
  const bins = Math.ceil(x.length / samplesPerBin)
  const mins = new Float32Array(bins)
  const maxs = new Float32Array(bins)

  for (let b = 0; b < bins; b++) {
    const i0 = b * samplesPerBin
    const i1 = Math.min(x.length, i0 + samplesPerBin)
    let min = 1, max = -1
    for (let i = i0; i < i1; i++) {
      const v = x[i]
      if (v < min) min = v
      if (v > max) max = v
    }
    mins[b] = (i1 > i0) ? min : 0
    maxs[b] = (i1 > i0) ? max : 0
  }
  return { mins, maxs, binSize: samplesPerBin, length: bins, duration: x.length / sr }
}