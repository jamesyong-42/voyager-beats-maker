type Props = {
  label: string
  fileAccept?: string
  onFile?: (file: File) => void
  enabled: boolean
  onEnabled: (v: boolean) => void
  color: string
  onColor: (v: string) => void
  volume: number
  onVolume: (v: number) => void
}

export default function TrackControl({
                                       label, fileAccept = '.wav,audio/wav', onFile,
                                       enabled, onEnabled, color, onColor, volume, onVolume
                                     }: Props) {
  return (
    <div className="trackRow">
      <label className="title">{label}</label>

      <input
        type="file"
        accept={fileAccept}
        onChange={e => {
          const f = e.target.files?.[0]
          if (f && onFile) onFile(f)
        }}
      />

      <label className="small mono" style={{whiteSpace:'nowrap'}}>
        <input type="checkbox" checked={enabled} onChange={e => onEnabled(e.target.checked)} /> Enable
      </label>

      <input type="color" value={color} onChange={e => onColor(e.target.value)} />

      <div className="vol small mono" style={{whiteSpace:'nowrap'}}>Vol</div>
      <input
        type="range" min={0} max={1} step={0.01}
        value={volume} onChange={e => onVolume(parseFloat(e.target.value))}
      />
    </div>
  )
}