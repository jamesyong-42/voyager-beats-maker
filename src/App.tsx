import { useEffect, useMemo, useRef, useState } from 'react'
import type { BeatRow, TrackSettings } from './types'
import { detectOnsets } from './utils/detectOnsets'
import Waveform from './components/Waveform'
import { buildPeaks, type Peaks } from './utils/waveform'
import { buildDiffOverlays } from './utils/overlays'
import { decodeFile } from './utils/audio'
import { timeToBeatIndex } from './utils/seek'
import TracksPanel from './components/TracksPanel'
import ControlsBar from './components/ControlsBar'
import BeatGrid from './components/BeatGrid'
import { useTransport } from './hooks/useTransport'
import { useKeyboardStamping } from './hooks/useKeyboardStamping'
import { exportBeatsCsv } from './utils/exportCsv'
import KeyTimingCue, { type KeyTimingCueRef } from './components/KeyTimingCue'
import './App.css'
import {importBeatsCsvFromFile} from "./utils/importCsv.ts";

// Timing windows (seconds). Tweak as you like or make them user-configurable.
const T1_LEADIN = 0.900  // show cue this far in advance (t - t1 .. t + t1)
const T2_GOOD   = 0.150  // ±good
const T3_PERF   = 0.075  // ±perfect
const VISUAL_NUDGE_SEC = 0.0; // try -0.015 to advance visuals by ~15ms if visuals feel late


