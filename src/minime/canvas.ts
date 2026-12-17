import {
  Metrics,
  Point,
  Pose,
  SmokeState,
  ViewState,
  clamp,
  pt,
  radians,
  rectMid,
} from './types'

type PathFn = (ctx: CanvasRenderingContext2D) => void

export interface RgbColor {
  r: number
  g: number
  b: number
  a: number
}

const rgb = (r: number, g: number, b: number): RgbColor => ({ r, g, b, a: 1 })
const gray = (white: number, a: number): RgbColor => {
  const v = Math.round(white * 255)
  return { r: v, g: v, b: v, a }
}
const cssColor = (c: RgbColor): string =>
  c.a >= 1
    ? `rgb(${c.r}, ${c.g}, ${c.b})`
    : `rgba(${c.r}, ${c.g}, ${c.b}, ${c.a.toFixed(3)})`

const ink = rgb(24, 20, 24)
const skin = rgb(113, 98, 88)
const eyelid = rgb(95, 81, 72)
const hair = rgb(26, 24, 30)
const hairHi = rgb(72, 68, 82)
const shirt = rgb(182, 206, 242)
const shirtHi = rgb(214, 229, 252)
const shirtStripe = rgb(146, 178, 224)
const jeans = rgb(46, 60, 88)
const shoe = rgb(244, 244, 240)
const plastic = rgb(236, 234, 218)
const white = gray(1, 1)

const wormStride = 17.0
const stepLength = 6.0

const codeColors: RgbColor[] = [
  rgb(120, 200, 255),
  rgb(255, 190, 90),
  rgb(150, 230, 150),
  rgb(240, 140, 190),
]
const codeIndents = [0, 2, 4, 4, 2, 0, 2]
const codeLengths = [12, 16, 9, 14, 7, 18, 11, 15]

const hairPuffs: [number, number, number, number][] = [
  [-11.5, -17.5, 11.5, 10.5],
  [-5, -21.5, 14, 12],
  [4.5, -22, 15, 12.5],
  [12, -17.5, 11.5, 10.5],
  [0, -15, 25, 15],
  [-13, -12, 8, 9],
  [11.5, -12, 8, 9],
]

// Soft rounded curl waves along the crown (no spiky triangles).
const hairCurls: [number, number, number, number][] = [
  [-14.5, -20.5, 7, 6.5],
  [-8.5, -24.5, 8.5, 7],
  [-1, -26, 9, 7],
  [7, -25.5, 9, 7],
  [14, -21.5, 7.5, 6.5],
]

export const rocketArt = [
  '.................rrrr..........',
  '...rrwwwwrrrwwwwwwrrrr.........',
  '.rrrrwwwrcbbrwwwwwwwwwnn.......',
  'rrrrrwwwrbbbrwrrrrwwwwnn.......',
  '.rrrrwwwrbbbrnnnnwwwwwnn.......',
  '...rrwwwwrrrwwwwwrrrrr.........',
  '................rrrrrr.........',
]

export const flameBig = [
  '',
  '',
  '........................oooo...',
  '........................yyyoooo',
  '........................oooo...',
]

export const flameSmall = [
  '',
  '',
  '........................ooo....',
  '........................yyyyoo.',
  '........................ooo....',
]

const palette: Record<string, RgbColor> = {
  w: rgb(245, 240, 230),
  r: rgb(214, 84, 60),
  n: rgb(165, 165, 175),
  b: rgb(150, 200, 235),
  c: rgb(230, 245, 255),
  o: rgb(245, 140, 50),
  y: rgb(255, 220, 80),
}

function ovalPath(cx: number, cy: number, w: number, h: number): PathFn {
  return (ctx) => {
    ctx.moveTo(cx + w / 2, cy)
    ctx.ellipse(cx, cy, w / 2, h / 2, 0, 0, Math.PI * 2)
  }
}

function rectPath(x: number, y: number, w: number, h: number): PathFn {
  return (ctx) => {
    ctx.rect(x, y, w, h)
  }
}

function roundRectPath(
  x: number,
  y: number,
  w: number,
  h: number,
  radius: number,
): PathFn {
  const r = Math.min(radius, w / 2, h / 2)
  return (ctx) => {
    ctx.moveTo(x + r, y)
    ctx.arcTo(x + w, y, x + w, y + h, r)
    ctx.arcTo(x + w, y + h, x, y + h, r)
    ctx.arcTo(x, y + h, x, y, r)
    ctx.arcTo(x, y, x + w, y, r)
    ctx.closePath()
  }
}

