export type BeatRow = {
  idx: number
  t: number
  amp: number
  diff: [boolean, boolean, boolean]
}

export type Nullable<T> = T | null

export type TrackSettings = {
  enabled: boolean
  color: string
  volume: number
  buffer: Nullable<AudioBuffer>
}

export type SeekSource = 'canvas' | 'slider' | 'chart' | 'keys' | 'code'