import React, { useEffect, useMemo, useRef, useState } from 'react'
import { buildPeaks, type Peaks } from '../utils/waveform'

type Overlay = {
  peaks: Peaks
  timestamps: number[]
  color: string
}

type Props = {
  drumBuffer?: AudioBuffer | null
  drumEnabled: boolean
  drumColor: string

  melodyBuffer?: AudioBuffer | null
  melodyEnabled: boolean
  melodyColor: string

  overlays?: Overlay[]

  timeSec: number
  duration: number
  onSeek: (sec: number) => void
}

function chooseTickStep(pxPerSec: number, targetMajorPx = 80) {
  const candidates = [0.01,0.02,0.05, 0.1,0.2,0.5, 1,2,5,10,15,30, 60,120,300,600,1800,3600,7200]
  let major = 1
  for (const s of candidates) { if (pxPerSec * s >= targetMajorPx) { major = s; break } major = s }
  const tryMinor = (major / 5)
  const minor = (pxPerSec * tryMinor >= 18) ? tryMinor : 0
  return { major, minor }
}
function formatTimeLabel(sec: number, step: number): string {
  if (step < 1) { const d = step >= 0.5 ? 1 : step >= 0.1 ? 2 : step >= 0.05 ? 2 : 3; return sec.toFixed(d)+'s' }
  const total = Math.max(0, Math.floor(sec + 1e-6))
  const h = Math.floor(total / 3600), m = Math.floor((total % 3600) / 60), s = total % 60
  const mm = (h > 0 ? String(m).padStart(2,'0') : String(m)), ss = String(s).padStart(2,'0')
  return h > 0 ? `${h}:${mm}:${ss}` : `${mm}:${ss}`
}