function polyPath(...points: Point[]): PathFn {
  return (ctx) => {
    if (points.length === 0) return
    ctx.moveTo(points[0].x, points[0].y)
    for (let i = 1; i < points.length; i++) {
      ctx.lineTo(points[i].x, points[i].y)
    }
    ctx.closePath()
  }
}

function linePath(...points: Point[]): PathFn {
  return (ctx) => {
    if (points.length === 0) return
    ctx.moveTo(points[0].x, points[0].y)
    for (let i = 1; i < points.length; i++) {
      ctx.lineTo(points[i].x, points[i].y)
    }
  }
}

function curvePath(a: Point, b: Point, c2: Point, d: Point): PathFn {
  return (ctx) => {
    ctx.moveTo(a.x, a.y)
    ctx.bezierCurveTo(b.x, b.y, c2.x, c2.y, d.x, d.y)
  }
}

const facePath: PathFn = (ctx) => {
  ctx.moveTo(-14, -6)
  ctx.bezierCurveTo(-15, 8, -10, 17, -1.5, 17)
  ctx.bezierCurveTo(7, 17, 13, 8, 12, -6)
  ctx.bezierCurveTo(10, -19, -12, -19, -14, -6)
  ctx.closePath()
}

class Canvas2D {
  ctx: CanvasRenderingContext2D
  private glowCanvas: HTMLCanvasElement | null = null
  private dpr: number

  constructor(ctx: CanvasRenderingContext2D, dpr: number) {
    this.ctx = ctx
    this.dpr = dpr
  }

  fill(path: PathFn, col: RgbColor): void {
    this.ctx.beginPath()
    path(this.ctx)
    this.ctx.fillStyle = cssColor(col)
    this.ctx.fill()
  }

  fillEvenOdd(path: PathFn, col: RgbColor): void {
    this.ctx.beginPath()
    path(this.ctx)
    this.ctx.fillStyle = cssColor(col)
    this.ctx.fill('evenodd')
  }

  outline(path: PathFn, col: RgbColor, width: number): void {
    this.ctx.beginPath()
    path(this.ctx)
    this.ctx.strokeStyle = cssColor(col)
    this.ctx.lineWidth = width
    this.ctx.lineCap = 'round'
    this.ctx.lineJoin = 'round'
    this.ctx.stroke()
  }

  clip(path: PathFn): void {
    this.ctx.beginPath()
    path(this.ctx)
    this.ctx.clip()
  }

  paint(path: PathFn, col: RgbColor, width: number): void {
    this.fill(path, col)
    if (width > 0) {
      this.outline(path, ink, width)
    }
  }

  limb(path: PathFn, col: RgbColor, width: number): void {
    this.outline(path, ink, width + 2.8)
    this.outline(path, col, width)
  }

  saved(body: () => void): void {
    this.ctx.save()
    body()
    this.ctx.restore()
  }

  translate(x: number, y: number): void {
    this.ctx.translate(x, y)
  }

  scale(x: number, y: number): void {
    this.ctx.scale(x, y)
  }

  rotate(deg: number): void {
    this.ctx.rotate(radians(deg))
  }

  glowing(blur: number, body: () => void): void {
    const main = this.ctx
    const w = main.canvas.width
    const h = main.canvas.height
    if (w === 0 || h === 0) return

    if (!this.glowCanvas) {
      this.glowCanvas = document.createElement('canvas')
    }
    if (this.glowCanvas.width !== w || this.glowCanvas.height !== h) {
      this.glowCanvas.width = w
      this.glowCanvas.height = h
    }
    const gctx = this.glowCanvas.getContext('2d')
    if (!gctx) {
      body()
      return
    }

    const transform = main.getTransform()
    gctx.setTransform(1, 0, 0, 1, 0, 0)
    gctx.clearRect(0, 0, w, h)
    gctx.setTransform(transform)

    this.ctx = gctx
    body()
    this.ctx = main

    main.save()
    main.setTransform(1, 0, 0, 1, 0, 0)
    main.shadowColor = 'rgba(255, 255, 255, 0.95)'
    main.shadowBlur = blur * this.dpr
    main.shadowOffsetX = 0
    main.shadowOffsetY = 0
    main.drawImage(this.glowCanvas, 0, 0)
    main.restore()
  }
}

export class PetRenderer {
  private drawer: Canvas2D | null = null

