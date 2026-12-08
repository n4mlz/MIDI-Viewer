import { useEffect, useMemo, useRef } from 'react'
import type { MidiSong } from './midi'

const KEYBOARD_HEIGHT = 84
const BASE_WINDOW_SECONDS = 4
const BASE_SCROLL_SECONDS_PER_PIXEL = 0.06
const HIT_LINE = 1
const BLACK_KEYS = new Set([1, 3, 6, 8, 10])
const WHITE_STEP = new Map([
  [0, 0],
  [2, 1],
  [4, 2],
  [5, 3],
  [7, 4],
  [9, 5],
  [11, 6],
])
const BLACK_BOUNDARY = new Map([
  [1, 1],
  [3, 2],
  [6, 4],
  [8, 5],
  [10, 6],
])

function lowerBound(notes: { start: number }[], time: number) {
  let low = 0
  let high = notes.length
  while (low < high) {
    const middle = (low + high) >>> 1
    if (notes[middle].start < time) low = middle + 1
    else high = middle
  }
  return low
}

function upperBound(notes: { start: number }[], time: number) {
  let low = 0
  let high = notes.length
  while (low < high) {
    const middle = (low + high) >>> 1
    if (notes[middle].start <= time) low = middle + 1
    else high = middle
  }
  return low
}

function pitchIsBlack(pitch: number) {
  return BLACK_KEYS.has(((pitch % 12) + 12) % 12)
}

function whiteIndex(pitch: number) {
  return Math.floor(pitch / 12) * 7 + (WHITE_STEP.get(((pitch % 12) + 12) % 12) ?? 0)
}

function pitchPosition(pitch: number) {
  const octave = Math.floor(pitch / 12) * 7
  const pitchClass = ((pitch % 12) + 12) % 12
  return pitchIsBlack(pitch)
    ? octave + (BLACK_BOUNDARY.get(pitchClass) ?? 0)
    : octave + (WHITE_STEP.get(pitchClass) ?? 0) + 0.5
}

