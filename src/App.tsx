import { useRef, useState } from 'react'
import PianoRoll from './PianoRoll'
import { parseMidi, signedSemitones, type MidiSong } from './midi'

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
  const [error, setError] = useState('')
  const displayShift = transpose + (autoToC ? signedSemitones(-((song?.detectedKey.tonic ?? 0))) : 0)

  async function loadFile(file?: File) {
    if (!file) return
    try {
      setError('')
      const nextSong = parseMidi(await file.arrayBuffer(), file.name)
      setSong(nextSong)
      setTime(0)
      setTranspose(0)
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'MIDIファイルを読み込めませんでした。')
    }
  }

  return <main className="app" onDragOver={(event) => event.preventDefault()} onDrop={(event) => {
    event.preventDefault()
    void loadFile(event.dataTransfer.files[0])
  }}>
    <header className="topbar">
      <div className="brand-mark">M</div>
      <div><h1>MIDI Viewer</h1><p>Listen closer. See the harmony.</p></div>
      <button className="load-button" onClick={() => inputRef.current?.click()}>＋ MIDIを開く</button>
      <input ref={inputRef} type="file" accept=".mid,.midi,audio/midi,audio/x-midi" hidden onChange={(event) => void loadFile(event.target.files?.[0])} />
    </header>

    {error && <div className="error-banner">{error}</div>}
    {!song ? <button className="drop-zone" onClick={() => inputRef.current?.click()}>
      <span className="upload-icon">↥</span><strong>MIDIファイルをドロップ</strong><span>またはクリックして選択</span><small>.mid / .midi</small>
    </button> : <>
      <section className="song-heading">
        <div><div className="eyebrow">NOW VIEWING</div><h2>{song.name}</h2><p>{song.tracks.length} tracks <i /> {song.bpm.toFixed(0)} BPM <i /> {song.numerator}/{song.denominator}</p></div>
        <div className="key-card"><span>推定キー</span><strong>{song.detectedKey.label}</strong><small>自動判定</small></div>
      </section>

      <section className="workspace">
        <aside className="sidebar">
          <div className="panel-title">TRACKS <span>{song.tracks.length}</span></div>
          <ul className="track-list">{song.tracks.map((track, index) => <li key={`${track.name}-${index}`}><span className="track-dot" style={{ background: track.color }} /><span className="track-name">{track.name}</span><small>{track.notes.length}</small></li>)}</ul>
          <div className="sidebar-rule" />
          <div className="panel-title">DISPLAY</div>
          <label className="auto-toggle"><span>C majorに自動移調</span><input type="checkbox" checked={autoToC} onChange={(event) => setAutoToC(event.target.checked)} /><span className="toggle" /></label>
          <div className="transpose-box"><div><span>表示移調</span><b>{displayShift > 0 ? '+' : ''}{displayShift} st</b></div><div className="stepper"><button aria-label="半音下げる" onClick={() => setTranspose((value) => value - 1)}>−</button><button aria-label="半音上げる" onClick={() => setTranspose((value) => value + 1)}>＋</button></div></div>
          <div className="transpose-detail"><span>検出キー → C</span><b>{signedSemitones(-song.detectedKey.tonic) > 0 ? '+' : ''}{signedSemitones(-song.detectedKey.tonic)} st</b></div>
          <p className="display-note">表示だけの移調です。再生音は変わりません。</p>
          <div className="sidebar-rule" />
          <div className="panel-title">LEGEND</div>
          <div className="legend"><span className="legend-line" />再生位置</div>
          <div className="legend"><span className="legend-key" />発音中の鍵盤</div>
        </aside>
        <div className="roll-panel"><PianoRoll song={song} time={time} transpose={displayShift} onSeek={setTime} /></div>
      </section>
      <footer className="transport">
        <button className="transport-button" aria-label="再生" disabled>▶</button>
        <span className="time-readout">{formatTime(time)}</span>
        <input type="range" min="0" max={song.duration} step="0.01" value={time} onChange={(event) => setTime(Number(event.target.value))} aria-label="再生位置" />
        <span className="time-readout duration">{formatTime(song.duration)}</span>
      </footer>
    </>}
    <div className="footer-note">DROP A MIDI FILE TO BEGIN <span>•</span> {song ? 'DISPLAY TRANSPOSE DOES NOT CHANGE AUDIO' : 'YOUR FILE STAYS IN THIS BROWSER'}</div>
  </main>
}
