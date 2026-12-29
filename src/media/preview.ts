import { pause, useEditor } from '../editor/store'
import { endOf, isActive, isPlayed, totalDuration, visibleTime, withBlends, type Clip, type PixelClip, type PlayedClip, type VideoClip } from '../editor/timeline'
import { hasDucking } from '../editor/ducking'
import { duckingOf, thumbAt } from './analysis'
import { clipSound, frameSink, mediaOf, sourceTime } from './library'
import { RATE } from './sound'

/** Shows the frame at the playhead, and plays picture and sound against one clock. */

const PREVIEW_SIZE = 1280
/** How far ahead of the playhead sound is decoded, in seconds. */
const SOUND_AHEAD = 1

const frames = new Map<string, CanvasImageSource>()
const listeners = new Set<() => void>()

/** The picture to draw for a clip: its decoded frame, or a thumbnail until that arrives. */
export const previewFrame = (clip: PixelClip, time: number) =>
  clip.kind === 'image' ? mediaOf(clip.sourceId)?.image ?? undefined : frames.get(clip.id) ?? thumbAt(clip.sourceId, sourceTime(clip, time))

export function onFrame(listener: () => void) {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

function show(clipId: string, frame: CanvasImageSource) {
  frames.set(clipId, frame)
  listeners.forEach((listener) => listener())
}

const videosOf = (clips: Clip[]) => clips.filter((c): c is VideoClip => c.kind === 'video')
const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

// Paused: decode the frame under the playhead, skipping any the playhead has already left.

const shown = new Map<string, string>()
let looking = false
let lookAgain = false

async function showStill() {
  lookAgain = true
  if (looking) return
  looking = true
  while (lookAgain) {
    lookAgain = false
    const { clips: timeline, sources, time: playhead, playing } = useEditor.getState()
    if (playing) break
    const clips = withBlends(timeline)
    const time = visibleTime(clips, playhead)
    const ids = new Set(clips.map((c) => c.id))
    for (const id of frames.keys()) if (!ids.has(id)) forget(id)
    await Promise.all(
      videosOf(clips).filter((c) => isActive(c, time)).map(async (clip) => {
        const media = mediaOf(clip.sourceId)
        if (!media) return
        const seconds = sourceTime(clip, time)
        const key = `${clip.sourceId}:${seconds.toFixed(3)}`
        if (shown.get(clip.id) === key) return
        try {
          const frame = await frameSink(media, sources[clip.sourceId], PREVIEW_SIZE).getCanvas(media.origin + seconds)
          if (!frame || useEditor.getState().playing) return
          shown.set(clip.id, key)
          show(clip.id, frame.canvas)
        } catch (error) {
          console.warn('Could not show a frame', error)
        }
      }),
    )
  }
  looking = false
}

function forget(id: string) {
  frames.delete(id)
  shown.delete(id)
}

// Playing.

let context: AudioContext | null = null
type Playback = { stop: () => void; setVolumes: (clips: Clip[]) => void }
let playback: Playback | null = null
let ticking = false

const loudnessOf = (clip: PlayedClip) => (clip.muted ? 0 : clip.volume)

function play(): Playback {
  const { clips: timeline, sources, time: from } = useEditor.getState()
  const clips = withBlends(timeline)
  const played = clips.filter(isPlayed).filter((c) => endOf(c) > from && mediaOf(c.sourceId))
  const end = totalDuration(clips)
  context ??= new AudioContext({ sampleRate: RATE, latencyHint: 'balanced' })
  const audio = context
  let stopped = false
  let startedAt: number | null = null
  let clock = () => 0
  /** Seconds between scheduling a sound and hearing it. The picture waits for it. */
  let latency = () => 0

  const now = () => (startedAt === null ? from : from + Math.max(0, clock() - latency() - startedAt))
  const waitUntil = async (time: number) => {
    while (!stopped && now() < time) await sleep(startedAt === null ? 10 : Math.min(200, (time - now()) * 1000))
  }

  const ducking = duckingOf(timeline)
  const gains = new Map<string, GainNode>()
  const nodes = new Set<AudioBufferSourceNode>()

  const playSound = async (clip: PlayedClip, ready: () => void) => {
    const media = mediaOf(clip.sourceId)!
    if (!media.audio) return
    const gain = new GainNode(audio, { gain: loudnessOf(clip) })
    gain.connect(audio.destination)
    gains.set(clip.id, gain)
    await waitUntil(clip.start - SOUND_AHEAD)
    let time = Math.max(from, clip.start)
    for await (const [left, right] of clipSound(clip, media, time, ducking)) {
      if (stopped) return
      ready()
      while (!stopped && startedAt === null) await sleep(5)
      if (stopped) return
      const buffer = new AudioBuffer({ length: left.length, numberOfChannels: 2, sampleRate: RATE })
      buffer.copyToChannel(left as Float32Array<ArrayBuffer>, 0)
      buffer.copyToChannel(right as Float32Array<ArrayBuffer>, 1)
      if (audio.state === 'running') {
        const due = startedAt! + time - from
        const late = Math.max(0, audio.currentTime - due)
        if (late < buffer.duration) {
          const node = new AudioBufferSourceNode(audio, { buffer })
          node.connect(gain)
          node.start(Math.max(due, audio.currentTime), late)
          nodes.add(node)
          node.onended = () => nodes.delete(node)
        }
      }
      time += buffer.duration
      await waitUntil(time - SOUND_AHEAD)
    }
  }

  const playPicture = async (clip: PlayedClip, ready: () => void) => {
    if (clip.kind !== 'video') return
    const media = mediaOf(clip.sourceId)!
    await waitUntil(clip.start - 0.7)
    if (stopped) return
    const first = media.origin + sourceTime(clip, Math.max(from, clip.start))
    const last = media.origin + clip.offset + clip.duration * clip.speed
    const sink = frameSink(media, sources[clip.sourceId], PREVIEW_SIZE, 3)
    for await (const frame of sink.canvases(first, last)) {
      ready()
      await waitUntil(clip.start + (frame.timestamp - media.origin - clip.offset) / clip.speed)
      if (stopped) return
      show(clip.id, frame.canvas)
    }
  }

  // Start the clock once everything under the playhead has something to show.
  const waits: Promise<unknown>[] = []
  for (const clip of played) {
    for (const part of [playSound, playPicture]) {
      const run = new Promise<void>((ready) => {
        part(clip, ready)
          .catch((error) => console.warn('Playback problem', error))
          .finally(ready)
      })
      if (isActive(clip, from)) waits.push(run)
    }
  }
  waits.push(audio.resume().catch(() => {}))
  Promise.race([Promise.all(waits), sleep(1500)]).then(() => {
    if (stopped) return
    // Without an audio device the context never runs; the picture still plays.
    if (audio.state === 'running') {
      clock = () => audio.currentTime
      latency = () => audio.outputLatency || 0
    } else clock = () => performance.now() / 1000
    startedAt = clock() + 0.03
    requestAnimationFrame(tick)
  })

  function tick() {
    if (stopped) return
    const time = now()
    ticking = true
    useEditor.setState(time >= end ? { time: end, playing: false } : { time })
    ticking = false
    requestAnimationFrame(tick)
  }

  return {
    stop() {
      stopped = true
      for (const node of nodes) node.stop()
      for (const gain of gains.values()) gain.disconnect()
      shown.clear()
    },
    setVolumes(current) {
      for (const clip of current.filter(isPlayed)) gains.get(clip.id)?.gain.setTargetAtTime(loudnessOf(clip), audio.currentTime, 0.02)
    },
  }
}

/** Everything that decides what is decoded when. Volume and framing are applied live instead. */
const scheduleOf = (clips: Clip[]) => {
  // Lowered music depends on how loud everything else is.
  const ducking = hasDucking(clips)
  return   withBlends(clips).map((c) => (isPlayed(c) ? [c.id, c.start, c.duration, c.offset, c.speed, c.fadeIn, c.fadeOut, c.kind === 'audio' && c.duck, ducking && loudnessOf(c)].join() : `${endOf(c)}`)).join('|')
}

/** Connect the preview to the editor's state. Returns a function that disconnects it. */
export function startPreview() {
  let restart: ReturnType<typeof setTimeout> | undefined
  const stop = () => {
    clearTimeout(restart)
    playback?.stop()
    playback = null
  }
  const unsubscribe = useEditor.subscribe((state, previous) => {
    if (state.playing !== previous.playing) {
      stop()
      if (state.playing) playback = play()
      else showStill()
      return
    }
    if (!state.playing) {
      if (state.time !== previous.time || state.clips !== previous.clips) showStill()
      return
    }
    const jumped = state.time !== previous.time && !ticking
    if (state.clips !== previous.clips) playback?.setVolumes(state.clips)
    if (jumped || (state.clips !== previous.clips && scheduleOf(state.clips) !== scheduleOf(previous.clips))) {
      stop()
      restart = setTimeout(() => (playback = play()), 80)
    }
  })
  const pauseWhenHidden = () => document.hidden && pause()
  document.addEventListener('visibilitychange', pauseWhenHidden)
  showStill()
  return () => {
    document.removeEventListener('visibilitychange', pauseWhenHidden)
    stop()
    unsubscribe()
  }
}
