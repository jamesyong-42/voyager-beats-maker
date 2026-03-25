import { useEffect, useMemo, useRef, useState } from 'react'
import type { BeatRow, SeekSource, TrackSettings } from '../types'
import { timeToBeatIndex } from '../utils/seek'

type TransportAPI = {
  isPlaying: boolean
  now: number
  cursor: number
  duration: number
  play: () => void
  pause: () => void
  stop: () => void
  seekTo: (sec: number, source?: SeekSource) => void
  setCursor: (sec: number) => void
}

export function useTransport(
  drum: TrackSettings,
  melody: TrackSettings,
  diffs: TrackSettings[],
  beats: BeatRow[],
  onScrollToBeat?: (idx: number) => void
): TransportAPI {
  const [isPlaying, setIsPlaying] = useState(false)
  const [now, setNow] = useState(0)
  const [cursor, setCursor] = useState(0)

  const audioCtxRef = useRef<AudioContext | null>(null)
  const drumSrcRef = useRef<AudioBufferSourceNode | null>(null)
  const melodySrcRef = useRef<AudioBufferSourceNode | null>(null)
  const drumGainRef = useRef<GainNode | null>(null)
  const melodyGainRef = useRef<GainNode | null>(null)
  const diffGainRefs = useRef<Array<GainNode | null>>([null, null, null])
  const diffSrcsRef = useRef<AudioBufferSourceNode[]>([])
  const baseStartTimeRef = useRef(0)

  const duration = useMemo(() => {
    const baseDur = Math.max(drum.buffer?.duration ?? 0, melody.buffer?.duration ?? 0)
    const lastToggleTime = beats.reduce((m, b) =>
      (b.diff[0] || b.diff[1] || b.diff[2]) ? Math.max(m, b.t) : m, 0)
    const maxDiffSample = Math.max(...diffs.map(d => d.buffer?.duration ?? 0), 0)
    return Math.max(baseDur, lastToggleTime + maxDiffSample)
  }, [drum.buffer, melody.buffer, beats, diffs])

  function stopAllDiffOneShots() {
    for (const s of diffSrcsRef.current) {
      try { s.stop() } catch {}
      try { s.disconnect() } catch {}
    }
    diffSrcsRef.current.length = 0
  }
  function teardownGains() {
    drumGainRef.current?.disconnect(); drumGainRef.current = null
    melodyGainRef.current?.disconnect(); melodyGainRef.current = null
    diffGainRefs.current.forEach(g => g?.disconnect()); diffGainRefs.current = [null, null, null]
  }
  function stopPlayback() {
    try { drumSrcRef.current?.stop() } catch {}
    try { melodySrcRef.current?.stop() } catch {}
    drumSrcRef.current?.disconnect(); drumSrcRef.current = null
    melodySrcRef.current?.disconnect(); melodySrcRef.current = null
    stopAllDiffOneShots()
    teardownGains()
    if (audioCtxRef.current) { audioCtxRef.current.close(); audioCtxRef.current = null }
    setIsPlaying(false)
    setNow(0)
  }

  function scheduleDiffOneShots(ctx: AudioContext, offsetSec: number) {
    stopAllDiffOneShots()
    for (let i = 0; i < 3; i++) {
      const trk = diffs[i], buf = trk?.buffer
      if (!trk?.enabled || !buf) continue

      if (!diffGainRefs.current[i]) {
        const g = ctx.createGain(); g.gain.value = trk.volume; g.connect(ctx.destination)
        diffGainRefs.current[i] = g
      } else {
        diffGainRefs.current[i]!.gain.value = trk.volume
      }

      const times = beats.filter(b => b.diff[i]).map(b => b.t)
      const sampleDur = buf.duration
      for (const te of times) {
        const whenRel = te - offsetSec
        const offset = whenRel < 0 ? -whenRel : 0
        const durRemain = sampleDur - offset
        if (durRemain <= 0) continue
        const startAt = ctx.currentTime + Math.max(0, whenRel)
        const src = ctx.createBufferSource()
        src.buffer = buf
        src.connect(diffGainRefs.current[i]!)
        src.start(startAt, offset, durRemain)
        diffSrcsRef.current.push(src)
      }
    }
  }

  function startPlayback(offsetSec: number) {
    if (![drum, melody, ...diffs].some(t => t.enabled && t.buffer)) return
    stopPlayback()
    const Ctx = (window.AudioContext || (window as any).webkitAudioContext)
    const ctx = new Ctx()
    audioCtxRef.current = ctx

    if (drum.enabled && drum.buffer) {
      const src = ctx.createBufferSource(); src.buffer = drum.buffer
      const g = ctx.createGain(); g.gain.value = drum.volume
      src.connect(g).connect(ctx.destination)
      src.start(0, Math.min(offsetSec, Math.max(0, drum.buffer.duration - 1e-3)))
      drumSrcRef.current = src; drumGainRef.current = g
    }
    if (melody.enabled && melody.buffer) {
      const src = ctx.createBufferSource(); src.buffer = melody.buffer
      const g = ctx.createGain(); g.gain.value = melody.volume
      src.connect(g).connect(ctx.destination)
      src.start(0, Math.min(offsetSec, Math.max(0, melody.buffer.duration - 1e-3)))
      melodySrcRef.current = src; melodyGainRef.current = g
    }

    scheduleDiffOneShots(ctx, offsetSec)
    baseStartTimeRef.current = ctx.currentTime - offsetSec
    setIsPlaying(true)
  }

  function play() {
    if (isPlaying) return
    const startAt = Math.min(cursor, Math.max(0, duration - 1e-3))
    startPlayback(startAt)
  }
  function pause() {
    if (!isPlaying) return
    const ctx = audioCtxRef.current
    const pos = ctx ? ctx.currentTime - baseStartTimeRef.current : cursor
    stopPlayback()
    setCursor(Math.max(0, Math.min(duration, pos)))
  }

  function seekTo(sec: number, source: SeekSource = 'code') {
    const clamped = Math.max(0, Math.min(duration, sec))
    if (isPlaying) {
      startPlayback(clamped)
    } else {
      setCursor(clamped)
      setNow(clamped)
    }
    if (source === 'canvas' || source === 'keys' || source === 'chart' || source === 'slider') {
      const idx = timeToBeatIndex(beats, clamped)
      if (idx >= 0) onScrollToBeat?.(idx)
    }
  }

  // live volume updates
  useEffect(() => { if (drumGainRef.current) drumGainRef.current.gain.value = drum.volume }, [drum.volume])
  useEffect(() => { if (melodyGainRef.current) melodyGainRef.current.gain.value = melody.volume }, [melody.volume])
  useEffect(() => { diffs.forEach((t, i) => { if (diffGainRefs.current[i]) diffGainRefs.current[i]!.gain.value = t.volume }) }, [diffs])

  // RAF time + auto-stop
  useEffect(() => {
    let raf = 0
    const tick = () => {
      const ctx = audioCtxRef.current
      if (ctx) {
        const t = ctx.currentTime - baseStartTimeRef.current
        setNow(t)
        if (t >= duration - 1e-3) { pause(); setCursor(0); return }
        raf = requestAnimationFrame(tick)
      }
    }
    if (isPlaying) raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isPlaying, duration])

  // auto-resume when re-enabling buffers during playback
  useEffect(() => {
    if (!isPlaying) return
    const ctx = audioCtxRef.current
    const pos = ctx ? ctx.currentTime - baseStartTimeRef.current : cursor
    startPlayback(pos)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    drum.enabled, melody.enabled,
    diffs[0]?.enabled, diffs[1]?.enabled, diffs[2]?.enabled,
    drum.buffer, melody.buffer,
    diffs[0]?.buffer, diffs[1]?.buffer, diffs[2]?.buffer
  ])

  return { isPlaying, now, cursor, duration, play, pause, stop: () => { stopPlayback(); setCursor(0); setNow(0) }, seekTo, setCursor }
}