import { useEffect, useRef } from 'react'
import type { BeatRow, SeekSource } from '../types'
import { indexFromTime } from '../utils/seek'

type ToggleSetFn = React.Dispatch<React.SetStateAction<BeatRow[]>>

export function useKeyboardStamping(
  beats: BeatRow[],
  setBeats: ToggleSetFn,
  isPlaying: boolean,
  now: number,
  cursor: number,
  seekTo: (sec: number, source?: SeekSource) => void,
  onReschedule?: () => void
) {
  const beatsRef = useRef(beats)
  const isPlayingRef = useRef(isPlaying)
  const nowRef = useRef(now)
  const cursorRef = useRef(cursor)

  useEffect(() => { beatsRef.current = beats }, [beats])
  useEffect(() => { isPlayingRef.current = isPlaying }, [isPlaying])
  useEffect(() => { nowRef.current = now }, [now])
  useEffect(() => { cursorRef.current = cursor }, [cursor])

  const heldKeysRef = useRef<Set<string>>(new Set())
  const timersRef = useRef<Record<string, { t?: number; i?: number }>>({})

  function isEditableTarget(el: EventTarget | null) {
    if (!(el instanceof Element)) return false
    const tag = el.tagName.toLowerCase()
    return (el as HTMLElement).isContentEditable || tag === 'input' || tag === 'textarea' || tag === 'select'
  }
  function keyToCol(key: string): 0 | 1 | 2 | null {
    if (key === 'ArrowLeft') return 0
    if (key === 'ArrowUp') return 1
    if (key === 'ArrowRight') return 2
    return null
  }

  // One-hot set at index: [left, up, right]
  function setOneHot(index: number, col: 0 | 1 | 2) {
    const b = beatsRef.current[index]
    if (!b) return
    setBeats(prev => prev.map(row =>
      row.idx === b.idx
        ? { ...row, diff: [col === 0, col === 1, col === 2] as [boolean,boolean,boolean] }
        : row
    ))
    onReschedule?.()
  }

  function advanceAndStamp(col: 0 | 1 | 2) {
    const arr = beatsRef.current
    if (!arr.length) return false
    const t = isPlayingRef.current ? nowRef.current : cursorRef.current
    const idx = indexFromTime(arr, t)
    if (idx < 0) return false
    const nextIdx = Math.min(idx + 1, arr.length - 1)
    if (nextIdx === idx) return false
    const nextT = arr[nextIdx].t
    seekTo(nextT, 'keys')
    setOneHot(nextIdx, col)
    return true
  }

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (isEditableTarget(e.target)) return
      const col = keyToCol(e.key)
      if (col == null) return
      e.preventDefault()

      if (heldKeysRef.current.has(e.key)) return
      heldKeysRef.current.add(e.key)

      const arr = beatsRef.current
      if (!arr.length) return

      const t = isPlayingRef.current ? nowRef.current : cursorRef.current
      const idx = indexFromTime(arr, t)
      if (idx < 0) return

      // If current already same key, advance; else set current to this key
      const b = arr[idx]
      const already = b.diff[col]
      if (already) {
        advanceAndStamp(col)
      } else {
        setOneHot(idx, col)
      }

      const initialDelay = 220
      const repeatEvery = 90
      const timeoutId = window.setTimeout(() => {
        const intervalId = window.setInterval(() => {
          const cont = advanceAndStamp(col)
          if (!cont) {
            clearInterval(intervalId)
            timersRef.current[e.key] = {}
            heldKeysRef.current.delete(e.key)
          }
        }, repeatEvery)
        timersRef.current[e.key] = { i: intervalId }
      }, initialDelay)
      timersRef.current[e.key] = { t: timeoutId }
    }

    const onKeyUp = (e: KeyboardEvent) => {
      const rec = timersRef.current[e.key]
      if (rec?.t != null) clearTimeout(rec.t)
      if (rec?.i != null) clearInterval(rec.i)
      delete timersRef.current[e.key]
      heldKeysRef.current.delete(e.key)
    }

    window.addEventListener('keydown', onKeyDown)
    window.addEventListener('keyup', onKeyUp)
    return () => {
      window.removeEventListener('keydown', onKeyDown)
      window.removeEventListener('keyup', onKeyUp)
      Object.values(timersRef.current).forEach(rec => {
        if (rec.t != null) clearTimeout(rec.t)
        if (rec.i != null) clearInterval(rec.i)
      })
      timersRef.current = {}
      heldKeysRef.current.clear()
    }
  }, [seekTo, setBeats, onReschedule])
}