  drawView(
    ctx: CanvasRenderingContext2D,
    dpr: number,
    v: ViewState,
    m: Metrics,
    options?: { drawBubble?: boolean },
  ): void {
    if (!this.drawer) {
      this.drawer = new Canvas2D(ctx, dpr)
    } else {
      this.drawer.ctx = ctx
    }
    const c = this.drawer

    ctx.save()
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    ctx.clearRect(0, 0, m.petW, m.petH)

    c.saved(() => {
      c.translate(0, v.dropBy)
      if (v.squash !== 1) {
        c.translate(m.petBox.x + m.petBox.w / 2, m.petBox.y + m.petBox.h)
        c.scale(1 + (1 - v.squash) * 0.6, v.squash)
        c.translate(-(m.petBox.x + m.petBox.w / 2), -(m.petBox.y + m.petBox.h))
      }
      if (v.rotation !== 0) {
        this.turn(c, v, m)
      }
      if (v.actorBehind) {
        this.drawActor(c, v, m)
      }
      this.drawSprites(c, v, m)
      if (!v.actorBehind) {
        this.drawActor(c, v, m)
      }
    })

    if (options?.drawBubble && v.bubble) {
      this.drawBubble(ctx, v.bubble, v.bubbleY, m.petW)
    }

    ctx.restore()
  }

  private drawBubble(
    ctx: CanvasRenderingContext2D,
    text: string,
    y: number,
    width: number,
  ): void {
    ctx.save()
    ctx.font = '700 13px "Inter", system-ui, -apple-system, sans-serif'
    const textMetrics = ctx.measureText(text)
    const padX = 8
    const boxW = textMetrics.width + padX * 2
    const boxH = 24
    const boxX = clamp((width - boxW) / 2, 4, Math.max(4, width - boxW - 4))
    const boxY = clamp(y, 4, 180)

    ctx.beginPath()
    roundRectPath(boxX, boxY, boxW, boxH, 7)(ctx)
    ctx.fillStyle = 'rgba(20, 24, 24, 0.9)'
    ctx.fill()
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.16)'
    ctx.lineWidth = 1
    ctx.stroke()