export default function App() {
  // Track state
  const [drum, setDrum] = useState<TrackSettings>({ enabled: true,  color: '#66d6ff', volume: 1.0, buffer: null })
  const [melody, setMelody] = useState<TrackSettings>({ enabled: true,  color: '#a38bff', volume: 0.9, buffer: null })
  const [diffs, setDiffs] = useState<TrackSettings[]>([
    { enabled: false, color: '#ff6b6b', volume: 1.0, buffer: null },
    { enabled: false, color: '#51cf66', volume: 1.0, buffer: null },
    { enabled: false, color: '#ffd43b', volume: 1.0, buffer: null },
  ])

  // Analysis (from DRUM track)
  const [beats, setBeats] = useState<BeatRow[]>([])

  // Peaks for diff buffers (drawing overlays)
  const [diffPeaks, setDiffPeaks] = useState<Array<Peaks | undefined>>([undefined, undefined, undefined])
  useEffect(() => {
    setDiffPeaks(diffs.map(d => d.buffer ? buildPeaks(d.buffer, 512) : undefined))
  }, [diffs])

  // Grid scroll helpers
  const gridRef = useRef<HTMLDivElement | null>(null)
  const rowRefs = useRef<Map<number, HTMLTableRowElement>>(new Map())
  const scrollBeatIntoViewByIndex = (idx: number) => {
    const container = gridRef.current
    const row = rowRefs.current.get(idx)
    if (!container || !row) return
    const rowTop = row.offsetTop
    const target = rowTop - (container.getBoundingClientRect().height/2 - row.getBoundingClientRect().height)
    container.scrollTo({ top: Math.max(0, target), behavior: 'smooth' })
  }
  const registerRow = (idx: number, el: HTMLTableRowElement | null) => {
    if (el) rowRefs.current.set(idx, el)
    else rowRefs.current.delete(idx)
  }

  // Transport (audio + seek)
  const { isPlaying, now, cursor, duration, play, pause, stop, seekTo, setCursor } =
    useTransport(drum, melody, diffs, beats, (idx) => scrollBeatIntoViewByIndex(idx))

  // Keyboard stamping (1/2/3)
  useKeyboardStamping(
    beats,
    setBeats,
    isPlaying,
    now,
    cursor,
    seekTo,
    () => {
      // reschedule one-shots while playing after we stamp
      if (isPlaying) {
        const pos = now
        seekTo(pos, 'keys') // this rebuilds transport at same position
      }
    }
  )

  // Analyze
  function analyze() {
    if (!drum.buffer) return
    const out = detectOnsets(drum.buffer, {
      frameSize: 1024,
      hopSize: 256,
      minSeparationSec: 0.05,
      delta: 0.07,
      ampWindowSec: 0.05,
    })
    setBeats(out)
  }

  function selectBeatKey(idx: number, col: 0 | 1 | 2) {
    setBeats(prev =>
      prev.map(b =>
        b.idx === idx
          ? { ...b, diff: [col === 0, col === 1, col === 2] as [boolean,boolean,boolean] }
          : b
      )
    )
    if (isPlaying) {
      const pos = now
      seekTo(pos, 'code') // rebuild transport without scrolling
    }
  }

  // Overlays for canvas (diff sample waves at toggled beats)
  const overlays = useMemo(() => buildDiffOverlays(beats, diffs, diffPeaks), [beats, diffs, diffPeaks])

  // Active highlight row
  const activeIndex = useMemo(() => timeToBeatIndex(beats, isPlaying ? now : cursor), [beats, now, cursor, isPlaying])

  // Loaders
  async function onLoadDrum(f: File) {
    const buf = await decodeFile(f)
    setDrum(prev => ({ ...prev, buffer: buf }))
    setBeats([])
    setCursor(0)
  }
  async function onLoadMelody(f: File) {
    const buf = await decodeFile(f)
    setMelody(prev => ({ ...prev, buffer: buf }))
  }
  async function onLoadDiff(i: number, f: File) {
    const buf = await decodeFile(f)
    setDiffs(prev => { const c = prev.slice(); c[i] = { ...c[i], buffer: buf }; return c })
  }

  const canPlay = useMemo(() => [drum, melody, ...diffs].some(t => t.buffer), [drum, melody, diffs])
  const displayTime = isPlaying ? now : cursor

  // Extract beat times for each key (left/up/right)
  const leftTimes  = useMemo(() => beats.filter(b => b.diff[0]).map(b => b.t), [beats])
  const upTimes    = useMemo(() => beats.filter(b => b.diff[1]).map(b => b.t), [beats])
  const rightTimes = useMemo(() => beats.filter(b => b.diff[2]).map(b => b.t), [beats])

  const leftCueRef  = useRef<KeyTimingCueRef>(null)
  const upCueRef    = useRef<KeyTimingCueRef>(null)
  const rightCueRef = useRef<KeyTimingCueRef>(null)

  const nextIdxLeftRef  = useRef(0)
  const nextIdxUpRef    = useRef(0)
  const nextIdxRightRef = useRef(0)

  function resetNextIndices(atTime: number) {
    // Set pointer to first beat whose (t - t1) is >= (atTime - small), but also
    // ensure we immediately spawn if we’re already *inside* any window.
    function findStart(times: number[]) {
      // If we are inside a window, we want that beat index, else the next one.
      let i = 0
      while (i < times.length && atTime > times[i] + T1_LEADIN) i++
      return i
    }
    nextIdxLeftRef.current  = findStart(leftTimes)
    nextIdxUpRef.current    = findStart(upTimes)
    nextIdxRightRef.current = findStart(rightTimes)

    // If we seeked into a window, spawn that cue right away:
    function maybeSpawnWithinWindow(times: number[], ref: React.RefObject<KeyTimingCueRef>) {
      const i = Math.max(0, (function lowerBound() {
        let l = 0, r = times.length
        while (l < r) { const m = (l + r) >> 1; if (times[m] < atTime) l = m + 1; else r = m }
        return l
      })() - 1)
      const t = times[i]
      if (t !== undefined && atTime >= t - T1_LEADIN && atTime <= t + T1_LEADIN) {
        ref.current?.spawnBeat(t)
      }
    }
    maybeSpawnWithinWindow(leftTimes, leftCueRef)
    maybeSpawnWithinWindow(upTimes, upCueRef)
    maybeSpawnWithinWindow(rightTimes, rightCueRef)
  }

  // Recompute schedule pointers when beats change or we seek/play
  useEffect(() => {
    const t = isPlaying ? now : cursor
    resetNextIndices(t)
  }, [beats, isPlaying]) // also runs when play toggles

  useEffect(() => {
    if (!isPlaying) return
    const t = now

    const tryKey = (times: number[], idxRef: React.MutableRefObject<number>, cue: KeyTimingCueRef | null) => {
      while (idxRef.current < times.length) {
        const ti = times[idxRef.current]
        if (t >= ti - T1_LEADIN) {
          // If we didn’t fully miss (still within window), spawn
          if (t <= ti + T1_LEADIN) cue?.spawnBeat(ti)
          idxRef.current++
        } else {
          break
        }
      }
    }

    if (diffs[0].enabled) tryKey(leftTimes,  nextIdxLeftRef,  leftCueRef.current)
    if (diffs[1].enabled) tryKey(upTimes,    nextIdxUpRef,    upCueRef.current)
    if (diffs[2].enabled) tryKey(rightTimes, nextIdxRightRef, rightCueRef.current)
  }, [now, isPlaying, leftTimes, upTimes, rightTimes, diffs])

  async function handleImportCsv(file: File) {
    try {
      const rows = await importBeatsCsvFromFile(file)
      setBeats(rows)
      // If playing, rebuild one-shots at current position
      if (isPlaying) seekTo(now, 'code')
    } catch (err: any) {
      alert(`Failed to import CSV: ${err?.message ?? err}`)
    }
  }

  return (
    <div className="app">
      <header>
        <TracksPanel
          drum={drum} setDrum={fn => setDrum(fn as any)}
          melody={melody} setMelody={fn => setMelody(fn as any)}
          diffs={diffs} setDiffs={fn => setDiffs(fn as any)}
          onLoadDrum={onLoadDrum}
          onLoadMelody={onLoadMelody}
          onLoadDiff={onLoadDiff}
        />

        <ControlsBar
          onAnalyze={analyze}
          analyzeDisabled={!drum.buffer}
          isPlaying={isPlaying}
          canPlay={[drum, melody, ...diffs].some(t => t.enabled && t.buffer)}
          onPlay={play}
          onPause={pause}
          onStop={stop}
          time={displayTime}
          duration={duration}
          onScrub={(sec) => seekTo(sec, 'slider')}
          onExportCsv={() => exportBeatsCsv(beats)}
          exportDisabled={!beats.length}
          onImportCsv={handleImportCsv}
        />
        <div className="cuePanel">
          <KeyTimingCue
            ref={leftCueRef}
            label="←"
            color={diffs[0].color}
            timeSec={isPlaying ? now : cursor}
            leadIn={T1_LEADIN}
            good={T2_GOOD}
            perfect={T3_PERF}
            visualOffset={VISUAL_NUDGE_SEC}
          />
          <KeyTimingCue
            ref={upCueRef}
            label="↑"
            color={diffs[1].color}
            timeSec={isPlaying ? now : cursor}
            leadIn={T1_LEADIN}
            good={T2_GOOD}
            perfect={T3_PERF}
            visualOffset={VISUAL_NUDGE_SEC}
          />
          <KeyTimingCue
            ref={rightCueRef}
            label="→"
            color={diffs[2].color}
            timeSec={isPlaying ? now : cursor}
            leadIn={T1_LEADIN}
            good={T2_GOOD}
            perfect={T3_PERF}
            visualOffset={VISUAL_NUDGE_SEC}
          />
        </div>
      </header>



      <Waveform
        drumBuffer={drum.buffer}
        drumEnabled={drum.enabled}
        drumColor={drum.color}
        melodyBuffer={melody.buffer}
        melodyEnabled={melody.enabled}
        melodyColor={melody.color}
        overlays={overlays}
        timeSec={displayTime}
        duration={duration}
        onSeek={(sec) => seekTo(sec, 'canvas')}
      />

      <BeatGrid
        beats={beats}
        activeIndex={activeIndex}
        gridRef={gridRef}
        registerRow={registerRow}
        onSelectKey={selectBeatKey}
        onJumpTo={(t) => seekTo(t, 'chart')}
      />
    </div>
  )
}