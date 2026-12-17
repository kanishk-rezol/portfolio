export interface Point {
  x: number
  y: number
}

export interface Rect {
  x: number
  y: number
  w: number
  h: number
}

export type Side = 'floor' | 'rightWall' | 'ceiling' | 'roof' | 'leftWall'

export type PetState = 'walking' | 'dragging' | 'falling' | 'landing'

export type Glide = 'none' | 'tumble' | 'balloon' | 'copter' | 'rocket'

export type Antic =
  | 'none'
  | 'coding'
  | 'dance'
  | 'chaiBreak'
  | 'onLaptop'
  | 'inChair'
  | 'coolShades'
  | 'hairFlip'

export type Mouth = 'flat' | 'smirk' | 'open' | 'sleepy'

export type Desk = 'none' | 'code' | 'bug' | 'done'

export type Prop = 'none' | 'chai' | 'laptop'

export interface Pose {
  worm: number | null
  walk: number | null
  pull: number | null
  rotor: number | null
  shades: number | null
  seated: boolean
  armL: number
  armR: number
  kick: number
  bob: number
  tilt: number
  flap: number
  hair: number
  puff: number
  brow: number
  mouth: Mouth
  eyesOpen: boolean
  dizzy: boolean
  look: Point
  prop: Prop
  desk: Desk
  time: number
}

export interface Perch {
  id: string
  frame: Rect
}

export interface ScreenInfo {
  frame: Rect
  visible: Rect
}

export interface ViewState {
  pose: Pose
  actorAt: Point
  actorBehind: boolean
  sprites: string[][]
  mirrored: boolean
  rotation: number
  pivot: Point | null
  squash: number
  dropBy: number
  bubble: string
  bubbleY: number
}

export interface Puff {
  at: Point
  age: number
  size: number
  vx: number
  vy: number
}

export interface SmokeState {
  puffs: Puff[]
  frame: Rect
  visible: boolean
}

export interface Metrics {
  S: number
  K: number
  canvasW: number
  canvasH: number
  boxX: number
  boxY: number
  petW: number
  petH: number
  petBox: Rect
  ceilingLift: number
  corner: number
  rocketX: number
  rocketY: number
  rocketLift: number
  rocketPivot: Point
  hangUp: number
  hangPoint: Point
}

export function createMetrics(S = 5.5): Metrics {
  const K = S / 4
  const canvasW = 45
  const canvasH = 36
  const boxX = 15
  const boxY = 22
  const petW = canvasW * S
  const petH = canvasH * S
  const petBox: Rect = { x: boxX * S, y: boxY * S, w: 15 * S, h: 14 * S }
  const ceilingLift = 8 * S
  const corner = 32 * K
  const rocketX = boxX - 8
  const rocketY = 16
  const rocketLift = petH - (rocketY + 7) * S
  const rocketPivot: Point = {
    x: rocketX * S + (31 * S) / 2,
    y: rocketY * S + (7 * S) / 2,
  }
  const hangUp = 30 * K
  const hangPoint: Point = {
    x: rectMidX(petBox),
    y: petBox.y - hangUp - 5 * K,
  }

  return {
    S,
    K,
    canvasW,
    canvasH,
    boxX,
    boxY,
    petW,
    petH,
    petBox,
    ceilingLift,
    corner,
    rocketX,
    rocketY,
    rocketLift,
    rocketPivot,
    hangUp,
    hangPoint,
  }
}

export const pt = (x: number, y: number): Point => ({ x, y })

export const rectMaxX = (r: Rect): number => r.x + r.w
export const rectMaxY = (r: Rect): number => r.y + r.h
export const rectMidX = (r: Rect): number => r.x + r.w / 2
export const rectMidY = (r: Rect): number => r.y + r.h / 2
export const rectMid = (r: Rect): Point => ({ x: rectMidX(r), y: rectMidY(r) })
export const rectEmpty = (r: Rect): boolean => r.w <= 0 || r.h <= 0

export const rectContains = (r: Rect, p: Point): boolean =>
  p.x >= r.x && p.x < rectMaxX(r) && p.y >= r.y && p.y < rectMaxY(r)

export const rectGrow = (r: Rect, d: number): Rect => ({
  x: r.x - d,
  y: r.y - d,
  w: r.w + 2 * d,
  h: r.h + 2 * d,
})