export default function PianoRoll({
  song,
  time,
  transpose,
  zoom,
  scrollSpeed,
  onSeek,
}: {
  song: MidiSong
  time: number
  transpose: number
  zoom: number
  scrollSpeed: number
  onSeek: (seconds: number) => void
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const canvasSizeRef = useRef({ width: 0, height: 0 })
  const redrawRef = useRef<() => void>(() => {})
  const notes = useMemo(
    () =>
      song.tracks
        .flatMap((track) => track.notes.map((note) => ({ ...note, color: track.color })))
        .sort((a, b) => a.start - b.start || a.end - b.end),
    [song],
  )
  const { minNote, maxNote, maxDuration } = useMemo(
    () =>
      notes.reduce(
        (range, note) => ({
          minNote: Math.min(range.minNote, note.midi),
          maxNote: Math.max(range.maxNote, note.midi),
          maxDuration: Math.max(range.maxDuration, note.end - note.start),
        }),
        { minNote: 127, maxNote: 0, maxDuration: 0 },
      ),
    [notes],
  )
  const windowSeconds = BASE_WINDOW_SECONDS / zoom
  const secondsPerPixel = BASE_SCROLL_SECONDS_PER_PIXEL * scrollSpeed
  const visibleNotes = useMemo(() => {
    const first = lowerBound(notes, time - maxDuration)
    const last = upperBound(notes, time + windowSeconds)
    return notes.slice(first, last).filter((note) => note.end >= time)
  }, [notes, time, maxDuration, windowSeconds])
  let minPitch = Math.max(0, minNote - 12)
  let maxPitch = Math.min(127, maxNote + 12)
  while (pitchIsBlack(minPitch)) minPitch++
  while (pitchIsBlack(maxPitch)) maxPitch--
  const firstWhiteIndex = whiteIndex(minPitch)
  const whiteKeyCount = whiteIndex(maxPitch) - firstWhiteIndex + 1

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return
    const resize = () => {
      const rect = canvas.getBoundingClientRect()
      const ratio = window.devicePixelRatio || 1
      const width = Math.round(rect.width * ratio)
      const height = Math.round(rect.height * ratio)
      if (canvas.width !== width || canvas.height !== height) {
        canvas.width = width
        canvas.height = height
      }
      ctx.setTransform(ratio, 0, 0, ratio, 0, 0)
      canvasSizeRef.current = { width: rect.width, height: rect.height }
      redrawRef.current()
    }
    const observer = new ResizeObserver(resize)
    observer.observe(canvas)
    resize()
    return () => observer.disconnect()
  }, [])

  useEffect(() => {
    const canvas = canvasRef.current
    const ctx = canvas?.getContext('2d')
    if (!canvas || !ctx) return
    const draw = () => {
      const { width, height } = canvasSizeRef.current
      if (!width || !height) return
      const rollHeight = height - KEYBOARD_HEIGHT
      const keyboardY = rollHeight
      const whiteWidth = width / whiteKeyCount
      const blackWidth = whiteWidth * 0.58
      ctx.clearRect(0, 0, width, height)
      ctx.fillStyle = '#15171b'
      ctx.fillRect(0, 0, width, height)
      ctx.fillStyle = '#1d2025'
      ctx.fillRect(0, 0, width, rollHeight)

      for (let pitch = minPitch; pitch <= maxPitch; pitch++) {
        if (pitchIsBlack(pitch)) continue
        const x = (whiteIndex(pitch) - firstWhiteIndex) * whiteWidth
        ctx.fillStyle = '#24272c'
        ctx.fillRect(x, 0, whiteWidth - 1, rollHeight)
        if (pitch % 12 === 0) {
          ctx.fillStyle = '#7f858d'
          ctx.font = '10px sans-serif'
          ctx.fillText(`C${Math.floor(pitch / 12) - 1}`, x + 2, rollHeight - 5)
        }
      }
      for (let pitch = minPitch; pitch <= maxPitch; pitch++) {
        if (!pitchIsBlack(pitch)) continue
        const x = (pitchPosition(pitch) - firstWhiteIndex) * whiteWidth - blackWidth / 2
        ctx.fillStyle = '#191b20'
        ctx.fillRect(x, 0, blackWidth, rollHeight)
      }

      const firstSecond = Math.floor(time)
      for (let sec = firstSecond; sec < time + windowSeconds + 1; sec++) {
        const y = ((time + windowSeconds * HIT_LINE - sec) / windowSeconds) * rollHeight
        ctx.strokeStyle = sec % 4 === 0 ? '#454a52' : '#30343a'
        ctx.lineWidth = sec % 4 === 0 ? 1.2 : 0.7
        ctx.beginPath()
        ctx.moveTo(0, y)
        ctx.lineTo(width, y)
        ctx.stroke()
      }

      for (const note of visibleNotes) {
        const y = ((time + windowSeconds * HIT_LINE - note.end) / windowSeconds) * rollHeight
        const noteHeight = Math.max(3, ((note.end - note.start) / windowSeconds) * rollHeight)
        if (y + noteHeight < 0 || y > rollHeight) continue
        const pitch = note.midi + transpose
        if (pitch < minPitch || pitch > maxPitch) continue
        const noteWidth = pitchIsBlack(pitch) ? blackWidth : whiteWidth * 0.9
        const x = (pitchPosition(pitch) - firstWhiteIndex) * whiteWidth - noteWidth / 2
        const active = note.start <= time && note.end > time
        ctx.globalAlpha = active ? 1 : 0.88
        ctx.fillStyle = note.color
        ctx.beginPath()
        ctx.roundRect(x + 1, y + 1, Math.max(2, noteWidth - 2), Math.max(3, noteHeight - 2), 3)
        ctx.fill()
        ctx.globalAlpha = 1
      }

      const activePitches = new Map<number, string>()
      for (const note of visibleNotes) {
        if (note.start <= time && note.end > time)
          activePitches.set(note.midi + transpose, note.color)
      }
      for (let pitch = minPitch; pitch <= maxPitch; pitch++) {
        if (pitchIsBlack(pitch)) continue
        const x = (whiteIndex(pitch) - firstWhiteIndex) * whiteWidth
        const activeColor = activePitches.get(pitch)
        ctx.fillStyle = activeColor ?? '#ecebed'
        ctx.shadowColor = activeColor ?? 'transparent'
        ctx.shadowBlur = activeColor ? 12 : 0
        ctx.fillRect(x + 0.5, keyboardY, Math.max(1, whiteWidth - 1), KEYBOARD_HEIGHT - 1)
        ctx.shadowBlur = 0
        ctx.fillStyle = activeColor ? '#242126' : '#6f7278'
        ctx.font = '10px sans-serif'
        if (pitch % 12 === 0 || pitch === minPitch)
          ctx.fillText(`C${Math.floor(pitch / 12) - 1}`, x + 3, height - 7)
      }
      for (let pitch = minPitch; pitch <= maxPitch; pitch++) {
        if (!pitchIsBlack(pitch)) continue
        const x = (pitchPosition(pitch) - firstWhiteIndex) * whiteWidth - blackWidth / 2
        const activeColor = activePitches.get(pitch)
        ctx.fillStyle = activeColor ?? '#202329'
        ctx.shadowColor = activeColor ?? 'transparent'
        ctx.shadowBlur = activeColor ? 12 : 0
        ctx.fillRect(x, keyboardY, blackWidth, KEYBOARD_HEIGHT * 0.64)
        ctx.shadowBlur = 0
      }
    }
    redrawRef.current = draw
    draw()
  }, [
    time,
    transpose,
    minPitch,
    maxPitch,
    firstWhiteIndex,
    whiteKeyCount,
    visibleNotes,
    windowSeconds,
  ])

  return (
    <canvas
      ref={canvasRef}
      className="piano-roll"
      aria-label="鍵盤に向かって落下するMIDIピアノロール"
      onClick={(event) => {
        const rect = event.currentTarget.getBoundingClientRect()
        const fraction = (event.clientY - rect.top) / (rect.height - KEYBOARD_HEIGHT)
        if (fraction >= 1) return
        onSeek(Math.max(0, Math.min(song.duration, time + (HIT_LINE - fraction) * windowSeconds)))
      }}
      onWheel={(event) => {
        event.preventDefault()
        const rect = event.currentTarget.getBoundingClientRect()
        const delta =
          event.deltaMode === WheelEvent.DOM_DELTA_LINE
            ? event.deltaY * 16
            : event.deltaMode === WheelEvent.DOM_DELTA_PAGE
              ? event.deltaY * rect.height
              : event.deltaY
        onSeek(Math.max(0, Math.min(song.duration, time - delta * secondsPerPixel)))
      }}
    />
  )
}
