// src/lib/exportCsv.ts
import type { BeatRow } from '../types'

function keyFromDiff(diff: [boolean, boolean, boolean]): number {
  const idx = diff.findIndex(Boolean) // 0=left, 1=up, 2=right
  return idx === -1 ? -1 : idx        // -1 = no key assigned
}

export function exportBeatsCsv(beats: BeatRow[]) {
  const header = ['index', 'timestamp_sec', 'peak_amplitude', 'key']
  const rows = beats.map(b => [
    b.idx,
    b.t.toFixed(6),
    b.amp.toFixed(6),
    keyFromDiff(b.diff) // 0,1,2 or -1
  ])

  const csv = [header.join(','), ...rows.map(r => r.join(','))].join('\n')
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = 'beats.csv'
  a.click()
  URL.revokeObjectURL(url)
}