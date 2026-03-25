import TrackControl from './TrackControl'
import type { TrackSettings } from '../types'

type Props = {
  drum: TrackSettings
  setDrum: (updater: (prev: TrackSettings) => TrackSettings) => void
  melody: TrackSettings
  setMelody: (updater: (prev: TrackSettings) => TrackSettings) => void
  diffs: TrackSettings[] // keep name for compatibility
  setDiffs: (updater: (prev: TrackSettings[]) => TrackSettings[]) => void
  onLoadDrum: (f: File) => void
  onLoadMelody: (f: File) => void
  onLoadDiff: (i: number, f: File) => void
}

export default function TracksPanel({
                                      drum, setDrum,
                                      melody, setMelody,
                                      diffs, setDiffs,
                                      onLoadDrum, onLoadMelody, onLoadDiff
                                    }: Props) {
  return (
    <div className="inputsCol">
      <TrackControl
        label="Drum Track"
        onFile={onLoadDrum}
        enabled={drum.enabled}
        onEnabled={v => setDrum(prev => ({ ...prev, enabled: v }))}
        color={drum.color}
        onColor={v => setDrum(prev => ({ ...prev, color: v }))}
        volume={drum.volume}
        onVolume={v => setDrum(prev => ({ ...prev, volume: v }))}
      />
      <TrackControl
        label="Melody Track"
        onFile={onLoadMelody}
        enabled={melody.enabled}
        onEnabled={v => setMelody(prev => ({ ...prev, enabled: v }))}
        color={melody.color}
        onColor={v => setMelody(prev => ({ ...prev, color: v }))}
        volume={melody.volume}
        onVolume={v => setMelody(prev => ({ ...prev, volume: v }))}
      />

      {['Left Key Sound', 'Up Key Sound', 'Right Key Sound'].map((name, i) => (
        <TrackControl
          key={i}
          label={name}
          onFile={(f) => onLoadDiff(i, f)}
          enabled={diffs[i].enabled}
          onEnabled={v => setDiffs(prev => { const c = prev.slice(); c[i] = { ...c[i], enabled: v }; return c })}
          color={diffs[i].color}
          onColor={v => setDiffs(prev => { const c = prev.slice(); c[i] = { ...c[i], color: v }; return c })}
          volume={diffs[i].volume}
          onVolume={v => setDiffs(prev => { const c = prev.slice(); c[i] = { ...c[i], volume: v }; return c })}
        />
      ))}
    </div>
  )
}