import { useEffect, useMemo, useRef } from 'react'
import type { MidiSong } from './midi'

const KEYBOARD_HEIGHT = 58
const WINDOW_SECONDS = 10
const PLAY_LINE = 0.78
const BLACK_KEYS = new Set([1, 3, 6, 8, 10])

export default function PianoRoll({ song, time, transpose, onSeek }: {
  song: MidiSong
  time: number
  transpose: number
  onSeek: (seconds: number) => void
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const notes = useMemo(() => song.tracks.flatMap((track) => track.notes.map((note) => ({ ...note, color: track.color }))), [song])
  const minPitch = Math.max(0, Math.min(...notes.map((note) => note.midi + transpose)) - 2)
  const maxPitch = Math.min(127, Math.max(...notes.map((note) => note.midi + transpose)) + 2)
  const pitchCount = maxPitch - minPitch + 1

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return
    const resize = () => {
      const rect = canvas.getBoundingClientRect()
      const ratio = window.devicePixelRatio || 1
      canvas.width = rect.width * ratio
      canvas.height = rect.height * ratio
      ctx.setTransform(ratio, 0, 0, ratio, 0, 0)
      draw(rect.width, rect.height)
    }
    const draw = (width: number, height: number) => {
      const rollHeight = height - KEYBOARD_HEIGHT
      const keyboardY = rollHeight
      const rollWidth = width
      const keyWidth = rollWidth / pitchCount
      const viewStart = time - WINDOW_SECONDS * PLAY_LINE
      ctx.clearRect(0, 0, width, height)
      ctx.fillStyle = '#15171b'
      ctx.fillRect(0, 0, width, height)
      ctx.fillStyle = '#1d2025'
      ctx.fillRect(0, 0, width, rollHeight)

      for (let pitch = minPitch; pitch <= maxPitch; pitch++) {
        const x = (pitch - minPitch) * keyWidth
        const black = BLACK_KEYS.has((pitch % 12 + 12) % 12)
        ctx.fillStyle = black ? '#101216' : '#24272c'
        ctx.fillRect(x, 0, keyWidth - 1, height)
        if (pitch % 12 === 0) {
          ctx.fillStyle = '#7f858d'
          ctx.font = '10px sans-serif'
          ctx.fillText(`C${Math.floor(pitch / 12) - 1}`, x + 2, rollHeight - 5)
        }
      }

      const firstSecond = Math.floor(viewStart)
      for (let sec = firstSecond; sec < viewStart + WINDOW_SECONDS + 1; sec++) {
        const y = ((sec - viewStart) / WINDOW_SECONDS) * rollHeight
        ctx.strokeStyle = sec % 4 === 0 ? '#454a52' : '#30343a'
        ctx.lineWidth = sec % 4 === 0 ? 1.2 : 0.7
        ctx.beginPath()
        ctx.moveTo(0, y)
        ctx.lineTo(width, y)
        ctx.stroke()
      }

      for (const note of notes) {
        const y = ((note.start - viewStart) / WINDOW_SECONDS) * rollHeight
        const noteHeight = Math.max(3, ((note.end - note.start) / WINDOW_SECONDS) * rollHeight)
        if (y + noteHeight < 0 || y > rollHeight) continue
        const pitch = note.midi + transpose
        if (pitch < minPitch || pitch > maxPitch) continue
        const x = (pitch - minPitch) * keyWidth + 1
        const active = note.start <= time && note.end > time
        ctx.globalAlpha = active ? 1 : 0.88
        ctx.fillStyle = note.color
        ctx.beginPath()
        ctx.roundRect(x, y + 1, Math.max(2, keyWidth - 3), Math.max(3, noteHeight - 2), 3)
        ctx.fill()
        ctx.globalAlpha = 1
      }

      const playY = rollHeight * PLAY_LINE
      ctx.strokeStyle = '#fff'
      ctx.lineWidth = 1.5
      ctx.beginPath()
      ctx.moveTo(0, playY)
      ctx.lineTo(width, playY)
      ctx.stroke()

      const activePitches = new Set(notes.filter((note) => note.start <= time && note.end > time).map((note) => note.midi + transpose))
      for (let pitch = minPitch; pitch <= maxPitch; pitch++) {
        if (BLACK_KEYS.has((pitch % 12 + 12) % 12)) continue
        const x = (pitch - minPitch) * keyWidth
        const active = activePitches.has(pitch)
        ctx.fillStyle = active ? '#f7d96b' : '#ecebed'
        ctx.fillRect(x + 1, keyboardY, Math.max(1, keyWidth - 2), KEYBOARD_HEIGHT - 1)
        ctx.fillStyle = active ? '#2a2515' : '#6f7278'
        ctx.font = '10px sans-serif'
        if (pitch % 12 === 0 || pitch === minPitch) ctx.fillText(`C${Math.floor(pitch / 12) - 1}`, x + 3, height - 7)
      }
      for (let pitch = minPitch; pitch <= maxPitch; pitch++) {
        if (!BLACK_KEYS.has((pitch % 12 + 12) % 12)) continue
        const x = (pitch - minPitch) * keyWidth
        ctx.fillStyle = activePitches.has(pitch) ? '#f7d96b' : '#202329'
        ctx.fillRect(x + keyWidth * 0.55, keyboardY, Math.max(2, keyWidth * 0.42), KEYBOARD_HEIGHT * 0.64)
      }
    }
    const observer = new ResizeObserver(resize)
    observer.observe(canvas)
    resize()
    return () => observer.disconnect()
  }, [song, time, transpose, minPitch, maxPitch, pitchCount, notes])

  return <canvas ref={canvasRef} className="piano-roll" aria-label="MIDIピアノロール" onClick={(event) => {
    const rect = event.currentTarget.getBoundingClientRect()
    const fraction = Math.max(0, Math.min(1, (event.clientY - rect.top) / (rect.height - KEYBOARD_HEIGHT)))
    onSeek(Math.max(0, Math.min(song.duration, time - WINDOW_SECONDS * PLAY_LINE + fraction * WINDOW_SECONDS)))
  }} />
}
