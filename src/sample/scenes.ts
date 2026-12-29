import type { Rect } from '../editor/picture'

/** Small moving drawings that stand in for footage. Each fills its own width x height. */
type Ctx = CanvasRenderingContext2D
type Scene = { width: number; height: number; draw: (ctx: Ctx, t: number) => void }

function fade(ctx: Ctx, y0: number, y1: number, top: string, bottom: string) {
  const gradient = ctx.createLinearGradient(0, y0, 0, y1)
  gradient.addColorStop(0, top)
  gradient.addColorStop(1, bottom)
  return gradient
}

function rect(ctx: Ctx, fill: string | CanvasGradient, x: number, y: number, w: number, h: number) {
  ctx.fillStyle = fill
  ctx.fillRect(x, y, w, h)
}

function disc(ctx: Ctx, fill: string, x: number, y: number, r: number) {
  ctx.fillStyle = fill
  ctx.beginPath()
  ctx.arc(x, y, r, 0, Math.PI * 2)
  ctx.fill()
}

function shape(ctx: Ctx, fill: string, points: number[][]) {
  ctx.fillStyle = fill
  ctx.beginPath()
  for (const [x, y] of points) ctx.lineTo(x, y)
  ctx.fill()
}

/** A rolling horizon, filled down to `floor`. */
function hills(ctx: Ctx, fill: string, base: number, size: number, shift: number, width: number, floor: number) {
  ctx.fillStyle = fill
  ctx.beginPath()
  ctx.moveTo(0, floor)
  for (let x = 0; x <= width; x += 4) {
    const u = (x + shift) / 60
    ctx.lineTo(x, base - size * (Math.sin(u) * 0.6 + Math.sin(u * 2.3 + 1) * 0.3))
  }
  ctx.lineTo(width, floor)
  ctx.fill()
}

const coast: Scene = {
  width: 320,
  height: 180,
  draw(ctx, t) {
    rect(ctx, fade(ctx, 0, 95, '#3f7fb5', '#f7d9b0'), 0, 0, 320, 95)
    disc(ctx, '#fff3d6', 232, 68, 13)
    shape(ctx, '#8fa3b5', [[0, 78], [34, 74], [70, 80], [104, 79], [134, 88], [156, 95], [0, 95]])
    shape(ctx, '#5f7f92', [[0, 86], [28, 84], [60, 90], [92, 95], [0, 95]])
    rect(ctx, fade(ctx, 95, 180, '#e2bd97', '#1f5f7d'), 0, 95, 320, 85)
    for (let i = 0; i < 46; i++) {
      const y = 98 + ((i * 29) % 74)
      const near = (y - 95) / 85
      const x = 232 + Math.sin(i * 12.9) * (16 + near * 170) + Math.sin(t * 1.4 + i) * 5
      rect(ctx, `rgba(255,240,212,${0.65 - near * 0.45})`, x, y, 7 + near * 20, 1 + near)
    }
    const boat = 92 + t * 3.2
    const bob = Math.sin(t * 1.8) * 0.9
    shape(ctx, '#fffaf0', [[boat, 72 + bob], [boat, 104 + bob], [boat + 19, 104 + bob]])
    shape(ctx, '#e5d5c2', [[boat - 2, 78 + bob], [boat - 2, 104 + bob], [boat - 13, 104 + bob]])
    shape(ctx, '#2b3d4a', [[boat - 16, 106 + bob], [boat + 21, 106 + bob], [boat + 14, 112 + bob], [boat - 10, 112 + bob]])
    shape(ctx, '#24434a', [[0, 128], [38, 134], [66, 152], [98, 162], [116, 180], [0, 180]])
    shape(ctx, '#3d6358', [[0, 128], [38, 134], [66, 152], [40, 149], [0, 141]])
  },
}

const train: Scene = {
  width: 320,
  height: 180,
  draw(ctx, t) {
    const view = (parallax: number) => t * parallax
    rect(ctx, fade(ctx, 0, 120, '#a9d3e6', '#f6ecc8'), 0, 0, 320, 180)
    hills(ctx, '#a3b9bb', 88, 22, view(8), 320, 180)
    hills(ctx, '#86a978', 108, 14, view(26) + 90, 320, 180)
    hills(ctx, '#d9b64f', 126, 7, view(60), 320, 180)
    for (let i = 0; i < 9; i++) {
      const x = ((((i * 61 - view(60)) % 420) + 420) % 420) - 40
      rect(ctx, '#5b4a35', x - 1, 118, 2.5, 16)
      disc(ctx, '#4d7a4c', x, 112, 10 + (i % 3) * 3)
    }
    rect(ctx, '#6f8f45', 0, 142, 320, 40)
    const pole = ((((-t * 210) % 640) + 640) % 640) - 60
    rect(ctx, '#4a4038', pole, 0, 7, 180)
    // The window frame, lit from the right.
    rect(ctx, '#39434c', 0, 0, 320, 13)
    rect(ctx, '#39434c', 0, 0, 20, 180)
    rect(ctx, '#2f3840', 0, 157, 320, 23)
    rect(ctx, '#72808a', 20, 155, 300, 3)
    rect(ctx, '#5b6871', 18, 13, 3, 143)
    rect(ctx, '#39434c', 252, 0, 16, 180)
    rect(ctx, '#72808a', 250, 13, 2.5, 143)
  },
}

