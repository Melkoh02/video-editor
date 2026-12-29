import { Blend, Check, Copy, FlipHorizontal2, Gauge, Pause, Play, Plus, RotateCw, Scan, SquareSplitHorizontal, Trash2, Type, Volume2, VolumeX } from 'lucide-react'
import {
  addText, duplicate, remove, separateSound, setFade, setSpeed, split, togglePlay, update, useEditor, useSelected,
} from '../editor/store'
import { pickFiles } from '../editor/project'
import {
  isPixels, isPlayed, nextPicture, splitTarget, totalDuration, type Clip, type PixelClip, type PlayedClip, type TextClip,
} from '../editor/timeline'
import { Choice, Slider } from './controls'
import { formatTime } from './format'
import { Menu } from './Menu'
import { reframe } from './reframe'
import { Zoom } from './Zoom'

export function Transport() {
  const playing = useEditor((s) => s.playing)
  const time = useEditor((s) => formatTime(s.time))
  const duration = useEditor((s) => totalDuration(s.clips))
  return (
    <div className="transport">
      <span className="time">{time}</span>
      <button
        type="button"
        className="play"
        title={playing ? 'Pause (Space)' : 'Play (Space)'}
        aria-label={playing ? 'Pause' : 'Play'}
        disabled={!duration}
        onClick={togglePlay}
      >
        {playing ? <Pause /> : <Play />}
      </button>
      <span className="time total">{formatTime(duration)}</span>
      <Zoom />
    </div>
  )
}

export function Actions() {
  const clip = useSelected()
  const canSplit = useEditor((s) => !!splitTarget(s.clips, s.selectedId, s.time))
  const played = clip && isPlayed(clip) ? clip : undefined
  const pixels = clip && isPixels(clip) ? clip : undefined
  return (
    <div className="actions" data-selected={!!clip} role="toolbar" aria-label="Editing">
      <button type="button" className="tool adds" title="Add videos, photos or music" onClick={pickFiles}>
        <Plus />
        <span>Add</span>
      </button>
      <button type="button" className="tool adds" title="Add text (T)" onClick={addText}>
        <Type />
        <span>Text</span>
      </button>
      <button type="button" className="tool" title="Split at the playhead (S)" disabled={!canSplit} onClick={split}>
        <SquareSplitHorizontal />
        <span>Split</span>
      </button>
      <hr />
      {clip?.kind === 'text' && <TextMenu clip={clip} />}
      {(!clip || played) && <SpeedMenu clip={played} />}
      {(!clip || played) && <VolumeMenu clip={played} />}
      {(!clip || pixels) && <FramingMenu clip={pixels} />}
      <FadeMenu clip={clip} />
      <hr />
      <button type="button" className="tool" title="Duplicate (Ctrl+D)" aria-label="Duplicate" disabled={!clip} onClick={duplicate}>
        <Copy />
        <span className="small-only">Copy</span>
      </button>
      <button type="button" className="tool" title="Delete (Del), or Shift+Del to close the space too" aria-label="Delete" disabled={!clip} onClick={() => remove()}>
        <Trash2 />
        <span className="small-only">Delete</span>
      </button>
    </div>
  )
}

function SpeedMenu({ clip }: { clip?: PlayedClip }) {
  const speed = clip?.speed ?? 1
  return (
    <Menu label="Speed" disabled={!clip} trigger={<><Gauge /><span>{speed}×</span></>}>
      <Choice
        label="Speed"
        value={speed}
        onChange={(value) => clip && setSpeed(clip.id, value)}
        options={[0.25, 0.5, 1, 1.5, 2, 4].map((value) => ({ value, label: `${value}×` }))}
      />
    </Menu>
  )
}

function VolumeMenu({ clip }: { clip?: PlayedClip }) {
  const silent = useEditor((s) => !!clip && !s.sources[clip.sourceId].hasSound)
  const volume = clip?.volume ?? 1
  const muted = clip?.muted ?? false
  const percent = `${Math.round(volume * 100)}%`
  const change = (value: Partial<PlayedClip>, key: string) => clip && update(clip.id, value, key)
  return (
    <Menu label={silent ? 'Volume: this video has no sound' : 'Volume'} disabled={!clip || silent} trigger={<>{muted || silent ? <VolumeX /> : <Volume2 />}<span>{silent ? 'No sound' : muted ? 'Muted' : percent}</span></>}>
      <Slider
        label="Level" min={0} max={2} step={0.05} value={volume} display={percent}
        onChange={(value) => change({ volume: value, muted: false }, 'volume')}
      />
      <Choice
        label="Sound"
        value={muted ? 'off' : 'on'}
        onChange={(value) => change({ muted: value === 'off' }, 'mute')}
        options={[{ value: 'on', label: 'Sound on' }, { value: 'off', label: 'Muted' }]}
      />
      {clip?.kind === 'video' && !muted && (
        <button type="button" className="wide" onClick={() => separateSound(clip.id)}>Separate the sound</button>
      )}
      {clip?.kind === 'audio' && (
        <button type="button" className="wide" aria-pressed={clip.duck} onClick={() => update(clip.id, { duck: !clip.duck }, 'duck')}>
          {clip.duck && <Check />}Quieter under other sound
        </button>
      )}
    </Menu>
  )
}