    ctx.fillStyle = '#ffffff'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText(text, boxX + boxW / 2, boxY + boxH / 2 + 0.5)
    ctx.restore()
  }

  private turn(c: Canvas2D, v: ViewState, m: Metrics): void {
    const from = rectMid(m.petBox)
    const a = radians(v.rotation)
    let to: Point = {
      x: from.x,
      y:
        from.y +
        (m.petH - m.petBox.w / 2 - from.y) * Math.abs(Math.sin(a)) -
        m.ceilingLift * Math.max(0, -Math.cos(a)),
    }
    let pivotFrom = from
    if (v.pivot) {
      pivotFrom = v.pivot
      to = v.pivot
    }
    c.translate(to.x, to.y)
    c.rotate(v.rotation)
    c.translate(-pivotFrom.x, -pivotFrom.y)
  }

  private drawActor(c: Canvas2D, v: ViewState, m: Metrics): void {
    c.saved(() => {
      if (v.mirrored) {
        c.translate(m.petW, 0)
        c.scale(-1, 1)
      }
      c.translate(v.actorAt.x, v.actorAt.y)
      c.scale(m.K, m.K)
      this.drawFigure(c, v.pose)
    })
  }

  private drawSprites(c: Canvas2D, v: ViewState, m: Metrics): void {
    if (v.sprites.length === 0) return
    c.saved(() => {
      if (v.mirrored) {
        c.translate(m.petW, 0)
        c.scale(-1, 1)
      }
      for (const art of v.sprites) {
        for (let y = 0; y < art.length; y++) {
          const row = art[y]
          for (let x = 0; x < row.length; x++) {
            const col = palette[row[x]]
            if (col) {
              c.fill(
                rectPath((m.rocketX + x) * m.S, (m.rocketY + y) * m.S, m.S, m.S),
                col,
              )
            }
          }
        }
      }
    })
  }

  private drawFigure(c: Canvas2D, p: Pose): void {
    c.glowing(4, () => this.drawBody(c, p))
  }

  private drawBody(c: Canvas2D, p: Pose): void {
    if (p.worm !== null) {
      this.drawLying(c, p, p.worm)
      return
    }
    if (p.pull !== null) {
      this.drawHanging(c, p, p.pull)
      return
    }
    if (p.rotor !== null) {
      this.drawFan(c, p.rotor)
    }
    const y = -p.bob
    if (p.seated) {
      this.drawChairAndLegs(c, p)
    } else if (p.walk !== null) {
      const legs: [number, number][] = [
        [31.5, p.walk + Math.PI],
        [28.5, p.walk],
      ]
      for (const [hip, a] of legs) {
        const lift = Math.max(0, -Math.sin(a))
        const foot = pt(hip + stepLength * Math.cos(a), 52.3 - 4 * lift)
        const knee = pt(
          (hip + foot.x) / 2 - 1.5 * lift,
          49 + y * 0.5 - 1.5 * lift,
        )
        c.limb(linePath(pt(hip, 46 + y), knee, foot), jeans, 4.6)
        this.drawShoe(c, foot)
      }
    } else {
      const legs: [number, number][] = [
        [26, p.kick],
        [33.5, -p.kick],
      ]
      for (const [x, k] of legs) {
        const foot = pt(x + 3 * k, 52.3 - 2.5 * Math.max(k, 0) + Math.min(y, 0))
        c.limb(linePath(pt(x, 46 + y), foot), jeans, 4.6)
        this.drawShoe(c, foot)
      }
    }

    if (p.desk !== 'none') {
      this.drawDesk(c, p.desk, p.time)
    }

    const f = 2.2 * p.flap
    const shirtBody = polyPath(
      pt(22, 36 + y),
      pt(26, 34.5 + y),
      pt(34, 34.5 + y),
      pt(37.5, 36 + y),
      pt(39 + Math.abs(f), 48.5 + y - Math.abs(f) * 0.35),
      pt(20.5 - Math.max(f, 0), 48.5 + y),
    )
    c.fill(shirtBody, shirt)
    c.saved(() => {
      c.clip(shirtBody)
      for (let sx = 21.5; sx <= 39; sx += 2.6) {
        c.outline(
          linePath(pt(sx, 34 + y), pt(sx, 49.5 + y)),
          shirtStripe,
          0.65,
        )
      }
    })
    c.outline(shirtBody, ink, 1.35)

    // Open V-collar showing skin, button placket, and chest pocket.
    c.paint(
      polyPath(pt(26.8, 34.5 + y), pt(32.5, 34.5 + y), pt(29.5, 39.6 + y)),
      skin,
      0.8,
    )
    c.outline(
      linePath(pt(29.5, 39.6 + y), pt(29.5, 48.3 + y)),
      shirtStripe,
      0.85,
    )
    c.fill(ovalPath(29.5, 42 + y, 1.2, 1.2), white)
    c.fill(ovalPath(29.5, 45.6 + y, 1.2, 1.2), white)
    c.outline(
      roundRectPath(32.2, 40.3 + y, 4.3, 4.8, 0.7),
      shirtStripe,
      0.8,
    )

    const shoulder = 39.5 + y
    const arms: [number, number, number][] = [
      [36.5, 1, p.armR],
      [23, -1, p.armL],
    ]
    for (const [x, side, deg] of arms) {
      const a = radians(deg)
      const hand = pt(x + side * 10 * Math.cos(a), shoulder + 10 * Math.sin(a))
      c.limb(linePath(pt(x, shoulder), hand), shirt, 3.8)
      c.paint(ovalPath(hand.x, hand.y, 4.8, 4.8), skin, 1.2)
      if (side < 0 && p.prop === 'chai') {
        this.drawChai(c, hand.x - 2.5, hand.y, p.time)
      }
    }
    if (p.seated) {
      c.limb(linePath(pt(30, 41.5), pt(42, 40.5)), plastic, 2)
    }
    if (p.prop === 'laptop') {
      c.paint(
        polyPath(pt(11, 42), pt(13, 42), pt(8.5, 31), pt(6.5, 31)),
        rgb(196, 200, 210),
        1.2,
      )
      c.paint(roundRectPath(11, 40.5, 13, 2.4, 1), rgb(210, 214, 222), 1.2)
      c.fill(ovalPath(12.4, 36, 1.6, 1.6), rgb(120, 240, 200))
    }

    c.paint(
      polyPath(pt(24.8, 34.4 + y), pt(29.3, 38.2 + y), pt(25.2, 40.6 + y), pt(22, 36.6 + y)),
      shirtHi,
      1,
    )
    c.paint(
      polyPath(pt(34.2, 34.4 + y), pt(29.8, 38.2 + y), pt(34.2, 40.6 + y), pt(37.6, 36.6 + y)),
      shirtHi,
      1,
    )
    this.drawHead(c, p, 30, 22 + y, 0.94)
  }

  private drawShoe(c: Canvas2D, foot: Point): void {
    c.paint(roundRectPath(foot.x - 5.5, foot.y - 1.3, 9, 4.6, 2.3), shoe, 1.2)
  }

  private drawChairAndLegs(c: Canvas2D, p: Pose): void {
    c.limb(linePath(pt(41, 45), pt(44, 54.5)), plastic, 2.4)
    c.limb(linePath(pt(24, 45), pt(22, 54.5)), plastic, 2.4)
    c.paint(
      polyPath(pt(37, 46), pt(42, 46), pt(48, 24), pt(42, 23)),
      plastic,
      1.5,
    )
    c.outline(linePath(pt(41.5, 42), pt(45, 27)), rgb(190, 188, 172), 1)
    c.paint(roundRectPath(21, 43.5, 22, 4, 1.8), plastic, 1.5)
    c.limb(linePath(pt(29, 43), pt(17, 43.5)), jeans, 5)
    c.limb(linePath(pt(17, 44), pt(15 - 2 * p.kick, 51.5)), jeans, 4.5)
    c.paint(roundRectPath(8.5 - 2 * p.kick, 50.5, 9.5, 4.8, 2.3), shoe, 1.2)
  }

  private drawFan(c: Canvas2D, angle: number): void {
    c.limb(
      curvePath(pt(45, 25), pt(52, -4), pt(44, -15), pt(30, -14)),
      rgb(150, 150, 160),
      1.8,
    )
    for (let k = 0; k < 3; k++) {
      const a = angle + k * 2.094
      const x = 38 * Math.cos(a)
      const dy = 3 * Math.sin(a)
      c.paint(
        polyPath(
          pt(30, -16),
          pt(30 + x, -18.5 + dy),
          pt(30 + x, -14.5 + dy),
          pt(30, -14),
        ),
        rgb(176, 124, 78),
        1,
      )
    }
    c.paint(ovalPath(30, -14, 8, 6), rgb(240, 196, 90), 1.2)
  }

  private drawHanging(c: Canvas2D, p: Pose, pull: number): void {
    c.paint(
      (ctx) => {
        ctx.moveTo(27, -9)
        ctx.bezierCurveTo(28, 0, 26, pull - 4, 15, 6 + pull)
        ctx.lineTo(45, 6 + pull)
        ctx.bezierCurveTo(34, pull - 4, 32, 0, 33, -9)
        ctx.closePath()
      },
      hair,
      1.5,
    )
    c.outline(
      curvePath(pt(29, -5), pt(29.5, 0), pt(28.5, pull - 3), pt(25, pull)),
      hairHi,
      1.2,
    )
    const bodyPose: Pose = { ...p, pull: null }
    c.saved(() => {
      c.translate(0, pull)
      this.drawBody(c, bodyPose)
    })
  }

  private drawLying(c: Canvas2D, p: Pose, h: number): void {
    const footX = 54 - wormStride * h
    const a = pt(22, 48)
    const b = pt(28, 48 - 27 * h)
    const d = pt(footX - 4 + 5 * h, 48 - 34 * h)
    const e = pt(footX, 49)
    const mid = (p1: Point, q1: Point): Point =>
      pt(p1.x + (q1.x - p1.x) * 0.45, p1.y + (q1.y - p1.y) * 0.45)
    const ab = mid(a, b)
    const bd = mid(b, d)
    const de = mid(d, e)
    const abd = mid(ab, bd)
    const m = mid(abd, mid(bd, de))
    c.limb(curvePath(a, b, d, e), jeans, 10)
    c.outline(curvePath(a, ab, abd, m), shirt, 10)
    c.paint(roundRectPath(footX - 3, 47.5, 8.5, 7.5, 3.5), shoe, 1.5)
    c.paint(
      polyPath(
        pt(m.x - 5, m.y - 4),
        pt(m.x + 2, m.y - 4.5),
        pt(m.x + 6, m.y - 8 + 2 * p.flap),
      ),
      shirtHi,
      1.2,
    )
    this.drawHead(c, p, 15.5, 40.5, 0.84)
    c.limb(linePath(pt(25, 51), pt(19 - 3 * (1 - h), 53)), shirt, 3)
    c.paint(ovalPath(17 - 3 * (1 - h), 53, 4.4, 4.2), skin, 1.2)
  }

  private drawChai(c: Canvas2D, x: number, y: number, time: number): void {
    c.paint(
      polyPath(
        pt(x - 3.2, y - 5),
        pt(x + 3.2, y - 5),
        pt(x + 2.3, y + 3),
        pt(x - 2.3, y + 3),
      ),
      rgb(206, 138, 78),
      1.1,
    )
    c.outline(
      linePath(pt(x - 2.4, y - 4), pt(x + 2.4, y - 4)),
      rgb(245, 225, 195),
      1.5,
    )
    for (let i = 0; i < 2; i++) {
      const k = (time * 0.02 + i * 0.5) % 1
      const sx = x - 1.5 + i * 3
      const top = y - 6 * k
      c.outline(
        curvePath(
          pt(sx, top - 7),
          pt(sx + 2, top - 9),
          pt(sx - 2, top - 10),
          pt(sx, top - 12),
        ),
        gray(1, 0.8 * (1 - k)),
        1.1,
      )
    }
  }

  private drawDesk(c: Canvas2D, desk: Pose['desk'], time: number): void {
    const wood = rgb(186, 130, 84)
    c.limb(linePath(pt(-17, 41), pt(-17, 54.5)), wood, 2.6)
    c.limb(linePath(pt(6, 41), pt(6, 54.5)), wood, 2.6)
    c.paint(roundRectPath(-9, 32, 5, 7, 1), rgb(120, 124, 138), 1.2)
    c.paint(roundRectPath(-13, 36.5, 13, 2.6, 1.2), rgb(150, 154, 168), 1.2)
    c.paint(roundRectPath(-22, 11, 31, 22, 2.5), rgb(62, 66, 82), 1.5)
    const glass = rectPath(-19.5, 13.5, 26, 17)

    if (desk === 'code') {
      c.fill(glass, rgb(24, 28, 44))
      const first = Math.floor(time / 24)
      const typed = (time % 24) / 24
      for (let row = 0; row < 5; row++) {
        const n = first + row
        const y = 15.2 + row * 3.1
        const indent = codeIndents[n % codeIndents.length]
        let length = codeLengths[n % codeLengths.length]
        if (row === 4) length *= typed
        c.fill(
          rectPath(-18 + indent, y, length * 0.4, 1.5),
          codeColors[n % codeColors.length],
        )
        c.fill(
          rectPath(-17 + indent + length * 0.4, y, length * 0.6, 1.5),
          gray(0.85, 1),
        )
      }
    } else if (desk === 'bug') {
      c.fill(glass, rgb(206, 48, 58))
      const wiggle = Math.sin(time * 0.5)
      for (const side of [-1, 1]) {
        for (let k = 0; k < 3; k++) {
          const y = 19.5 + k * 3
          c.outline(
            linePath(
              pt(-6.5, y),
              pt(-6.5 + side * 7, y - 1 + wiggle * (k === 1 ? -1.2 : 1.2)),
            ),
            ink,
            1.2,
          )
        }
      }
      c.paint(ovalPath(-6.5, 23, 8, 10), rgb(255, 200, 70), 1.2)
      c.fill(ovalPath(-6.5, 17.5, 5, 4), ink)
      c.outline(linePath(pt(-6.5, 19), pt(-6.5, 27.5)), ink, 1)
    } else if (desk === 'done') {
      c.fill(glass, rgb(40, 160, 96))
      for (const x of [-11, -2]) {
        c.outline(
          curvePath(pt(x - 2, 21), pt(x - 1, 18), pt(x + 1, 18), pt(x + 2, 21)),
          white,
          1.6,
        )
      }
      c.outline(
        curvePath(pt(-12, 24), pt(-9, 28.5), pt(-4, 28.5), pt(-1, 24)),
        white,
        1.6,
      )
    }

    c.paint(roundRectPath(-22, 39, 41, 3.2, 1.4), wood, 1.5)
    c.paint(roundRectPath(6, 37, 11, 2.2, 1), rgb(225, 228, 236), 1)
  }

  private drawHead(
    c: Canvas2D,
    p: Pose,
    x: number,
    y: number,
    size: number,
  ): void {
    c.saved(() => {
      c.translate(x, y)
      c.rotate(p.tilt)
      c.scale(size, size)
      this.drawHair(c, p)
      this.drawFace(c, p)
      this.drawEyes(c, p)
      this.drawMouth(c, p)
      if (p.dizzy) {
        this.drawStars(c, p.time)
      }
      if (p.shades !== null) {
        this.drawShades(c, p.shades)
      }
    })
  }

  private sway(p: Pose, y: number): number {
    return p.hair * Math.max(0, -y - 8) * 0.28
  }

  private drawHair(c: Canvas2D, p: Pose): void {
    const shapes: PathFn[] = []
    for (const [cx, cy, w, h] of hairCurls) {
      shapes.push(ovalPath(cx + this.sway(p, cy) * 1.15, cy, w, h))
    }
    for (const [cx, cy, w, h] of hairPuffs) {
      shapes.push(ovalPath(cx + this.sway(p, cy), cy, w, h))
    }
    c.saved(() => {
      if (p.puff > 0) {
        const k = 1 + 1.3 * p.puff
        c.translate(0, -8)
        c.scale(k, k)
        c.translate(0, 8)
      }
      for (const s of shapes) {
        c.outline(s, ink, 2.8)
      }
      for (const s of shapes) {
        c.fill(s, hair)
      }
    })
    c.fill(roundRectPath(-14.5, -11, 3.8, 12.5, 1.8), hair)
    c.fill(roundRectPath(10, -11, 3.8, 12.5, 1.8), hair)
  }

  private drawFace(c: Canvas2D, p: Pose): void {
    c.paint(ovalPath(13, 3, 5.5, 8), skin, 1.5)
    c.paint(ovalPath(-14.5, 3, 4, 7), skin, 1.5)
    c.paint(facePath, skin, 1.5)
    c.saved(() => {
      c.clip(facePath)
      c.clip(rectPath(-20, 3, 40, 20))
      c.fillEvenOdd((ctx) => {
        rectPath(-20, -20, 40, 43)(ctx)
        ovalPath(-1.5, 2.2, 23, 22)(ctx)
      }, hair)
      c.fill(ovalPath(-2, 15.5, 9, 5), hair)
    })
    c.outline(facePath, ink, 1.5)
    // Swept wavy hairline across the upper forehead (matching profile.jpg).
    c.fill(
      (ctx) => {
        ctx.moveTo(-14.8, -5.5)
        ctx.lineTo(-15, -15)
        ctx.bezierCurveTo(-10, -21, 9, -21, 13.5, -15)
        ctx.lineTo(13, -5)
        ctx.bezierCurveTo(10.5, -10, 7, -11.5, 3, -9.5)
        ctx.bezierCurveTo(0, -7.8, -2.5, -10.5, -6, -9)
        ctx.bezierCurveTo(-9.5, -7.5, -12.5, -10, -14.8, -5.5)
        ctx.closePath()
      },
      hair,
    )
    const s = (y: number) => this.sway(p, y)
    c.outline(
      curvePath(
        pt(-11 + s(-18), -17),
        pt(-6 + s(-21), -21.5),
        pt(-1 + s(-22), -21),
        pt(3 + s(-21), -19.5),
      ),
      hairHi,
      1.3,
    )
    c.outline(
      curvePath(
        pt(5 + s(-19), -18.5),
        pt(9 + s(-21), -21.5),
        pt(13 + s(-19), -20),
        pt(15 + s(-17), -16.5),
      ),
      hairHi,
      1.2,
    )
    c.outline(
      curvePath(
        pt(-6 + s(-13), -12),
        pt(-2 + s(-15), -15),
        pt(3 + s(-15), -14.5),
        pt(7 + s(-13), -12),
      ),
      hairHi,
      1.0,
    )
  }

  private drawEyes(c: Canvas2D, p: Pose): void {
    for (const x of [-8, 4.5]) {
      if (p.dizzy) {
        c.fill(ovalPath(x, 2, 8.4, 8.4), white)
        const spiral: Point[] = []
        for (let i = 0; i < 27; i++) {
          const a = i * 0.5 + p.time * 0.2
          const r = i * 0.14
          spiral.push(pt(x + r * Math.cos(a), 2 + r * Math.sin(a)))
        }
        c.outline(linePath(...spiral), ink, 1)
      } else if (p.eyesOpen) {
        const eye = ovalPath(x, 2, 8, 7)
        const lid = p.mouth === 'open' ? 0.3 : 1.15
        c.fill(eye, white)
        c.saved(() => {
          c.clip(eye)
          const px = x + p.look.x * 1.8
          const py = 2.4 + p.look.y * 1.3
          c.fill(ovalPath(px, py, 4.8, 5), rgb(52, 30, 22))
          c.fill(ovalPath(px, py, 2.5, 2.7), ink)
          c.fill(ovalPath(px - 1, py - 1, 1.35, 1.35), white)
          c.fill(rectPath(x - 5, -2, 10, lid), eyelid)
        })
        c.outline(eye, ink, 1)
        c.outline(
          linePath(pt(x - 3.8, -1.8 + lid), pt(x + 3.8, -1.8 + lid)),
          ink,
          1.1,
        )
      } else {
        c.outline(
          curvePath(pt(x - 3.2, 2.5), pt(x - 1, 4.5), pt(x + 1, 4.5), pt(x + 3.2, 2.5)),
          ink,
          1.3,
        )
      }
    }
    c.outline(
      curvePath(pt(-12, -2.2), pt(-9.5, -3.7), pt(-6.5, -3.6), pt(-4.2, -2.7)),
      hair,
      2.3,
    )
    c.outline(
      curvePath(
        pt(1.2, -2.7 - 1.2 * p.brow),
        pt(3.8, -3.6 - 2 * p.brow),
        pt(6.6, -3.5 - 2.6 * p.brow),
        pt(9, -2.3 - 2.8 * p.brow),
      ),
      hair,
      2.3,
    )
  }

  private drawMouth(c: Canvas2D, p: Pose): void {
    const lip = rgb(146, 86, 78)
    const inside = rgb(120, 34, 44)
    c.outline(
      curvePath(pt(-2.4, 2.5), pt(-4.4, 6), pt(-3, 6.8), pt(-0.6, 6.4)),
      rgb(78, 65, 57),
      1.1,
    )
    c.outline(
      curvePath(pt(-7.4, 9.6), pt(-4.5, 7.6), pt(0.5, 7.6), pt(3.4, 9.6)),
      hair,
      1.8,
    )
    if (p.mouth === 'flat') {
      c.outline(
        curvePath(pt(-5.2, 10.6), pt(-3, 12.6), pt(0.2, 12.5), pt(2.2, 10.5)),
        lip,
        1.5,
      )
      c.outline(
        curvePath(pt(-4.2, 10.7), pt(-2.2, 11.7), pt(0, 11.6), pt(1.4, 10.7)),
        white,
        1.2,
      )
    } else if (p.mouth === 'smirk') {
      c.paint(
        polyPath(pt(-5.6, 10.3), pt(2.5, 10.1), pt(1.2, 12.8), pt(-3.8, 12.9)),
        white,
        0.8,
      )
      c.outline(
        curvePath(pt(-5.8, 10.3), pt(-3, 13.2), pt(0.4, 13.1), pt(2.7, 10.1)),
        lip,
        1.4,
      )
    } else if (p.mouth === 'open') {
      c.paint(ovalPath(-2, 11.8, 6.4, 4.6), inside, 0.9)
      c.fill(rectPath(-4, 10, 4, 1.3), white)
    } else if (p.mouth === 'sleepy') {
      c.paint(ovalPath(-2, 11.3, 2.8, 2.4), inside, 0.8)
    }
  }

  private drawStars(c: Canvas2D, time: number): void {
    for (let i = 0; i < 3; i++) {
      const a = time * 0.12 + i * 2.1
      const x = 20 * Math.cos(a)
      const y = -19 + 5 * Math.sin(a)
      const star: Point[] = []
      for (let k = 0; k < 10; k++) {
        const b = (k * Math.PI) / 5 - Math.PI / 2
        const r = k % 2 === 0 ? 4.2 : 1.8
        star.push(pt(x + r * Math.cos(b), y + r * Math.sin(b)))
      }
      c.paint(polyPath(...star), rgb(255, 214, 70), 1)
    }
  }

  private drawShades(c: Canvas2D, on: number): void {
    const y = -2 - 34 * (1 - on)
    c.outline(linePath(pt(-13, y + 1.5), pt(13, y + 1.5)), ink, 2)
    for (const x of [-13, 0]) {
      c.paint(roundRectPath(x, y, 11, 7.5, 2.5), rgb(22, 22, 30), 1.2)
      c.outline(
        linePath(pt(x + 2.5, y + 4.5), pt(x + 5, y + 2)),
        rgb(130, 190, 240),
        1.2,
      )
    }
  }
}

