import {
  forwardRef,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
  useMemo,
} from 'react'

export type KeyTimingCueRef = {
  /** Trigger a visual for a beat happening at absolute time `t` (seconds). */
  spawnBeat: (t: number) => void
}

type Props = {
  label: '←' | '↑' | '→'
  color: string
  /** Absolute current time (seconds) from transport */
  timeSec: number
  /** Timing windows (seconds) */
  leadIn: number   // t1: visual lifetime extends [t - leadIn, t + leadIn]
  good: number     // t2 (unused visually here, available if you add a "good" ring)
  perfect: number  // t3: we draw the static perfect ring; moving ring passes through at time t
  /** Size in CSS px (square SVG) */
  size?: number
  /** Visual timing nudge (seconds). Positive = show visuals later, Negative = earlier. */
  visualOffset?: number
}

type ActiveBeat = { id: number; t: number }

const clamp01 = (x: number) => Math.max(0, Math.min(1, x))

const KeyTimingCue = forwardRef<KeyTimingCueRef, Props>(function KeyTimingCue(
  { label, color, timeSec, leadIn, good, perfect, size = 140, visualOffset = 0 }: Props,
  ref
) {
  // Geometry (px) — if you want constant speed AND exact perfect-hit at t,
  // set R_PERFECT = (R_START + R_INNER)/2
  const R_INNER = 18
  const R_PERFECT = 42
  const R_START = 70
  const STROKE = 6

  const [actives, setActives] = useState<ActiveBeat[]>([])
  const activeTimes = useRef<Set<number>>(new Set()) // dedupe by beat time
  const nextIdRef = useRef(1)

  useImperativeHandle(
    ref,
    () => ({
      spawnBeat: (t: number) => {
        if (activeTimes.current.has(t)) return
        activeTimes.current.add(t)
        setActives((a) => [...a, { id: nextIdRef.current++, t }])
      },
    }),
    []
  )

  // GC finished rings (after t + leadIn)
  useEffect(() => {
    if (!actives.length) return
    setActives((prev) => {
      const kept = prev.filter((b) => timeSec <= b.t + leadIn + 1e-3)
      if (kept.length !== prev.length) {
        const still = new Set(kept.map((k) => k.t))
        activeTimes.current.forEach((t) => {
          if (!still.has(t)) activeTimes.current.delete(t)
        })
      }
      return kept
    })
  }, [timeSec, leadIn, actives.length])

  // Single continuous linear movement:
  //   t' = t + visualOffset (we shift visuals if needed)
  //   Phase 1 (t' - leadIn -> t'):    R_START -> R_PERFECT  (linear)
  //   Phase 2 (t' -> t' + leadIn):    R_PERFECT -> R_INNER  (linear)
  function movingParamsFor(tBeat: number) {
    const tPrime = tBeat + visualOffset
    const tEnter = tPrime - leadIn
    const tExit = tPrime + leadIn

    if (timeSec < tEnter || timeSec > tExit) {
      return { visible: false, r: 0, alpha: 0 }
    }

    let r: number
    if (timeSec <= tPrime) {
      // progress 0..1 from tEnter -> tPrime
      const a = clamp01((timeSec - tEnter) / leadIn)
      r = R_START * (1 - a) + R_PERFECT * a
    } else {
      // progress 0..1 from tPrime -> tExit
      const b = clamp01((timeSec - tPrime) / leadIn)
      r = R_PERFECT * (1 - b) + R_INNER * b
    }

    // soft fade at edges of window (optional)
    const FADE = 0.12
    const fromStart = Math.max(0, timeSec - tEnter)
    const toEnd = Math.max(0, tExit - timeSec)
    const aIn = clamp01(fromStart / FADE)
    const aOut = clamp01(toEnd / FADE)
    const alpha = Math.min(aIn, aOut)

    return { visible: true, r, alpha }
  }

  const w = size
  const h = size
  const cx = w / 2
  const cy = h / 2

  return (
    <div className="keycue" style={{ width: w, height: h, position: 'relative' }}>
      <svg width={w} height={h}>
        {/* Static perfect ring (moving ring passes through at exactly time t) */}
        <circle
          cx={cx}
          cy={cy}
          r={R_PERFECT}
          fill="none"
          stroke={color}
          strokeOpacity={0.35}
          strokeWidth={STROKE}
        />

        {/* Multiple concurrent moving rings */}
        {actives.map((b) => {
          const m = movingParamsFor(b.t)
          if (!m.visible) return null
          return (
            <circle
              key={b.id}
              cx={cx}
              cy={cy}
              r={m.r}
              fill="none"
              stroke={color}
              strokeWidth={STROKE}
              strokeOpacity={0.85 * m.alpha + 0.15}
            />
          )
        })}

        {/* Inner key button */}
        <circle cx={cx} cy={cy} r={R_INNER} fill={color} fillOpacity={0.9} />
        <text
          x={cx}
          y={cy + 4}
          textAnchor="middle"
          fontSize={14}
          fontWeight={700}
          fill="white"
          style={{ userSelect: 'none' }}
        >
          {label}
        </text>
      </svg>
    </div>
  )
})

export default KeyTimingCue