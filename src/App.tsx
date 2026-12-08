import { useCallback, useEffect, useRef, useState } from 'react'
import * as Tone from 'tone'
import { type MidiSong, parseMidi, signedSemitones } from './midi'
import PianoRoll from './PianoRoll'

function formatTime(seconds: number) {
  const whole = Math.floor(seconds)
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, '0')}`
}

export default function App() {
  const inputRef = useRef<HTMLInputElement>(null)
  const [song, setSong] = useState<MidiSong | null>(null)
  const [time, setTime] = useState(0)
  const [transpose, setTranspose] = useState(0)
  const [autoToC, setAutoToC] = useState(true)
  const [rollZoom, setRollZoom] = useState(1.5)
  const [scrollSpeed, setScrollSpeed] = useState(1.5)
  const [error, setError] = useState('')
  const [playing, setPlaying] = useState(false)
  const [audioStatus, setAudioStatus] = useState('')
  const samplerRef = useRef<Tone.Sampler | null>(null)
  const loadAudioRef = useRef<Promise<Tone.Sampler> | null>(null)
  const playingRef = useRef(false)
  const togglePlaybackRef = useRef<() => void>(() => {})
  const moveMeasureRef = useRef<(direction: -1 | 1) => void>(() => {})
  const baseTimeRef = useRef(0)
  const timerRef = useRef<number | undefined>(undefined)
  const displayShift = transpose + (autoToC ? signedSemitones(-(song?.detectedKey.tonic ?? 0)) : 0)

  const stopTransport = useCallback(() => {
    window.clearInterval(timerRef.current)
    Tone.Transport.stop()
    Tone.Transport.cancel(0)
    samplerRef.current?.releaseAll()
  }, [])

  function playFrom(from: number, sampler: Tone.Sampler) {
    stopTransport()
    baseTimeRef.current = from
    Tone.Transport.seconds = 0
    const notes = song?.tracks.flatMap((track) => track.notes) ?? []
    for (const note of notes) {
      if (note.end <= from) continue
      const start = Math.max(note.start, from)
      Tone.Transport.scheduleOnce((audioTime) => {
        sampler.triggerAttackRelease(
          Tone.Frequency(note.midi, 'midi').toNote(),
          Math.max(0.04, note.end - start),
          audioTime,
          note.velocity,
        )
      }, start - from)
    }
    Tone.Transport.scheduleOnce(
      () => {
        playingRef.current = false
        setPlaying(false)
        setTime(song?.duration ?? from)
        stopTransport()
      },
      Math.max(0, (song?.duration ?? from) - from),
    )
    playingRef.current = true
    setPlaying(true)
    Tone.Transport.start()
    window.clearInterval(timerRef.current)
    timerRef.current = window.setInterval(
      () => setTime(Math.min(song?.duration ?? from, baseTimeRef.current + Tone.Transport.seconds)),
      40,
    )
  }

  async function togglePlayback() {
    if (!song) return
    if (playingRef.current) {
      const nextTime = Math.min(song.duration, baseTimeRef.current + Tone.Transport.seconds)
      stopTransport()
      setTime(nextTime)
      playingRef.current = false
      setPlaying(false)
      return
    }
    try {
      await Tone.start()
      let sampler = samplerRef.current
      if (!sampler) {
        setAudioStatus('Salamander音源を読み込み中…')
        loadAudioRef.current ??= new Promise<Tone.Sampler>((resolve, reject) => {
          const urls = Object.fromEntries(
            [
              'A0',
              'C1',
              'D#1',
              'F#1',
              'A1',
              'C2',
              'D#2',
              'F#2',
              'A2',
              'C3',
              'D#3',
              'F#3',
              'A3',
              'C4',
              'D#4',
              'F#4',
              'A4',
              'C5',
              'D#5',
              'F#5',
              'A5',
              'C6',
              'D#6',
              'F#6',
              'A6',
              'C7',
              'D#7',
              'F#7',
              'A7',
              'C8',
            ].map((note) => [note, `${note.replace('#', 's')}.mp3`]),
          )
          const instrument = new Tone.Sampler({
            urls,
            baseUrl: 'https://tonejs.github.io/audio/salamander/',
            release: 1,
            onload: () => resolve(instrument),
            onerror: reject,
          }).toDestination()
          samplerRef.current = instrument
        })
        sampler = await loadAudioRef.current
        setAudioStatus('')
      }
      playFrom(time >= song.duration ? 0 : time, sampler)
    } catch {
      setAudioStatus('音源を読み込めませんでした。ネット接続を確認してください。')
      loadAudioRef.current = null
      samplerRef.current?.dispose()
      samplerRef.current = null
    }
  }

  togglePlaybackRef.current = () => {
    void togglePlayback()
  }
  moveMeasureRef.current = (direction) => {
    if (!song) return
    const secondsPerMeasure = (60 / song.bpm) * song.numerator * (4 / song.denominator)
    const measure = time / secondsPerMeasure
    const nearestStart = Math.round(measure)
    const sinceMeasureStart = time - nearestStart * secondsPerMeasure
    const atMeasureStart = sinceMeasureStart >= 0 && sinceMeasureStart < 0.08
    const targetMeasure =
      direction < 0
        ? atMeasureStart
          ? nearestStart - 1
          : Math.floor(measure)
        : Math.floor(measure) + 1
    seek(Math.min(song.duration, Math.max(0, targetMeasure * secondsPerMeasure)))
  }

  useEffect(() => {
    const handleSpace = (event: KeyboardEvent) => {
      if (event.code !== 'Space' && event.code !== 'ArrowLeft' && event.code !== 'ArrowRight')
        return
      if (event.code === 'Space' && event.repeat) return
      const target = event.target as HTMLElement
      if (
        target.isContentEditable ||
        target.closest('input, textarea, select, button, [role="button"]')
      )
        return
      event.preventDefault()
      if (event.code === 'Space') togglePlaybackRef.current()
      else moveMeasureRef.current(event.code === 'ArrowLeft' ? -1 : 1)
    }
    window.addEventListener('keydown', handleSpace)
    return () => window.removeEventListener('keydown', handleSpace)
  }, [])

  function seek(seconds: number) {
    setTime(seconds)
    if (playingRef.current && samplerRef.current) playFrom(seconds, samplerRef.current)
  }

  useEffect(
    () => () => {
      stopTransport()
      samplerRef.current?.dispose()
    },
    [stopTransport],
  )

  async function loadFile(file?: File) {
    if (!file) return
    try {
      setError('')
      setAudioStatus('')
      const nextSong = parseMidi(await file.arrayBuffer(), file.name)
      setSong(nextSong)
      setTime(0)
      setTranspose(0)
      stopTransport()
      playingRef.current = false
      setPlaying(false)
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'MIDIファイルを読み込めませんでした。')
    }
  }

  return (
    <main
      className="app"
      onDragOver={(event) => event.preventDefault()}
      onDrop={(event) => {
        event.preventDefault()
        void loadFile(event.dataTransfer.files[0])
      }}
    >
      <header className="topbar">
        <div className="brand-mark">M</div>
        <div className="brand-copy">
          <h1>MIDI Viewer</h1>
          <p>Listen closer. See the harmony.</p>
        </div>
        {song && (
          <>
            <div className="song-summary">
              <h2 title={song.name}>{song.name}</h2>
              <p>
                {song.tracks.length} tracks <i /> {song.bpm.toFixed(0)} BPM <i /> {song.numerator}/
                {song.denominator}
              </p>
            </div>
            <div className="key-card">
              <span>KEY</span>
              <strong>{song.detectedKey.label}</strong>
            </div>
          </>
        )}
        <button type="button" className="load-button" onClick={() => inputRef.current?.click()}>
          ＋ MIDIを開く
        </button>
        <input
          ref={inputRef}
          type="file"
          accept=".mid,.midi,audio/midi,audio/x-midi"
          hidden
          onChange={(event) => void loadFile(event.target.files?.[0])}
        />
      </header>

      {error && <div className="error-banner">{error}</div>}
      {!song ? (
        <button type="button" className="drop-zone" onClick={() => inputRef.current?.click()}>
          <span className="upload-icon">↥</span>
          <strong>MIDIファイルをドロップ</strong>
          <span>またはクリックして選択</span>
          <small>.mid / .midi</small>
        </button>
      ) : (
        <>
          <section className="workspace">
            <aside className="sidebar">
              <div className="panel-title">
                TRACKS <span>{song.tracks.length}</span>
              </div>
              <ul className="track-list">
                {song.tracks.map((track) => (
                  <li key={track.id}>
                    <span className="track-dot" style={{ background: track.color }} />
                    <span className="track-name">{track.name}</span>
                    <small>{track.notes.length}</small>
                  </li>
                ))}
              </ul>
              <div className="sidebar-rule" />
              <div className="panel-title">DISPLAY</div>
              <label className="scale-control">
                <span>
                  <span>縦方向の表示倍率</span>
                  <output>{rollZoom.toFixed(1)}×</output>
                </span>
                <input
                  type="range"
                  min="0.75"
                  max="2.5"
                  step="0.25"
                  value={rollZoom}
                  onChange={(event) => setRollZoom(Number(event.target.value))}
                />
              </label>
              <label className="scale-control">
                <span>
                  <span>シーク速度</span>
                  <output>{scrollSpeed.toFixed(1)}×</output>
                </span>
                <input
                  type="range"
                  min="0.5"
                  max="2.5"
                  step="0.25"
                  value={scrollSpeed}
                  onChange={(event) => setScrollSpeed(Number(event.target.value))}
                />
              </label>
              <label className="auto-toggle">
                <span>C majorに自動移調</span>
                <input
                  type="checkbox"
                  checked={autoToC}
                  onChange={(event) => setAutoToC(event.target.checked)}
                />
                <span className="toggle" />
              </label>
              <div className="transpose-box">
                <div>
                  <span>表示移調</span>
                  <b>
                    {displayShift > 0 ? '+' : ''}
                    {displayShift} st
                  </b>
                </div>
                <div className="stepper">
                  <button
                    type="button"
                    aria-label="半音下げる"
                    onClick={() => setTranspose((value) => value - 1)}
                  >
                    −
                  </button>
                  <button
                    type="button"
                    aria-label="半音上げる"
                    onClick={() => setTranspose((value) => value + 1)}
                  >
                    ＋
                  </button>
                </div>
              </div>
              <div className="transpose-detail">
                <span>検出キー → C</span>
                <b>
                  {signedSemitones(-song.detectedKey.tonic) > 0 ? '+' : ''}
                  {signedSemitones(-song.detectedKey.tonic)} st
                </b>
              </div>
              <p className="display-note">表示だけの移調です。再生音は変わりません。</p>
              <div className="sidebar-rule" />
              <div className="panel-title">LEGEND</div>
              <div className="legend">
                <span className="legend-key" />
                鍵盤に当たると発音
              </div>
            </aside>
            <div className="roll-panel">
              <PianoRoll
                song={song}
                time={time}
                transpose={displayShift}
                zoom={rollZoom}
                scrollSpeed={scrollSpeed}
                onSeek={seek}
              />
            </div>
          </section>
          <footer className="transport">
            <button
              type="button"
              className="transport-button"
              aria-label={playing ? '一時停止' : '再生'}
              onClick={() => void togglePlayback()}
            >
              {playing ? 'Ⅱ' : '▶'}
            </button>
            <span className="time-readout">{formatTime(time)}</span>
            <input
              type="range"
              min="0"
              max={song.duration}
              step="0.01"
              value={time}
              onChange={(event) => seek(Number(event.target.value))}
              aria-label="再生位置"
            />
            <span className="time-readout duration">{formatTime(song.duration)}</span>
            <span className="seek-hint">ホイール上下でシーク</span>
            <span className="shortcut-hint">
              SPACE 再生 <span>·</span> ← / → 小節移動
            </span>
          </footer>
          {audioStatus && <div className="audio-status">{audioStatus}</div>}
        </>
      )}
      <div className="footer-note">
        {song ? (
          <>
            <a
              href="https://github.com/Tonejs/audio/tree/master/salamander"
              target="_blank"
              rel="noreferrer"
            >
              Salamander Grand Piano · CC BY 3.0
            </a>
            <span>•</span> DISPLAY TRANSPOSE DOES NOT CHANGE AUDIO
          </>
        ) : (
          'DROP A MIDI FILE TO BEGIN • YOUR FILE STAYS IN THIS BROWSER'
        )}
      </div>
    </main>
  )
}