export const smokeLife = 70.0

export function drawSmoke(
  ctx: CanvasRenderingContext2D,
  dpr: number,
  smoke: SmokeState,
  m: Metrics,
  theme: 'light' | 'dark',
): void {
  const w = smoke.frame.w
  const h = smoke.frame.h
  ctx.save()
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
  ctx.clearRect(0, 0, w, h)
  if (!smoke.visible || smoke.puffs.length === 0) {
    ctx.restore()
    return
  }

  // Smoke coordinates are Y-up from bottom of screen; flip to canvas Y-down.
  ctx.translate(0, h)
  ctx.scale(1, -1)

  for (const q of smoke.puffs) {
    const life = q.age / smokeLife
    const alpha = (theme === 'dark' ? 0.5 : 0.42) * (1 - life)
    ctx.fillStyle =
      theme === 'dark'
        ? `rgba(235, 235, 235, ${alpha.toFixed(3)})`
        : `rgba(98, 112, 110, ${alpha.toFixed(3)})`
    const radius = Math.round(0.6 + life * 2.6 * q.size)
    const x = Math.round(q.at.x / m.S) * m.S
    const y = Math.round(q.at.y / m.S) * m.S

    ctx.beginPath()
    for (let dy = -radius; dy <= radius; dy++) {
      for (let dx = -radius; dx <= radius; dx++) {
        if (dx * dx + dy * dy <= radius * radius + radius) {
          ctx.rect(x + dx * m.S, y + dy * m.S, m.S, m.S)
        }
      }
    }
    ctx.fill()
  }

  ctx.restore()
}
