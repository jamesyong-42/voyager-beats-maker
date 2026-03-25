import React from 'react'
import type { BeatRow } from '../types'

type Props = {
  beats: BeatRow[]
  activeIndex: number
  gridRef: React.RefObject<HTMLDivElement>
  registerRow: (idx: number, el: HTMLTableRowElement | null) => void
  onSelectKey: (idx: number, col: 0 | 1 | 2) => void
  onJumpTo: (t: number) => void
}

export default function BeatGrid({
                                   beats,
                                   activeIndex,
                                   gridRef,
                                   registerRow,
                                   onSelectKey,
                                   onJumpTo
                                 }: Props) {
  return (
    <div className="grid" ref={gridRef}>
      <table>
        <thead>
        <tr>
          <th>#</th>
          <th>Time (s)</th>
          <th>Amp</th>
          <th>Left</th>
          <th>Up</th>
          <th>Right</th>
          <th></th>
        </tr>
        </thead>
        <tbody>
        {beats.map((b, i) => (
          <tr
            key={b.idx}
            ref={el => registerRow(b.idx, el)}
            className={i === activeIndex ? 'active' : ''}
            onDoubleClick={() => onJumpTo(b.t)}
          >
            <td className="mono">{b.idx}</td>
            <td className="mono">{b.t.toFixed(6)}</td>
            <td className="mono">{b.amp.toFixed(3)}</td>
            <td>
              <input
                type="radio"
                name={`k_${b.idx}`}
                checked={b.diff[0]}
                onChange={() => onSelectKey(b.idx, 0)}
              />
            </td>
            <td>
              <input
                type="radio"
                name={`k_${b.idx}`}
                checked={b.diff[1]}
                onChange={() => onSelectKey(b.idx, 1)}
              />
            </td>
            <td>
              <input
                type="radio"
                name={`k_${b.idx}`}
                checked={b.diff[2]}
                onChange={() => onSelectKey(b.idx, 2)}
              />
            </td>
            <td className="mono small">dbl-click row to jump</td>
          </tr>
        ))}
        </tbody>
      </table>
    </div>
  )
}