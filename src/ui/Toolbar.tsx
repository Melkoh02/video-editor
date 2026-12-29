import { Copy, Gauge, Pause, Play, Plus, Scan, SquareSplitHorizontal, Trash2, Type, Volume2, VolumeX } from 'lucide-react'
import {
  addText, duplicate, remove, setSpeed, split, togglePlay, updateText, updateVideo, useEditor, useSelected,
} from '../editor/store'
import { pickFiles } from '../editor/project'
import { splitTarget, totalDuration, type TextClip, type VideoClip } from '../editor/timeline'
import { Choice, Slider } from './controls'
import { formatTime } from './format'
import { Menu } from './Menu'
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
  const video = clip?.kind === 'video' ? clip : undefined
  return (
    <div className="actions" data-selected={!!clip} role="toolbar" aria-label="Editing">
      <button type="button" className="tool adds" title="Add videos" onClick={pickFiles}>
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
      {clip?.kind === 'text' ? <TextMenu clip={clip} /> : (
        <>
          <SpeedMenu clip={video} />
          <VolumeMenu clip={video} />
          <FramingMenu clip={video} />
        </>
      )}
      <hr />
      <button type="button" className="tool" title="Duplicate (Ctrl+D)" aria-label="Duplicate" disabled={!clip} onClick={duplicate}>
        <Copy />
        <span className="small-only">Duplicate</span>
      </button>
      <button type="button" className="tool" title="Delete (Del)" aria-label="Delete" disabled={!clip} onClick={remove}>
        <Trash2 />
        <span className="small-only">Delete</span>
      </button>
    </div>
  )
}

type VideoMenu = { clip?: VideoClip }

function SpeedMenu({ clip }: VideoMenu) {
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

function VolumeMenu({ clip }: VideoMenu) {
  const silent = useEditor((s) => !!clip && !s.sources[clip.sourceId].hasSound)
  const volume = clip?.volume ?? 1
  const muted = clip?.muted ?? false
  const percent = `${Math.round(volume * 100)}%`
  const change = (value: Partial<VideoClip>, key: string) => clip && updateVideo(clip.id, value, key)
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
    </Menu>
  )
}

const FRAMINGS = {
  fit: { fit: 'fit', scale: 1, x: 0, y: 0 },
  fill: { fit: 'fill', scale: 1, x: 0, y: 0 },
  corner: { fit: 'fit', scale: 0.35, x: 0.3, y: -0.3 },
} as const

function FramingMenu({ clip }: VideoMenu) {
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
        onChange={(value) => clip && updateVideo(clip.id, FRAMINGS[value], `framing-${value}`)}
        options={(['fit', 'fill', 'corner'] as const).map((value) => ({ value, label: names[value] }))}
      />
      <Slider
        label="Size" min={0.1} max={3} step={0.01} value={clip?.scale ?? 1}
        display={`${Math.round((clip?.scale ?? 1) * 100)}%`}
        onChange={(scale) => clip && updateVideo(clip.id, { scale }, 'scale')}
      />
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
        onChange={(event) => updateText(clip.id, { text: event.target.value }, 'text')}
      />
      <Slider
        label="Size" min={0.04} max={0.4} step={0.005} value={clip.size} display={`${Math.round(clip.size * 100)}%`}
        onChange={(size) => updateText(clip.id, { size }, 'size')}
      />
      <div className="swatches" role="group" aria-label="Colour">
        {Object.entries(TEXT_COLORS).map(([name, color]) => (
          <button
            key={color} type="button" title={name} aria-label={name} aria-pressed={clip.color === color}
            style={{ background: color }} onClick={() => updateText(clip.id, { color }, 'color')}
          />
        ))}
      </div>
      <Choice
        label="Background"
        value={clip.plate ? 'on' : 'off'}
        onChange={(value) => updateText(clip.id, { plate: value === 'on' }, 'plate')}
        options={[{ value: 'off', label: 'No background' }, { value: 'on', label: 'Background' }]}
      />
    </Menu>
  )
}