export function rectIntersect(r: Rect, o: Rect): Rect {
  const x = Math.max(r.x, o.x)
  const y = Math.max(r.y, o.y)
  const w = Math.min(rectMaxX(r), rectMaxX(o)) - x
  const h = Math.min(rectMaxY(r), rectMaxY(o)) - y
  if (w <= 0 || h <= 0) return { x: 0, y: 0, w: 0, h: 0 }
  return { x, y, w, h }
}

export function rectUnion(r: Rect, o: Rect): Rect {
  if (rectEmpty(r)) return o
  if (rectEmpty(o)) return r
  const x = Math.min(r.x, o.x)
  const y = Math.min(r.y, o.y)
  return {
    x,
    y,
    w: Math.max(rectMaxX(r), rectMaxX(o)) - x,
    h: Math.max(rectMaxY(r), rectMaxY(o)) - y,
  }
}

export const clamp = (v: number, lo: number, hi: number): number =>
  Math.min(Math.max(v, lo), hi)

export const radians = (deg: number): number => (deg * Math.PI) / 180

export function wrap(v: number, around: number): number {
  let r = v % around
  if (r < 0) r += around
  return r
}

export function pick<T>(from: readonly T[]): T {
  return from[Math.floor(Math.random() * from.length)]
}

export function between(lo: number, hi: number): number {
  return lo + Math.random() * (hi - lo)
}

export function sideRotation(s: Side): number {
  switch (s) {
    case 'leftWall':
      return 90
    case 'rightWall':
      return -90
    case 'ceiling':
      return 180
    default:
      return 0
  }
}

export function sideFeet(s: Side, m: Metrics): Point {
  switch (s) {
    case 'ceiling':
      return { x: rectMidX(m.petBox), y: m.petH - m.petBox.y + m.ceilingLift }
    case 'leftWall':
      return { x: rectMidX(m.petBox) - m.petBox.h / 2, y: m.petBox.w / 2 }
    case 'rightWall':
      return { x: rectMidX(m.petBox) + m.petBox.h / 2, y: m.petBox.w / 2 }
    default:
      return { x: rectMidX(m.petBox), y: 0 }
  }
}

export function edgeLengths(r: Rect, m: Metrics): [number, number] {
  return [Math.max(r.w - 2 * m.corner, 1), Math.max(r.h - 2 * m.corner, 1)]
}

export function spot(
  distance: number,
  r: Rect,
  hasRoof: boolean,
  m: Metrics,
): { feet: Point; side: Side } {
  const [lf, lw] = edgeLengths(r, m)
  let s = wrap(distance, 2 * (lf + lw))
  if (s < lf) {
    return { feet: { x: r.x + m.corner + s, y: r.y }, side: 'floor' }
  }
  s -= lf
  if (s < lw) {
    return { feet: { x: rectMaxX(r), y: r.y + m.corner + s }, side: 'rightWall' }
  }
  s -= lw
  if (s < lf) {
    return {
      feet: { x: rectMaxX(r) - m.corner - s, y: rectMaxY(r) },
      side: hasRoof ? 'roof' : 'ceiling',
    }
  }
  s -= lf
  return { feet: { x: r.x, y: rectMaxY(r) - m.corner - s }, side: 'leftWall' }
}

export function distanceAround(p: Point, r: Rect, m: Metrics): number {
  const [lf, lw] = edgeLengths(r, m)
  const a = clamp(p.x - r.x - m.corner, 0, lf)
  const b = clamp(p.y - r.y - m.corner, 0, lw)
  const c = clamp(rectMaxX(r) - m.corner - p.x, 0, lf)
  const d = clamp(rectMaxY(r) - m.corner - p.y, 0, lw)
  let best = 0
  let gap = Infinity
  const candidates: [number, number][] = [
    [a, Math.hypot(r.x + m.corner + a - p.x, r.y - p.y)],
    [lf + b, Math.hypot(rectMaxX(r) - p.x, r.y + m.corner + b - p.y)],
    [lf + lw + c, Math.hypot(rectMaxX(r) - m.corner - c - p.x, rectMaxY(r) - p.y)],
    [2 * lf + lw + d, Math.hypot(r.x - p.x, rectMaxY(r) - m.corner - d - p.y)],
  ]
  for (const [dist, g] of candidates) {
    if (g < gap) {
      best = dist
      gap = g
    }
  }
  return best
}
