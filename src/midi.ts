import { Midi } from '@tonejs/midi'

export type NoteEvent = {
  midi: number
  start: number
  end: number
  velocity: number
  track: number
}

export type MidiTrack = {
  id: number
  name: string
  color: string
  notes: NoteEvent[]
}

export type MidiSong = {
  name: string
  tracks: MidiTrack[]
  duration: number
  bpm: number
  numerator: number
  denominator: number
  detectedKey: { tonic: number; mode: 'major' | 'minor'; label: string; confidence: number }
}

const COLORS = [
  '#ff716e',
  '#ffbd5b',
  '#f2e85c',
  '#7ddc91',
  '#50d9cb',
  '#6fa8ff',
  '#a48cff',
  '#ee83c2',
]
const NOTES = ['C', 'C♯', 'D', 'E♭', 'E', 'F', 'F♯', 'G', 'A♭', 'A', 'B♭', 'B']
const MAJOR = [6.35, 2.23, 3.48, 2.33, 4.38, 4.09, 2.52, 5.19, 2.39, 3.66, 2.29, 2.88]
const MINOR = [6.33, 2.68, 3.52, 5.38, 2.6, 3.53, 2.54, 4.75, 3.98, 2.69, 3.34, 3.17]

export function parseMidi(buffer: ArrayBuffer, name: string): MidiSong {
  const midi = new Midi(buffer)
  const tracks = midi.tracks
    .map((track, index) => ({
      id: index,
      name: track.name.trim() || `Track ${index + 1}`,
      color: COLORS[index % COLORS.length],
      notes: track.notes.map((note) => ({
        midi: note.midi,
        start: note.time,
        end: note.time + note.duration,
        velocity: note.velocity,
        track: index,
      })),
    }))
    .filter((track) => track.notes.length > 0)

  if (!tracks.length) throw new Error('このMIDIファイルにはノートがありません。')
  const duration = Math.max(0, ...tracks.flatMap((track) => track.notes.map((note) => note.end)))
  const timeSignature = midi.header.timeSignatures[0]?.timeSignature ?? [4, 4]

  return {
    name,
    tracks,
    duration,
    bpm: midi.header.tempos[0]?.bpm ?? 120,
    numerator: timeSignature[0],
    denominator: timeSignature[1],
    detectedKey: detectKey(tracks),
  }
}

function detectKey(tracks: MidiTrack[]): MidiSong['detectedKey'] {
  const chroma = Array(12).fill(0) as number[]
  for (const track of tracks) {
    for (const note of track.notes)
      chroma[note.midi % 12] += (note.end - note.start) * note.velocity
  }
  const mean = chroma.reduce((sum, value) => sum + value, 0) / 12 || 1
  const centered = chroma.map((value) => value / mean - 1)
  let best: { tonic: number; mode: 'major' | 'minor'; score: number } = {
    tonic: 0,
    mode: 'major',
    score: -Infinity,
  }
  let second = -Infinity
  for (let tonic = 0; tonic < 12; tonic++) {
    for (const [mode, profile] of [
      ['major', MAJOR],
      ['minor', MINOR],
    ] as const) {
      const score = profile.reduce((sum, value, i) => sum + value * centered[(i + tonic) % 12], 0)
      if (score > best.score) {
        second = best.score
        best = { tonic, mode, score }
      } else if (score > second) second = score
    }
  }
  return {
    tonic: best.tonic,
    mode: best.mode,
    label: `${NOTES[best.tonic]} ${best.mode === 'major' ? 'major' : 'minor'}`,
    confidence: Math.max(0, (best.score - second) / Math.abs(best.score || 1)),
  }
}

export function signedSemitones(value: number): number {
  return ((((value + 6) % 12) + 12) % 12) - 6
}