const FRAMINGS = {
  fit: { fit: 'fit', scale: 1, x: 0, y: 0 },
  fill: { fit: 'fill', scale: 1, x: 0, y: 0 },
  corner: { fit: 'fit', scale: 0.35, x: 0.3, y: -0.3 },
} as const

function FadeMenu({ clip }: { clip?: Clip }) {
  const next = useEditor((s) => (clip && isPixels(clip) ? nextPicture(s.clips, clip) : undefined))
  const slider = (label: string, kind: 'fadeIn' | 'fadeOut' | 'blend', seconds: number, limit: number) => {
    const longest = Math.max(0.1, Math.floor(limit * 10) / 10)
    return (
      <Slider
        label={label} min={0} max={longest} step={0.1} value={Math.min(seconds, longest)}
        display={seconds ? `${Math.min(seconds, longest).toFixed(1)} s` : 'Off'}
        onChange={(value) => clip && setFade(clip.id, kind, value)}
      />
    )
  }
  const half = Math.min(5, (clip?.duration ?? 0) / 2)
  return (
    <Menu label="Fade" disabled={!clip} trigger={<><Blend /><span>Fade</span></>}>
      {slider('Fade in', 'fadeIn', clip?.fadeIn ?? 0, half)}
      {slider('Fade out', 'fadeOut', clip?.fadeOut ?? 0, half)}
      {clip && isPixels(clip) && next && slider('Blend into the next clip', 'blend', clip.blend, Math.min(3, clip.duration, next.duration))}
    </Menu>
  )
}

function FramingMenu({ clip }: { clip?: PixelClip }) {
  const matches = (key: keyof typeof FRAMINGS) => {
    const f = FRAMINGS[key]
    return clip && clip.fit === f.fit && clip.scale === f.scale && clip.x === f.x && clip.y === f.y
  }
  const current = (['fit', 'fill', 'corner'] as const).find(matches) ?? null
  const names = { fit: 'Fit', fill: 'Fill', corner: 'Corner' }
  return (
    <Menu label="Crop and size" disabled={!clip} trigger={<><Scan /><span>{!clip || !current ? 'Crop' : names[current]}</span></>}>
      <Choice
        label="Framing"
        value={current}
        onChange={(value) => clip && reframe(clip, FRAMINGS[value], `framing-${value}`)}
        options={(['fit', 'fill', 'corner'] as const).map((value) => ({ value, label: names[value] }))}
      />
      <Slider
        label="Size" min={0.1} max={3} step={0.01} value={clip?.scale ?? 1}
        display={`${Math.round((clip?.scale ?? 1) * 100)}%`}
        onChange={(scale) => clip && update(clip.id, { scale }, 'scale')}
      />
      <div className="pair">
        <button type="button" className="wide" onClick={() => clip && update(clip.id, { turns: (clip.turns + (clip.flipped ? 3 : 1)) % 4 }, 'turn')}>
          <RotateCw />Rotate
        </button>
        <button
          type="button" className="wide" aria-pressed={clip?.flipped ?? false}
          onClick={() => clip && update(clip.id, { flipped: !clip.flipped }, 'flip')}
        >
          <FlipHorizontal2 />Flip
        </button>
      </div>
      <p>Drag the picture to choose what stays in frame.</p>
    </Menu>
  )
}

const TEXT_COLORS = { White: '#ffffff', Black: '#111111', Yellow: '#ffd84d', Red: '#ff5a4a', Blue: '#5ab1ff' }

function TextMenu({ clip }: { clip: TextClip }) {
  return (
    <Menu label="Edit text" trigger={<><Type /><span>Edit text</span></>}>
      <textarea
        aria-label="Text"
        rows={2}
        value={clip.text}
        autoFocus
        onFocus={(event) => event.target.select()}
        onChange={(event) => update(clip.id, { text: event.target.value }, 'text')}
      />
      <Slider
        label="Size" min={0.04} max={0.4} step={0.005} value={clip.size} display={`${Math.round(clip.size * 100)}%`}
        onChange={(size) => update(clip.id, { size }, 'size')}
      />
      <div className="swatches" role="group" aria-label="Colour">
        {Object.entries(TEXT_COLORS).map(([name, color]) => (
          <button
            key={color} type="button" title={name} aria-label={name} aria-pressed={clip.color === color}
            style={{ background: color }} onClick={() => update(clip.id, { color }, 'color')}
          />
        ))}
      </div>
      <Choice
        label="Background"
        value={clip.plate ? 'on' : 'off'}
        onChange={(value) => update(clip.id, { plate: value === 'on' }, 'plate')}
        options={[{ value: 'off', label: 'No background' }, { value: 'on', label: 'Background' }]}
      />
    </Menu>
  )
}
