import {useRef} from "react";

type Props = {
  onAnalyze: () => void
  analyzeDisabled: boolean
  isPlaying: boolean
  canPlay: boolean
  onPlay: () => void
  onPause: () => void
  onStop: () => void
  time: number
  duration: number
  onScrub: (sec: number) => void
  onExportCsv: () => void
  exportDisabled: boolean
  onImportCsv: (file: File) => void
}

export default function ControlsBar({
                                      onAnalyze, analyzeDisabled,
                                      isPlaying, canPlay, onPlay, onPause, onStop,
                                      time, duration, onScrub,
                                      onExportCsv, exportDisabled,onImportCsv
                                    }: Props) {
  const fileRef = useRef<HTMLInputElement>(null)
  return (
    <div className="controlsBar">
      <button onClick={onAnalyze} disabled={analyzeDisabled}>Analyze (Drum)</button>

      <button onClick={onPlay} disabled={!canPlay || isPlaying}>Play</button>
      <button onClick={onPause} disabled={!isPlaying}>Pause</button>
      <button onClick={onStop} disabled={!canPlay}>Stop</button>

      <span className="small mono" style={{ marginLeft: 8 }}>Scrub</span>
      <input
        ref={fileRef}
        type="file"
        accept=".csv,text/csv"
        style={{ display: 'none' }}
        onChange={e => {
          const f = e.currentTarget.files?.[0]
          if (f) onImportCsv(f)
          e.currentTarget.value = '' // reset for same-file re-imports
        }}
      />
      <span className="small mono">
        {time.toFixed(3)} / {duration.toFixed(3)}s
      </span>

      <button onClick={() => fileRef.current?.click()}>
        Import CSV
      </button>
      <button onClick={onExportCsv} disabled={exportDisabled}>Export CSV</button>
    </div>
  )
}