export default function Waveform({
                                   drumBuffer, drumEnabled, drumColor,
                                   melodyBuffer, melodyEnabled, melodyColor,
                                   overlays = [], timeSec, duration, onSeek
                                 }: Props) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null)

  const [secsPerScreen, setSecsPerScreen] = useState<number>(()=>Math.max(5, Math.min(30, duration || 10)))
  const [viewStart, setViewStart] = useState(0)

  useEffect(()=>{ if (!duration) return
    setSecsPerScreen(prev => Math.min(Math.max(prev, 0.5), duration))
    setViewStart(prev => Math.min(Math.max(0, prev), Math.max(0, duration - secsPerScreen)))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [duration])

  useEffect(()=>{ const right = viewStart + secsPerScreen
    if (timeSec < viewStart) setViewStart(timeSec)
    else if (timeSec > right) setViewStart(Math.max(0, timeSec - secsPerScreen * 0.2))
  }, [timeSec, secsPerScreen, viewStart])

  const peaksDrum   = useMemo<Peaks | undefined>(() => (drumEnabled && drumBuffer ? buildPeaks(drumBuffer, 1024) : undefined), [drumEnabled, drumBuffer])
  const peaksMelody = useMemo<Peaks | undefined>(() => (melodyEnabled && melodyBuffer ? buildPeaks(melodyBuffer, 1024) : undefined), [melodyEnabled, melodyBuffer])

  function onWheel(e: React.WheelEvent) {
    if (!duration) return
    e.preventDefault()
    const canvas = canvasRef.current; if (!canvas) return
    const rect = canvas.getBoundingClientRect()
    const widthCss = rect.width || canvas.clientWidth
    const cursorSec = viewStart + ((e.clientX - rect.left) / widthCss) * secsPerScreen
    const zoomFactor = Math.exp(-e.deltaY * 0.0015)
    const newSps = Math.max(0.5, Math.min(duration, secsPerScreen * (1 / zoomFactor)))
    const ratio = (cursorSec - viewStart) / secsPerScreen
    const newStart = Math.max(0, Math.min(duration - newSps, cursorSec - ratio * newSps))
    setSecsPerScreen(newSps); setViewStart(newStart)
  }

  const dragRef = useRef(false)
  function pointerDown(e: React.PointerEvent){ dragRef.current = true; (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId); seekFrom(e) }
  function pointerMove(e: React.PointerEvent){ if (dragRef.current) seekFrom(e) }
  function pointerUp(e: React.PointerEvent){ dragRef.current = false; try{(e.currentTarget as HTMLElement).releasePointerCapture(e.pointerId)}catch{} }
  function seekFrom(e: React.PointerEvent){
    const canvas = canvasRef.current; if (!canvas) return
    const rect = canvas.getBoundingClientRect()
    const widthCss = rect.width || canvas.clientWidth
    const xCss = Math.max(0, Math.min(widthCss, e.clientX - rect.left))
    const sec = viewStart + (xCss / widthCss) * secsPerScreen
    onSeek(Math.max(0, Math.min(duration, sec)))
  }

  useEffect(()=> {
    const canvas = canvasRef.current; if (!canvas) return
    const dpr = window.devicePixelRatio || 1
    const widthCss = canvas.clientWidth, heightCss = 160
    const width = Math.max(1, Math.floor(widthCss * dpr)), height = Math.max(1, Math.floor(heightCss * dpr))
    if (canvas.width !== width) canvas.width = width
    if (canvas.height !== height) canvas.height = height

    const ctx = canvas.getContext('2d')!
    ctx.clearRect(0,0,width,height)

    ctx.fillStyle = '#0f1630'; ctx.fillRect(0,0,width,height)

    const pxPerSec = widthCss * dpr / secsPerScreen
    const startSec = viewStart, endSec = viewStart + secsPerScreen

    // Grid
    const { major, minor } = chooseTickStep(pxPerSec, 80)
    if (minor > 0) {
      ctx.fillStyle = '#14203f'
      for (let t = Math.floor(startSec/minor)*minor; t <= endSec; t += minor) {
        if (Math.abs((t/major) - Math.round(t/major)) < 1e-6) continue
        const x = Math.round((t - startSec) * pxPerSec); ctx.fillRect(x, 0, 1, height)
      }
    }
    ctx.fillStyle = '#1d2a4e'
    const labelPad = 4 * dpr
    ctx.font = `${12*dpr}px system-ui,sans-serif`
    ctx.fillStyle = '#8fa7d6'
    for (let t = Math.floor(startSec/major)*major; t <= endSec + 1e-9; t += major) {
      const x = Math.round((t - startSec) * pxPerSec)
      ctx.fillStyle = '#1d2a4e'; ctx.fillRect(x, 0, 1, height)
      ctx.fillStyle = '#8fa7d6'
      ctx.fillText(formatTimeLabel(Math.max(0,t), major), x + labelPad, 12*dpr + 2)
    }

    function drawPeaks(peaks: Peaks, color: string, alpha = 0.8) {
      const { mins, maxs, duration: dur } = peaks
      const bins = mins.length, binPerSec = bins / dur
      const b0 = Math.max(0, Math.floor((startSec) * binPerSec))
      const b1 = Math.min(bins, Math.ceil((endSec) * binPerSec))
      const cy = height/2
      ctx.strokeStyle = color; ctx.globalAlpha = alpha; ctx.beginPath()
      for (let b=b0; b<b1; b++){
        const t0 = b / binPerSec
        const x = Math.round((t0 - startSec) * pxPerSec)
        const y1 = cy - maxs[b]*cy, y0 = cy - mins[b]*cy
        ctx.moveTo(x, y0); ctx.lineTo(x, y1)
      }
      ctx.stroke(); ctx.globalAlpha = 1
    }

    if (peaksDrum)   drawPeaks(peaksDrum,   drumColor,   0.95)
    if (peaksMelody) drawPeaks(peaksMelody, melodyColor, 0.55)

    // Overlay one-shots
    function drawOverlaySeg(peaks: Peaks, tStart: number, color: string) {
      const { mins, maxs, duration: segDur } = peaks
      const bins = mins.length, binPerSec = bins / segDur
      const segEnd = tStart + segDur; if (segEnd < startSec || tStart > endSec) return
      const drawStart = Math.max(startSec, tStart), drawEnd = Math.min(endSec, segEnd)
      const b0 = Math.max(0, Math.floor((drawStart - tStart) * binPerSec))
      const b1 = Math.min(bins, Math.ceil((drawEnd - tStart) * binPerSec))
      if (b1 <= b0) return
      const cy = height/2
      ctx.strokeStyle = color; ctx.globalAlpha = 0.95; ctx.beginPath()
      for (let b=b0; b<b1; b++){
        const tb = tStart + (b / binPerSec)
        const x = Math.round((tb - startSec) * pxPerSec)
        const y1 = cy - maxs[b]*cy, y0 = cy - mins[b]*cy
        ctx.moveTo(x, y0); ctx.lineTo(x, y1)
      }
      ctx.stroke(); ctx.globalAlpha = 1
    }
    for (const ov of overlays) for (const t of ov.timestamps) drawOverlaySeg(ov.peaks, t, ov.color)

    const phx = Math.round((Math.max(startSec, Math.min(endSec, timeSec)) - startSec) * pxPerSec)
    ctx.fillStyle = '#ffd166'; ctx.fillRect(phx, 0, 2, height)
  }, [peaksDrum, peaksMelody, drumColor, melodyColor, overlays, timeSec, viewStart, secsPerScreen, duration])

  return (
    <div style={{ padding: '10px 16px', borderBottom: '1px solid #1e2a4a' }}>
      <div style={{ display:'flex', gap:12, alignItems:'center', marginBottom:8 }}>
        <span className="small mono">Waveform</span>
        <button onClick={() => {
          const c = Math.max(0, Math.min(duration, timeSec))
          const start = Math.max(0, Math.min(duration - secsPerScreen, c - secsPerScreen * 0.5))
          setViewStart(start)
        }}>Center on cursor</button>
        <span className="small mono">Zoom</span>
        <input type="range" min={0.5} max={Math.max(1, duration)} step={0.1}
               value={secsPerScreen} onChange={e => setSecsPerScreen(parseFloat(e.target.value))} />
        <span className="small mono" style={{marginLeft:'auto'}}>Wheel: zoom · Drag: seek</span>
      </div>
      <canvas
        ref={canvasRef}
        style={{ width: '100%', height: 160, display: 'block', cursor: 'crosshair', background:'#0b1220' }}
        onWheel={onWheel}
        onPointerDown={pointerDown}
        onPointerMove={pointerMove}
        onPointerUp={pointerUp}
        onPointerCancel={pointerUp}
        onPointerLeave={pointerUp}
      />
    </div>
  )
}