const night: Scene = {
  width: 320,
  height: 180,
  draw(ctx, t) {
    rect(ctx, fade(ctx, 0, 115, '#1b1d3a', '#a5506a'), 0, 0, 320, 115)
    const towers = [[0, 34, 50], [46, 58, 38], [80, 20, 40], [204, 40, 38], [238, 14, 46], [280, 50, 44]]
    towers.forEach(([x, y, w], n) => {
      rect(ctx, n % 2 ? '#23213f' : '#2d2a4c', x, y, w, 100)
      for (let k = 0; k < 40; k++) {
        const wx = x + 5 + (k % 4) * ((w - 8) / 4)
        const wy = y + 7 + Math.floor(k / 4) * 9
        const lit = (k * 7 + n * 5) % 11 < 5
        if (lit && wy < 110) rect(ctx, k % 3 ? '#ffd58a' : '#ff9d76', wx, wy, 4, 4.5)
      }
    })
    shape(ctx, '#2a2636', [[126, 112], [198, 112], [320, 180], [0, 180]])
    shape(ctx, '#3b3348', [[126, 112], [0, 112], [0, 180]])
    shape(ctx, '#3b3348', [[198, 112], [320, 112], [320, 180]])
    for (let i = 0; i < 7; i++) {
      const p = ((i / 7 + t * 0.16) % 1) ** 2.2
      const y = 114 + p * 74
      const spread = 3 + p * 22
      const x = 152 - p * 78
      disc(ctx, `rgba(255,236,196,${0.35 + p * 0.5})`, x - spread, y, 1.4 + p * 8)
      disc(ctx, `rgba(255,236,196,${0.35 + p * 0.5})`, x + spread, y, 1.4 + p * 8)
      const q = 1 - ((i / 7 + t * 0.11) % 1)
      const away = q ** 2.2
      const tail = 172 + away * 78
      const gap = 3 + away * 20
      disc(ctx, `rgba(255,74,74,${0.4 + away * 0.5})`, tail - gap, 114 + away * 74, 1.2 + away * 6)
      disc(ctx, `rgba(255,74,74,${0.4 + away * 0.5})`, tail + gap, 114 + away * 74, 1.2 + away * 6)
    }
  },
}

const balloon: Scene = {
  width: 180,
  height: 320,
  draw(ctx, t) {
    rect(ctx, fade(ctx, 0, 320, '#4a9fc4', '#fbe6c6'), 0, 0, 180, 320)
    const small = 118 - t * 3
    disc(ctx, '#d9694f', 38, small, 11)
    shape(ctx, '#d9694f', [[28, small + 5], [48, small + 5], [40, small + 17], [36, small + 17]])
    hills(ctx, '#7fa6a0', 262, 16, 30, 180, 320)
    hills(ctx, '#4f7f6b', 288, 12, 120, 180, 320)
    const y = 168 - t * 4.5
    const x = 104 + Math.sin(t * 0.7) * 5
    ctx.save()
    ctx.beginPath()
    ctx.arc(x, y, 46, Math.PI * 0.86, Math.PI * 0.14)
    ctx.quadraticCurveTo(x + 32, y + 48, x + 10, y + 62)
    ctx.lineTo(x - 10, y + 62)
    ctx.quadraticCurveTo(x - 32, y + 48, x - 42, y + 20)
    ctx.clip()
    const stripes = ['#e2574a', '#f7e8d0', '#f0b03f', '#f7e8d0', '#e2574a']
    stripes.forEach((color, i) => rect(ctx, color, x - 46 + i * 18.4, y - 50, 19, 120))
    disc(ctx, 'rgba(60,20,60,.16)', x - 34, y + 12, 44)
    ctx.restore()
    ctx.strokeStyle = '#5b4632'
    ctx.lineWidth = 1
    ctx.strokeRect(x - 8, y + 62, 16, 12)
    rect(ctx, '#8a5f38', x - 9, y + 73, 18, 13)
  },
}

const scenes: Record<string, Scene> = { coast, train, night, balloon }

export function drawScene(ctx: Ctx, id: string, seconds: number, into: Rect) {
  const scene = scenes[id]
  ctx.save()
  ctx.beginPath()
  ctx.rect(into.x, into.y, into.width, into.height)
  ctx.clip()
  ctx.translate(into.x, into.y)
  ctx.scale(into.width / scene.width, into.height / scene.height)
  scene.draw(ctx, seconds)
  ctx.restore()
}

/** Loudness from 0 to 1, shaped like speech: bursts with pauses between them. */
export function loudness(id: string, seconds: number): number {
  const seed = id.charCodeAt(0)
  const burst = Math.max(0.12, Math.sin(seconds * 1.7 + seed) * 0.6 + Math.sin(seconds * 0.6 + seed * 2) * 0.5)
  const grain = Math.abs(Math.sin(seconds * 91.7 + seed) * Math.sin(seconds * 37.3))
  return Math.min(1, burst * (0.35 + grain * 0.65))
}
