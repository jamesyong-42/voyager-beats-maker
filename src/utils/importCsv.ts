// src/lib/importCsv.ts
import type { BeatRow } from '../types'

function keyToDiff(key: number): [boolean, boolean, boolean] {
  return key === 0 ? [true, false, false]
    : key === 1 ? [false, true, false]
      : key === 2 ? [false, false, true]
        : [false, false, false] // -1 or unknown
}

export function parseBeatsCsv(text: string): BeatRow[] {
  const lines = text.replace(/\r/g, '').trim().split('\n').filter(l => l.trim().length)
  if (!lines.length) return []

  const header = lines[0].split(',').map(s => s.trim().toLowerCase())
  const idxIndex = header.indexOf('index')            // optional
  const tIndex   = header.indexOf('timestamp_sec')
  const aIndex   = header.indexOf('peak_amplitude')
  const kIndex   = header.indexOf('key')

  if (tIndex === -1 || kIndex === -1) {
    throw new Error('CSV must include "timestamp_sec" and "key" columns')
  }

  const rows: { t: number; amp: number; key: number }[] = []
  for (let i = 1; i < lines.length; i++) {
    const parts = lines[i].split(',').map(s => s.trim())
    if (!parts.length) continue
    const t = parseFloat(parts[tIndex])
    if (!isFinite(t)) continue
    const amp = aIndex !== -1 ? parseFloat(parts[aIndex]) : 0
    const key = parseInt(parts[kIndex], 10)
    rows.push({ t, amp: isFinite(amp) ? amp : 0, key: isFinite(key) ? key : -1 })
  }

  // sort by time and reindex to keep internal invariants
  rows.sort((a, b) => a.t - b.t)

  const beats: BeatRow[] = rows.map((r, i) => ({
    idx: i,
    t: r.t,
    amp: Math.max(0, Math.min(1, r.amp)),
    diff: keyToDiff(r.key),
  }))

  return beats
}

export async function importBeatsCsvFromFile(file: File): Promise<BeatRow[]> {
  const text = await file.text()
  return parseBeatsCsv(text)
}