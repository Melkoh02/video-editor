import { type Clip, fadeLevel, isActive, isPicture, type PictureClip, type PixelClip, type Source, type TextClip } from './timeline'

export type Size = { width: number; height: number }
export type Rect = Size & { x: number; y: number }

const FONT = '"Hanken Grotesk Variable", sans-serif'
const LINE_HEIGHT = 1.12

export const loadTextFont = () => document.fonts.load(`700 20px ${FONT}`).catch(() => [])

const centred = (width: number, height: number, clip: PictureClip, frame: Size): Rect => ({
  x: frame.width * (0.5 + clip.x) - width / 2,
  y: frame.height * (0.5 + clip.y) - height / 2,
  width,
  height,
})

/** The size a clip's picture is seen at, with quarter turns swapping its sides. */
function pixelRect(clip: PixelClip, file: Size, frame: Size): Rect {
  const source = clip.turns % 2 ? { width: file.height, height: file.width } : file
  const ratios = [frame.width / source.width, frame.height / source.height]
  const base = clip.fit === 'fit' ? Math.min(...ratios) : Math.max(...ratios)
  return centred(source.width * base * clip.scale, source.height * base * clip.scale, clip, frame)
}

const ruler = document.createElement('canvas').getContext('2d')!

/** Text shrinks rather than run past the sides, so a title survives a change of shape. */
function layOutText(clip: TextClip, frame: Size): { rect: Rect; size: number } {
  const wanted = clip.size * Math.min(frame.width, frame.height)
  const lines = clip.text.split('\n')
  ruler.font = `700 ${wanted}px ${FONT}`
  const textWidth = Math.max(wanted, ...lines.map((line) => ruler.measureText(line).width))
  const wantedWidth = textWidth + wanted * 0.6
  const shrink = Math.min(1, frame.width / wantedWidth)
  const size = wanted * shrink
  const height = lines.length * size * LINE_HEIGHT + size * 0.3
  return { rect: centred(wantedWidth * shrink, height, clip, frame), size }
}

/** Where a clip sits in the picture, in the same units as `frame`. */
export function clipRect(clip: PictureClip, sources: Record<string, Source>, frame: Size): Rect {
  return clip.kind === 'text' ? layOutText(clip, frame).rect : pixelRect(clip, sources[clip.sourceId], frame)
}

function drawText(ctx: CanvasRenderingContext2D, clip: TextClip, frame: Size) {
  const { rect, size } = layOutText(clip, frame)
  if (clip.plate) {
    ctx.fillStyle = clip.color === '#111111' ? '#ffffff' : '#111111'
    ctx.fillRect(rect.x, rect.y, rect.width, rect.height)
  }
  ctx.font = `700 ${size}px ${FONT}`
  ctx.fillStyle = clip.color
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  clip.text.split('\n').forEach((line, i) => {
    ctx.fillText(line, rect.x + rect.width / 2, rect.y + size * (0.15 + LINE_HEIGHT * (i + 0.54)))
  })
}

type FrameOf = (clip: PixelClip) => CanvasImageSource | undefined

function drawPixels(ctx: CanvasRenderingContext2D, clip: PixelClip, sources: Record<string, Source>, frame: Size, frameOf: FrameOf) {
  const image = frameOf(clip)
  if (!image) return
  const { x, y, width, height } = clipRect(clip, sources, frame)
  if (!clip.turns && !clip.flipped) {
    ctx.drawImage(image, x, y, width, height)
    return
  }
  const [across, down] = clip.turns % 2 ? [height, width] : [width, height]
  ctx.save()
  ctx.translate(x + width / 2, y + height / 2)
  if (clip.flipped) ctx.scale(-1, 1)
  ctx.rotate((clip.turns * Math.PI) / 2)
  ctx.drawImage(image, -across / 2, -down / 2, across, down)
  ctx.restore()
}

let mixing: CanvasRenderingContext2D | null = null

/** Somewhere to add two pictures together before they go over the layers below. */
function mixingCanvas({ canvas }: CanvasRenderingContext2D) {
  mixing ??= document.createElement('canvas').getContext('2d')!
  if (mixing.canvas.width !== canvas.width || mixing.canvas.height !== canvas.height) {
    mixing.canvas.width = canvas.width
    mixing.canvas.height = canvas.height
  }
  mixing.resetTransform()
  mixing.clearRect(0, 0, canvas.width, canvas.height)
  return mixing
}

/** Draw the whole picture at one moment, bottom layer first. Takes clips from `withBlends`. */
export function drawPicture(
  ctx: CanvasRenderingContext2D,
  clips: Clip[],
  sources: Record<string, Source>,
  time: number,
  frame: Size,
  frameOf: FrameOf,
) {
  ctx.fillStyle = '#000'
  ctx.fillRect(0, 0, frame.width, frame.height)
  const visible = clips.filter(isPicture).filter((c) => isActive(c, time)).sort((a, b) => a.track - b.track || a.start - b.start)
  for (let i = 0; i < visible.length; i++) {
    const clip = visible[i]
    const next = visible[i + 1]
    if (clip.kind !== 'text' && next?.track === clip.track && next.kind !== 'text') {
      // Adding the two, rather than laying one over the other, keeps the brightness even all the way.
      const mix = mixingCanvas(ctx)
      mix.setTransform(ctx.getTransform())
      mix.globalCompositeOperation = 'lighter'
      for (const part of [clip, next]) {
        mix.globalAlpha = fadeLevel(part, time)
        drawPixels(mix, part, sources, frame, frameOf)
      }
      ctx.globalAlpha = 1
      ctx.drawImage(mix.canvas, 0, 0, frame.width, frame.height)
      i++
      continue
    }
    ctx.globalAlpha = fadeLevel(clip, time)
    if (clip.kind === 'text') drawText(ctx, clip, frame)
    else drawPixels(ctx, clip, sources, frame, frameOf)
  }
  ctx.globalAlpha = 1
}
