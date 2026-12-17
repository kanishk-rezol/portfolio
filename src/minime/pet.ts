import { flameBig, flameSmall, rocketArt, smokeLife } from './canvas'
import {
  balloonLines,
  bounceLines,
  breakLines,
  bugLines,
  chairLines,
  chaiLines,
  clickLines,
  codingLines,
  copterLines,
  crashLines,
  danceLines,
  deflateLines,
  dizzyLines,
  doneLines,
  dragLines,
  fastLines,
  fixLines,
  hairFlipLines,
  hangLines,
  landLines,
  laptopLines,
  lateLaptopLines,
  morningChaiLines,
  rocketLines,
  shadesLines,
  throwLines,
  wakeLines,
  wallLines,
} from './lines'
import {
  Antic,
  Glide,
  Metrics,
  Perch,
  PetState,
  Point,
  Pose,
  Rect,
  ScreenInfo,
  Side,
  SmokeState,
  ViewState,
  between,
  clamp,
  createMetrics,
  distanceAround,
  edgeLengths,
  pick,
  radians,
  rectContains,
  rectEmpty,
  rectGrow,
  rectIntersect,
  rectMaxX,
  rectMaxY,
  rectMid,
  rectMidX,
  rectMidY,
  sideFeet,
  sideRotation,
  spot,
  wrap,
} from './types'

export interface DesktopBridge {
  mouse(): Point
  perches(): Perch[]
  screens(): { screens: ScreenInfo[]; mainIndex: number }
}

const sleepAfter = 120 * 60
const restAfter = 180
const breakEvery = 45 * 60 * 60
const leapFrames = 20

const walkSpeed = 1.2
const strollSpeed = 0.7
const stepLength = 6.0

const bugAt = 300
const fixAt = 400
const doneAt = 600
const codingFor = 720

const rocketSpeed = 4.0
const rocketWeave = 85.0
const rocketWeaveFrames = 170.0
const rocketGlideZone = 70.0
const edgeMargin = 40.0
const rocketSkid = 28

const rocketCourses: { angle: number; drift: number }[] = [
  { angle: 35, drift: 1.44 },
  { angle: 45, drift: 1.08 },
  { angle: 55, drift: 0.95 },
  { angle: 65, drift: 0.75 },
  { angle: 75, drift: 0.66 },
  { angle: 85, drift: 0.5 },
  { angle: 95, drift: 0.33 },
]

const landingFrames: Record<Glide, number> = {
  none: 24,
  tumble: 100,
  balloon: 70,
  copter: 60,
  rocket: 75,
}

function rocketCourse(room: number, height: number): number {
  for (const c of rocketCourses) {
    if (c.drift * 1.3 <= room / Math.max(height, 1)) {
      return c.angle
    }
  }
  return 95
}

interface LeapState {
  frame: number
  from: Point
  to: Point
  lift: Point
  rotFrom: number
  rotDelta: number
  side: Side
}

interface HeldState {
  moved: boolean
  from: Point
  last: Point
  offset: Point
  v: Point
  lastVX: number
  swing: number
  swingV: number
  pull: number
  pullV: number
  shake: number
  shakeDir: number
  still: number
}

interface FallState {
  kind: Glide
  vx: number
  vy: number
  spin: number
  spinV: number
  bounces: number
  rotor: number
  stuck: number
  lastY: number
}

interface FlightState {
  frame: number
  course: number
  heading: number
  noseRight: boolean
  origin: Point
}

interface TouchdownState {
  kind: Glide
  frame: number
  feet: Point
  origin: Point
  heading: number
}

const createDefaultPose = (time: number): Pose => ({
  worm: null,
  walk: null,
  pull: null,
  rotor: null,
  shades: null,
  seated: false,
  armL: 62,
  armR: 62,
  kick: 0,
  bob: 0,
  tilt: 0,
  flap: 0,
  hair: 0,
  puff: 0,
  brow: 0,
  mouth: 'flat',
  eyesOpen: true,
  dizzy: false,
  look: { x: 0, y: 0 },
  prop: 'none',
  desk: 'none',
  time,
})

const createDefaultView = (): ViewState => ({
  pose: createDefaultPose(0),
  actorAt: { x: 0, y: 0 },
  actorBehind: false,
  sprites: [],
  mirrored: false,
  rotation: 0,
  pivot: null,
  squash: 1,
  dropBy: 0,
  bubble: '',
  bubbleY: 0,
})

export class PetEngine {
  m: Metrics
  private desk: DesktopBridge
  view: ViewState = createDefaultView()
  smoke: SmokeState = {
    puffs: [],
    frame: { x: 0, y: 0, w: 800, h: 600 },
    visible: false,
  }
  origin: Point = { x: 0, y: 0 }
  visible = false
  needsPetRedraw = true
  needsSmokeRedraw = false

  tick = 0
  state: PetState = 'walking'

  screens: ScreenInfo[] = []
  mainScreen = 0
  perches: Perch[] = []
  mouse: Point = { x: 0, y: 0 }
  mouseTick = 0

  homeWindow: string | null = null
  homeScreen: Rect = { x: 0, y: 0, w: 800, h: 600 }
  pos = 0
  side: Side = 'floor'

  moveDir = 0
  walkPhase = 0
  strolling = false
  strollDir = 0
  strollTicks = 60
  leap: LeapState = {
    frame: 0,
    from: { x: 0, y: 0 },
    to: { x: 0, y: 0 },
    lift: { x: 0, y: 0 },
    rotFrom: 0,
    rotDelta: 0,
    side: 'floor',
  }

  antic: Antic = 'none'
  anticStart = 0
  anticUntil = 0
  sleeping = false
  blinkUntil = 0
  shownTicks = 0
  speech = ''
  speechEnd = 0
  dizzyUntil = 0

  held: HeldState = {
    moved: false,
    from: { x: 0, y: 0 },
    last: { x: 0, y: 0 },
    offset: { x: 0, y: 0 },
    v: { x: 0, y: 0 },
    lastVX: 0,
    swing: 0,
    swingV: 0,
    pull: 0,
    pullV: 0,
    shake: 0,
    shakeDir: 0,
    still: 0,
  }

  fall: FallState = {
    kind: 'none',
    vx: 0,
    vy: 0,
    spin: 0,
    spinV: 0,
    bounces: 0,
    rotor: 0,
    stuck: 0,
    lastY: Infinity,
  }

  flight: FlightState = {
    frame: 0,
    course: 45,
    heading: 0,
    noseRight: true,
    origin: { x: 0, y: 0 },
  }

  land: TouchdownState = {
    kind: 'none',
    frame: 0,
    feet: { x: 0, y: 0 },
    origin: { x: 0, y: 0 },
    heading: 0,
  }

  constructor(desk: DesktopBridge, S = 5.5) {
    this.desk = desk
    this.m = createMetrics(S)
    this.view.squash = 1
    this.refresh()
    this.goHome()
    this.render()
  }

  setScale(S: number): void {
    if (Math.abs(this.m.S - S) < 0.01) return
    this.m = createMetrics(S)
    this.refresh()
    const r = this.homeRect()
    if (r && this.state === 'walking') {
      const { feet, side } = spot(this.pos, r, this.hasRoof(r), this.m)
      this.side = side
      const off = sideFeet(side, this.m)
      this.origin = { x: feet.x - off.x, y: feet.y - off.y }
    }
    this.render()
  }

  frame(): Rect {
    return { x: this.origin.x, y: this.origin.y, w: this.m.petW, h: this.m.petH }
  }

  frameMid(): Point {
    return rectMid(this.frame())
  }

  private moveTo(o: Point): void {
    if (o.x !== this.origin.x || o.y !== this.origin.y) {
      this.origin = o
    }
  }

  say(lines: readonly string[], frames: number): void {
    this.speech = pick(lines)
    this.speechEnd = this.tick + frames
  }

  sayText(text: string, frames: number): void {
    this.speech = text
    this.speechEnd = this.tick + frames
  }

  start(a: Antic, frames: number): void {
    this.antic = a
    this.anticStart = this.tick
    this.anticUntil = this.tick + frames
  }

  refresh(): void {
    const info = this.desk.screens()
    this.screens = info.screens
    this.mainScreen = info.mainIndex
    this.perches = this.desk.perches()
  }

  private screenAt(q: Point): number {
    for (const grow of [0, 1]) {
      for (let i = 0; i < this.screens.length; i++) {
        if (rectContains(rectGrow(this.screens[i].frame, grow), q)) {
          return i
        }
      }
    }
    return this.mainScreen
  }

  visibleArea(q: Point): Rect {
    const i = this.screenAt(q)
    if (i < this.screens.length) {
      return this.screens[i].visible
    }
    return { x: 0, y: 0, w: 800, h: 600 }
  }

  usable(frame: Rect): Rect {
    const r = rectIntersect(frame, this.visibleArea(rectMid(frame)))
    if (r.w > 2 * this.m.corner + 10 && r.h > 2 * this.m.corner + 10) {
      return r
    }
    return { x: 0, y: 0, w: 0, h: 0 }
  }

  private perchAt(q: Point): { id: string; r: Rect } | null {
    for (const w of this.perches) {
      const r = this.usable(w.frame)
      if (!rectEmpty(r) && rectContains(r, q)) {
        return { id: w.id, r }
      }
    }
    return null
  }

  private groundBelow(q: Point): number {
    const found = this.perchAt(q)
    if (found) return found.r.y
    return this.visibleArea({ x: q.x, y: q.y + 1 }).y
  }

  hasRoof(r: Rect): boolean {
    return (
      rectMaxY(r) + this.m.petBox.h + 4 <=
      rectMaxY(this.visibleArea({ x: rectMidX(r), y: rectMaxY(r) - 1 }))
    )
  }

  homeRect(): Rect | null {
    if (this.homeWindow === null) {
      const area = this.visibleArea(this.frameMid())
      this.homeScreen = area
      return area
    }
    for (const w of this.perches) {
      if (w.id === this.homeWindow) {
        const r = this.usable(w.frame)
        return rectEmpty(r) ? null : r
      }
    }
    return null
  }

  goHome(preferWindowId?: string | null): void {
    this.homeWindow = null
    if (preferWindowId) {
      const match = this.perches.find(
        (w) => w.id === preferWindowId && !rectEmpty(this.usable(w.frame)),
      )
      if (match) {
        this.homeWindow = match.id
      }
    }
    if (this.homeWindow === null) {
      this.homeScreen =
        this.mainScreen < this.screens.length
          ? this.screens[this.mainScreen].visible
          : { x: 0, y: 0, w: 800, h: 600 }
    }
    const r = this.homeRect()
    if (r) {
      const [lf] = edgeLengths(r, this.m)
      this.pos = lf / 2
      const { feet, side } = spot(this.pos, r, this.hasRoof(r), this.m)
      this.side = side
      const off = sideFeet(side, this.m)
      this.origin = { x: feet.x - off.x, y: feet.y - off.y }
    } else {
      this.side = 'floor'
    }
    this.leap.frame = 0
    this.state = 'walking'
    this.moveDir = 0
    this.walkPhase = 0
  }

  launchEntrance(kind: 'rocket' | 'balloon' = 'rocket'): void {
    this.refresh()
    const area =
      this.mainScreen < this.screens.length
        ? this.screens[this.mainScreen].visible
        : { x: 0, y: 0, w: 800, h: 600 }
    this.homeWindow = null
    this.homeScreen = area
    this.side = 'floor'
    this.leap.frame = 0
    this.antic = 'none'
    this.sleeping = false
    this.view.rotation = 0
    this.view.squash = 1
    this.view.dropBy = 0
    this.origin = {
      x: clamp(
        area.x + area.w * 0.76 - this.m.petW / 2,
        area.x,
        Math.max(area.x, rectMaxX(area) - this.m.petW),
      ),
      y: clamp(area.y + area.h * 0.72, area.y + 80, Math.max(area.y + 80, rectMaxY(area) - this.m.petH)),
    }
    this.state = 'falling'
    this.fall = {
      kind,
      vx: 0,
      vy: 0,
      spin: 0,
      spinV: 0,
      bounces: 0,
      rotor: 0,
      stuck: 0,
      lastY: Infinity,
    }
    if (kind === 'rocket') {
      this.say(rocketLines, 110)
      this.launchRocket()
    } else {
      this.say(balloonLines, 110)
    }
    this.render()
  }

  hopToPerch(id: string): void {
    this.refresh()
    const target = this.perches.find((w) => w.id === id)
    if (!target) return
    const r = this.usable(target.frame)
    if (rectEmpty(r)) return

    if (this.state === 'dragging') return
    this.homeWindow = id
    this.antic = 'none'
    this.sleeping = false
    this.leap.frame = 0
    this.state = 'falling'
    this.fall = {
      kind: 'copter',
      vx: 0,
      vy: 0,
      spin: 0,
      spinV: 0,
      bounces: 0,
      rotor: 0,
      stuck: 0,
      lastY: Infinity,
    }
    this.origin = {
      x: rectMidX(r) - rectMidX(this.m.petBox),
      y: Math.min(rectMaxY(r) + 60, rectMaxY(this.visibleArea(rectMid(r))) - this.m.petH),
    }
    this.say(codingLines, 110)
    this.render()
  }

  triggerCommand(cmd: string): string {
    this.sleeping = false
    this.mouseTick = this.tick
    switch (cmd) {
      case 'rocket':
        this.launchEntrance('rocket')
        return 'Mini Me launched his rocket!'
      case 'balloon':
        this.launchEntrance('balloon')
        return 'Mini Me inflated his hair balloon!'
      case 'coding':
        this.state = 'walking'
        this.leap.frame = 0
        this.start('coding', codingFor)
        this.say(codingLines, 130)
        this.render()
        return 'Mini Me is now in focus mode at his desk.'
      case 'chai':
        this.state = 'walking'
        this.leap.frame = 0
        this.start('chaiBreak', 260)
        this.say(chaiLines, 160)
        this.render()
        return 'Mini Me took a chai break.'
      case 'shades':
        this.state = 'walking'
        this.leap.frame = 0
        this.start('coolShades', 240)
        this.say(shadesLines, 160)
        this.render()
        return 'Mini Me put on his sunglasses.'
      case 'terminal':
        this.hopToPerch('terminal')
        return 'Mini Me hopped onto the terminal.'
      default:
        this.state = 'walking'
        this.leap.frame = 0
        this.start('dance', 120)
        this.say(danceLines, 110)
        this.render()
        return 'Mini Me is dancing!'
    }
  }

  step(): void {
    this.tick++
    this.needsSmokeRedraw = false
    if (this.state !== 'dragging') {
      this.refresh()
    }

    const m = this.desk.mouse()
    if (Math.hypot(m.x - this.mouse.x, m.y - this.mouse.y) > 2) {
      this.mouse = m
      this.mouseTick = this.tick
    }
    const resting = this.tick - this.mouseTick
    if (resting > sleepAfter) {
      this.sleeping = true
    } else if (resting < 10) {
      if (this.sleeping && this.state === 'walking') {
        this.say(wakeLines, 110)
      }
      this.sleeping = false
    }

    this.shownTicks++
    if (
      this.shownTicks >= breakEvery &&
      this.state === 'walking' &&
      this.leap.frame === 0 &&
      !this.sleeping
    ) {
      this.shownTicks = 0
      this.start('chaiBreak', 360)
      this.say(breakLines, 360)
    }

    switch (this.state) {
      case 'dragging':
        this.stepDrag()
        break
      case 'falling':
        this.stepFall()
        break
      case 'landing':
        this.stepLanding()
        break
      case 'walking': {
        const r = this.homeRect()
        if (!r) {
          this.handleLostPerch()
          this.render()
          return
        }
        this.stepWalk(r, m, resting)
        break
      }
    }

    this.updateSmoke()
    if (this.tick % this.redrawEvery() === 0) {
      this.render()
    }
  }

  private handleLostPerch(): void {
    const area = this.visibleArea(this.frameMid())
    this.homeWindow = null
    this.homeScreen = area
    const midX = this.origin.x + rectMidX(this.m.petBox)
    if (
      this.origin.y > area.y + 18 &&
      this.origin.y < rectMaxY(area) - 20 &&
      midX >= area.x &&
      midX <= rectMaxX(area)
    ) {
      this.side = 'floor'
      this.leap.frame = 0
      this.antic = 'none'
      this.view.rotation = 0
      this.state = 'falling'
      this.fall = {
        kind: pick(['balloon', 'copter'] as const),
        vx: 0,
        vy: 0,
        spin: 0,
        spinV: 0,
        bounces: 0,
        rotor: 0,
        stuck: 0,
        lastY: Infinity,
      }
      return
    }
    this.goHome()
  }

  private redrawEvery(): number {
    if (
      (this.state === 'dragging' && this.held.still < 60) ||
      this.state === 'falling' ||
      this.state === 'landing' ||
      this.leap.frame > 0
    ) {
      return 1
    }
    if (this.sleeping) return 10
    if (
      this.state === 'walking' &&
      this.moveDir === 0 &&
      this.leap.frame === 0 &&
      this.antic === 'none'
    ) {
      return 4
    }
    return 2
  }

  // --- Walking ---

  private stepWalk(r: Rect, mouse: Point, resting: number): void {
    const [lf, lw] = edgeLengths(r, this.m)
    const around = 2 * (lf + lw)
    let dir = 0
    let speed = walkSpeed

    if (this.sleeping) {
      dir = 0
    } else if (resting <= restAfter) {
      let gap = wrap(distanceAround(mouse, r, this.m) - this.pos, around)
      if (gap > around / 2) {
        gap -= around
      }
      if (Math.abs(gap) > 40) {
        dir = Math.sign(gap)
      }
      this.strollTicks = 120
    } else {
      speed = strollSpeed
      dir = this.stroll()
    }

    if (this.tick >= this.anticUntil || this.sleeping) {
      this.antic = 'none'
    }
    if (this.antic === 'coding') {
      this.stepCoding(resting)
    } else if (
      resting === restAfter + 1 &&
      this.antic === 'none' &&
      this.leap.frame === 0
    ) {
      this.startCoding()
    }

    this.strolling = resting > restAfter
    if (this.antic !== 'none') {
      dir = 0
    }

    if (this.leap.frame > 0) {
      this.stepLeap()
      return
    }

    this.moveDir = dir
    this.pos = wrap(this.pos + dir * speed * this.m.K, around)
    if (dir === 0) {
      this.walkPhase = 0
    } else {
      this.walkPhase = wrap(
        this.walkPhase + (Math.PI * speed) / (2 * stepLength),
        2 * Math.PI,
      )
    }

    const { feet, side } = spot(this.pos, r, this.hasRoof(r), this.m)
    const offset = sideFeet(side, this.m)
    const target = { x: feet.x - offset.x, y: feet.y - offset.y }
    if (side !== this.side) {
      this.startLeap(target, side, r)
    } else {
      this.moveTo(target)
    }
  }

  private stroll(): number {
    this.strollTicks--
    if (this.strollTicks <= 0) {
      if (this.strollDir === 0) {
        this.strollDir = pick([-1, 1] as const)
        this.strollTicks = 60 + Math.floor(Math.random() * 141)
      } else {
        this.strollDir = 0
        this.strollTicks = 150 + Math.floor(Math.random() * 351)
        this.foolAround()
      }
    }
    return this.strollDir
  }

  private startLeap(target: Point, side: Side, r: Rect): void {
    let turn = sideRotation(side) - sideRotation(this.side)
    while (turn > 180) turn -= 360
    while (turn <= -180) turn += 360
    const l: LeapState = {
      frame: 1,
      from: { ...this.origin },
      to: target,
      lift: { x: 0, y: 0 },
      side,
      rotFrom: sideRotation(this.side),
      rotDelta: turn,
    }
    if (this.side === 'roof' || side === 'roof') {
      l.lift = { x: 0, y: 1 }
    } else {
      const x = rectMidX(r) - (l.from.x + l.to.x) / 2
      const y = rectMidY(r) - (l.from.y + l.to.y) / 2
      const length = Math.max(Math.hypot(x, y), 1)
      l.lift = { x: x / length, y: y / length }
    }
    this.leap = l
  }

  private stepLeap(): void {
    const l = this.leap
    l.frame++
    const t = Math.min(l.frame / leapFrames, 1)
    const e = t * t * (3 - 2 * t)
    const lift = Math.sin(Math.PI * t) * 26 * this.m.K
    this.moveTo({
      x: l.from.x + (l.to.x - l.from.x) * e + l.lift.x * lift,
      y: l.from.y + (l.to.y - l.from.y) * e + l.lift.y * lift,
    })
    this.view.rotation = l.rotFrom + l.rotDelta * e
    this.needsPetRedraw = true
    if (t >= 1) {
      l.frame = 0
      this.side = l.side
    }
  }

  // --- Working & Antics ---

  private startCoding(): void {
    if (this.side === 'leftWall' || this.side === 'rightWall') {
      this.start('onLaptop', 300)
      this.say(wallLines, 150)
      return
    }
    this.start('coding', codingFor)
    this.say(codingLines, 130)
    const r = this.homeRect()
    if (r) {
      const [lf, lw] = edgeLengths(r, this.m)
      const along = this.side === 'floor' ? this.pos : this.pos - lf - lw
      this.view.mirrored = (along < lf / 2) !== (this.side === 'roof')
    }
  }

  private stepCoding(resting: number): void {
    if (resting < 10) {
      this.antic = 'none'
      return
    }
    switch (this.tick - this.anticStart) {
      case bugAt:
        this.say(bugLines, 95)
        break
      case fixAt:
        this.say(fixLines, 150)
        break
      case doneAt:
        this.say(doneLines, 115)
        break
    }
  }

  private foolAround(): void {
    if (Math.random() < 0.5) {
      this.startCoding()
      return
    }
    const hour = new Date().getHours()
    const lines: Record<string, readonly string[]> = {
      dance: danceLines,
      chaiBreak: hour < 12 ? morningChaiLines : chaiLines,
      onLaptop: hour >= 22 || hour < 5 ? lateLaptopLines : laptopLines,
      inChair: chairLines,
      coolShades: shadesLines,
      hairFlip: hairFlipLines,
    }
    const a = pick([
      'dance',
      'chaiBreak',
      'onLaptop',
      'inChair',
      'coolShades',
      'hairFlip',
    ] as const)
    this.start(a, 260)
    this.say(lines[a], 200)
  }

  // --- Dragging & Throwing ---

  grab(mousePt?: Point): void {
    const m = mousePt ?? this.desk.mouse()
    this.mouse = m
    this.held = {
      moved: false,
      from: { ...m },
      last: { ...m },
      offset: { x: m.x - this.origin.x, y: m.y - this.origin.y },
      v: { x: 0, y: 0 },
      lastVX: 0,
      swing: 0,
      swingV: 0,
      pull: 0,
      pullV: 0,
      shake: 0,
      shakeDir: 0,
      still: 0,
    }
    this.state = 'dragging'
    this.side = 'floor'
    this.leap.frame = 0
    this.land.kind = 'none'
    this.view.rotation = 0
    this.view.squash = 1
    this.view.dropBy = 0
    this.mouseTick = this.tick
    this.sleeping = false
    this.antic = 'none'
    this.render()
  }

  drag(mousePt?: Point): void {
    const h = this.held
    const m = mousePt ?? this.desk.mouse()
    this.mouse = m
    if (
      this.state !== 'dragging' ||
      h.moved ||
      Math.hypot(m.x - h.from.x, m.y - h.from.y) <= 4
    ) {
      return
    }
    h.moved = true
    this.moveTo({ x: this.origin.x, y: this.origin.y - this.m.hangUp })
    h.offset.y += this.m.hangUp
    this.say(dragLines, 90)
    this.render()
  }

  private stepDrag(): void {
    const h = this.held
    if (!h.moved) return
    const m = this.mouse
    const v = { x: m.x - h.last.x, y: m.y - h.last.y }
    h.last = { ...m }
    h.v = { x: h.v.x * 0.7 + v.x * 0.3, y: h.v.y * 0.7 + v.y * 0.3 }
    h.offset.x += (this.m.hangPoint.x - h.offset.x) * 0.25
    h.offset.y += (this.m.petH - this.m.hangPoint.y - h.offset.y) * 0.25
    this.moveTo({ x: m.x - h.offset.x, y: m.y - h.offset.y })

    const push = clamp(v.x - h.lastVX, -14, 14)
    h.lastVX = v.x
    h.swingV = (h.swingV - 0.02 * h.swing + push * 0.5) * 0.965
    h.swing += h.swingV
    if (Math.abs(h.swing) > 80) {
      h.swing = Math.sign(h.swing) * 80
      h.swingV *= -0.4
    }
    const speed = Math.hypot(h.v.x, h.v.y)
    h.pullV = (h.pullV + (5 + Math.min(speed * 0.7, 13) - h.pull) * 0.2) * 0.8
    h.pull = clamp(h.pull + h.pullV, 0, 22)

    if (Math.abs(v.x) > 6) {
      const d = Math.sign(v.x)
      if (d !== h.shakeDir) {
        h.shake++
        h.shakeDir = d
      }
    }
    h.shake *= 0.985
    if (h.shake > 4.5) {
      if (this.tick >= this.dizzyUntil) {
        this.say(dizzyLines, 110)
      }
      this.dizzyUntil = this.tick + 240
    }

    h.still = speed < 0.5 ? h.still + 1 : 0
    if (h.still === 150) {
      this.say(hangLines, 150)
    }
    if (speed > 22 && this.tick >= this.speechEnd) {
      this.say(fastLines, 70)
    }
  }

  release(): void {
    if (this.state !== 'dragging') return
    const h = this.held
    if (!h.moved) {
      this.say(clickLines, 90)
      this.start('dance', 96)
      this.state = 'walking'
      this.render()
      return
    }
    this.refresh()
    this.moveTo({ x: this.origin.x, y: this.origin.y + this.m.hangUp })
    this.state = 'falling'
    this.fall = {
      kind: 'none',
      vx: 0,
      vy: 0,
      spin: 0,
      spinV: 0,
      bounces: 0,
      rotor: 0,
      stuck: 0,
      lastY: Infinity,
    }
    if (Math.hypot(h.v.x, h.v.y) > 8) {
      this.fall.kind = 'tumble'
      this.fall.vx = clamp(h.v.x, -26, 26)
      this.fall.vy = clamp(h.v.y, -22, 24)
      this.fall.spin = h.swing
      this.fall.spinV = Math.sign(this.fall.vx || 1) * (6 + Math.abs(this.fall.vx) * 0.4)
      this.view.mirrored = this.fall.vx > 0
      this.say(throwLines, 80)
      this.render()
      return
    }
    this.fall.kind = pick(['balloon', 'copter', 'rocket'] as const)
    switch (this.fall.kind) {
      case 'balloon':
        this.say(balloonLines, 110)
        break
      case 'copter':
        this.say(copterLines, 110)
        break
      case 'rocket':
        this.say(rocketLines, 110)
        this.launchRocket()
        break
    }
    this.render()
  }

  // --- Falling & Landing ---

  private keepOnScreen(x: number, area: Rect): number {
    return clamp(
      x,
      area.x - this.m.petW / 2 + edgeMargin,
      rectMaxX(area) - this.m.petW / 2 - edgeMargin,
    )
  }

  private launchRocket(): void {
    const mid = this.frameMid()
    const area = this.visibleArea(mid)
    const noseRight = mid.x < rectMidX(area)
    const room =
      (noseRight ? rectMaxX(area) - rectMaxX(this.frame()) : this.origin.x - area.x) +
      this.m.petW / 2
    const height = Math.max(this.origin.y + this.m.rocketLift - area.y, 1)
    const course = rocketCourse(room, height)
    const weave = Math.min(rocketWeave, 110 - course)
    this.flight = {
      frame: -rocketWeaveFrames / 4,
      course,
      heading: course - weave,
      noseRight,
      origin: { ...this.origin },
    }
    this.placeSmoke(mid)
  }

  private stepFall(): void {
    const f = this.fall
    let o = { ...this.origin }
    let lift = 0
    if (f.kind === 'rocket') {
      o = { ...this.flight.origin }
      lift = this.m.rocketLift
    }
    const before = o.y
    switch (f.kind) {
      case 'balloon':
      case 'copter': {
        f.vy = Math.max(f.vy - 0.3, f.kind === 'balloon' ? -2 : -2.6)
        const area = this.visibleArea({ x: o.x + this.m.petW / 2, y: o.y + 20 })
        o.x = this.keepOnScreen(
          o.x + 1.3 * Math.sin(this.tick * 0.045),
          area,
        )
        break
      }
      case 'tumble':
        o = this.stepTumble(o)
        break
      case 'rocket':
        o = this.stepRocket(o)
        break
      default:
        f.vy = Math.max(f.vy - 0.8, -14)
        break
    }
    o.y += f.vy

    const footX = o.x + rectMidX(this.m.petBox)
    f.stuck = before < f.lastY - 0.5 ? 0 : f.stuck + 1
    f.lastY = before
    if (f.stuck > 120) {
      const feet = { x: footX, y: before + lift }
      const r = this.homeRect()
      if (r) {
        this.pos = distanceAround(feet, r, this.m)
      }
      this.beginLanding(feet)
      return
    }

    for (const w of this.perches) {
      const r = this.usable(w.frame)
      if (
        !rectEmpty(r) &&
        this.hasRoof(r) &&
        footX >= r.x + this.m.corner &&
        footX <= rectMaxX(r) - this.m.corner &&
        before + lift >= rectMaxY(r) &&
        o.y + lift <= rectMaxY(r)
      ) {
        const [lf, lw] = edgeLengths(r, this.m)
        this.homeWindow = w.id
        this.pos = lf + lw + (rectMaxX(r) - this.m.corner - footX)
        this.beginLanding({ x: footX, y: rectMaxY(r) })
        return
      }
    }

    const feet = { x: footX, y: o.y + lift }
    const body = { x: feet.x, y: feet.y + this.m.petBox.h / 2 }
    const found = this.perchAt(body)
    let r: Rect
    let id: string | null = null
    if (found) {
      id = found.id
      r = found.r
    } else {
      r = this.visibleArea(body)
    }

    if (feet.y <= r.y) {
      this.homeWindow = id
      if (!found) {
        this.homeScreen = r
      }
      this.pos = distanceAround({ x: feet.x, y: r.y }, r, this.m)
      this.beginLanding({ x: feet.x, y: r.y })
    } else if (f.kind === 'rocket') {
      this.placeRocket(o, r.y)
    } else {
      this.moveTo(o)
    }
  }

  private stepTumble(o: Point): Point {
    const f = this.fall
    const half = 28 * this.m.K
    f.vy = Math.max(f.vy - 0.7, -24)
    o.x += f.vx
    f.spin += f.spinV
    const middle = { x: this.frameMid().x, y: this.origin.y + half }
    const area = this.visibleArea(middle)
    const left = area.x - this.m.petW / 2 + half
    const right = rectMaxX(area) - this.m.petW / 2 - half

    if (o.x < left || o.x > right) {
      const wall = o.x < left ? area.x : rectMaxX(area)
      o.x = clamp(o.x, left, right)
      f.vx *= -0.75
      f.spinV *= -1
      this.bounce({ x: wall, y: o.y + half })
    }
    if (o.y + f.vy + this.m.petBox.h > rectMaxY(area) && f.vy > 0) {
      f.vy *= -0.5
      this.bounce({ x: middle.x, y: rectMaxY(area) })
    }
    const ground = this.groundBelow(middle)
    if (o.y + f.vy <= ground && f.vy < -5 && f.bounces < 3) {
      f.bounces++
      o.y = ground
      f.vy *= -0.6
      f.vx *= 0.8
      f.spinV *= 0.8
      this.bounce({ x: middle.x, y: ground })
    }
    return o
  }

  private bounce(at: Point): void {
    this.say(bounceLines, 45)
    for (let i = 0; i < 6; i++) {
      this.addPuff(at, between(-2.5, 2.5), between(-0.5, 1.5), between(0.5, 0.9))
    }
  }

  private stepRocket(o: Point): Point {
    const f = this.flight
    f.frame++
    const belly = { x: o.x + this.m.petW / 2, y: o.y + this.m.rocketLift }
    const area = this.visibleArea(belly)
    const found = this.perchAt(belly)
    const ground = found ? found.r.y : area.y

    const room = f.noseRight
      ? rectMaxX(area) - edgeMargin - belly.x
      : belly.x - area.x - edgeMargin
    const height = belly.y - ground
    let target = 95.0
    if (room >= 200) {
      target = rocketCourse(room, height)
    }
    f.course += (target - f.course) * 0.08
    const weave = Math.min(rocketWeave, 110 - f.course)
    let heading =
      f.course + weave * Math.sin((2 * Math.PI * f.frame) / rocketWeaveFrames)
    const closeness = clamp(height / rocketGlideZone, 0, 1)
    if (closeness < 1) {
      heading = Math.min(heading * closeness, 45 * closeness)
    }
    f.heading = heading
    const speed = rocketSpeed * (0.5 + 0.5 * closeness)
    o.x = this.keepOnScreen(
      o.x + (f.noseRight ? 1 : -1) * speed * Math.cos(radians(heading)),
      area,
    )
    this.fall.vy = -speed * Math.sin(radians(heading))
    if (closeness < 1) {
      this.fall.vy = Math.min(this.fall.vy, -1.8)
    }
    return o
  }

  private placeRocket(origin: Point, ground: number): void {
    this.flight.origin = { ...origin }
    const y = Math.max(origin.y, ground)
    this.moveTo({ x: origin.x, y })
    this.view.dropBy = y - origin.y
  }

  private beginLanding(feet: Point): void {
    const kind = this.fall.kind
    this.land = {
      kind,
      frame: 0,
      feet: { ...feet },
      origin: { ...this.origin },
      heading: 0,
    }
    this.fall.kind = 'none'
    this.fall.vy = 0
    this.state = 'landing'

    if (kind === 'rocket') {
      this.land.origin = {
        x: this.flight.origin.x,
        y: feet.y - this.m.rocketLift,
      }
      this.land.heading = this.flight.heading
      this.placeRocket(this.land.origin, feet.y)
      this.render()
      return
    }

    if (kind === 'tumble') {
      this.dizzyUntil = this.tick + 260
      this.say(crashLines, 110)
    } else if (kind === 'balloon') {
      this.say(deflateLines, 60)
    }

    const hard = kind === 'none' || kind === 'tumble'
    const count = hard ? 8 : 5
    for (let i = 0; i < count; i++) {
      const side = i % 2 === 0 ? 1 : -1
      this.addPuff(
        { x: feet.x + side * 14, y: feet.y + 2 },
        side * between(1, kind === 'none' ? 3.0 : 2.0),
        between(0.2, 0.9),
        between(0.5, 0.9),
      )
    }
    this.land.origin = { x: feet.x - rectMidX(this.m.petBox), y: feet.y }
    this.view.dropBy = 0
    this.moveTo(this.land.origin)
    this.render()
  }

  private stepLanding(): void {
    const l = this.land
    l.frame++
    const f = l.frame
    switch (l.kind) {
      case 'none':
        if (f < 6) this.view.squash = 1 - (0.3 * f) / 6
        else if (f < 14) this.view.squash = 0.7 + (0.42 * (f - 6)) / 8
        else this.view.squash = Math.max(1, 1.12 - (0.12 * (f - 14)) / 10)
        break
      case 'tumble':
        this.view.squash =
          f < 5 ? 1 - (0.3 * f) / 5 : Math.min(1, 0.7 + (0.3 * (f - 5)) / 8)
        break
      case 'balloon':
      case 'copter':
        this.view.squash =
          f < 6 ? 1 - (0.15 * f) / 6 : Math.min(1, 0.85 + (0.15 * (f - 6)) / 10)
        break
      case 'rocket':
        this.stepRocketLanding()
        break
    }
    this.render()
    if (l.frame >= landingFrames[l.kind]) {
      this.finishLanding()
    }
  }

  private stepRocketLanding(): void {
    const l = this.land
    const ahead = this.flight.noseRight ? 1 : -1
    this.view.rotation = 0
    if (l.frame <= rocketSkid) {
      const t = l.frame / rocketSkid
      l.origin.x = this.keepOnScreen(
        l.origin.x + ahead * rocketSpeed * 0.5 * (1 - t),
        this.visibleArea(l.feet),
      )
      this.placeRocket(l.origin, l.feet.y)
      this.view.rotation = ahead * l.heading * (1 - t)
      if (l.frame % 3 === 0) {
        this.addPuff(
          {
            x: l.origin.x + this.m.petW / 2 - ahead * 40,
            y: l.origin.y + this.m.rocketLift + 2,
          },
          -ahead * between(0.5, 1.8),
          between(0.3, 1),
          between(0.5, 0.9),
        )
      }
    }
    if (l.frame === 50) {
      const center = {
        x: l.origin.x + this.m.petW / 2,
        y: l.origin.y + this.m.rocketLift + 14,
      }
      for (let i = 0; i < 14; i++) {
        const a = between(0, 2 * Math.PI)
        const v = between(1.2, 3)
        this.addPuff(
          { x: center.x + Math.cos(a) * 20, y: center.y + Math.sin(a) * 6 },
          Math.cos(a) * v,
          Math.abs(Math.sin(a)) * v * 0.6,
          between(0.9, 1.4),
        )
      }
    }
  }

  private finishLanding(): void {
    let feet = this.land.feet
    if (this.land.kind === 'rocket') {
      let x = (this.m.boxX + 10) * this.m.S + this.m.petBox.w / 2
      if (this.view.mirrored) {
        x = this.m.petW - x
      }
      feet = { x: this.land.origin.x + x, y: this.land.origin.y + this.m.rocketLift }
    }
    this.view.squash = 1
    this.view.dropBy = 0
    this.view.rotation = 0
    this.land.kind = 'none'
    this.state = 'walking'
    this.moveDir = 0
    this.strollTicks = 90
    this.say(landLines, 80)
    this.start('dance', 60)
    const r = this.homeRect()
    if (r) {
      this.pos = distanceAround(feet, r, this.m)
      const res = spot(this.pos, r, this.hasRoof(r), this.m)
      this.side = res.side
      const offset = sideFeet(this.side, this.m)
      this.moveTo({ x: res.feet.x - offset.x, y: res.feet.y - offset.y })
    }
    this.render()
  }

  // --- Smoke ---

  private placeSmoke(q: Point): void {
    const i = this.screenAt(q)
    if (i >= this.screens.length) return
    this.smoke = {
      puffs: [],
      frame: this.screens[i].frame,
      visible: true,
    }
    this.needsSmokeRedraw = true
  }

  private hideSmoke(): void {
    if (this.smoke.visible) {
      this.smoke.visible = false
      this.smoke.puffs = []
      this.needsSmokeRedraw = true
    }
  }

  private addPuff(at: Point, vx: number, vy: number, size: number): void {
    if (!this.smoke.visible) {
      this.placeSmoke(at)
    }
    this.smoke.puffs.push({
      at: { x: at.x - this.smoke.frame.x, y: at.y - this.smoke.frame.y },
      age: 0,
      size,
      vx,
      vy,
    })
    this.needsSmokeRedraw = true
  }

  private updateSmoke(): void {
    const s = this.smoke
    if (!s.visible) return

    for (const q of s.puffs) {
      q.age++
      q.at.x += q.vx
      q.at.y += q.vy + 0.25
      q.vx *= 0.92
      q.vy *= 0.92
    }
    s.puffs = s.puffs.filter((q) => q.age < smokeLife)

    const riding = this.state === 'falling' && this.fall.kind === 'rocket'
    if (riding && this.tick % 2 === 0) {
      let x = (this.m.rocketX + 31) * this.m.S
      const y = (this.m.rocketY + 3) * this.m.S + this.m.S / 2
      if (this.view.mirrored) {
        x = this.m.petW - x
      }
      const a = radians(this.view.rotation)
      const dx = x - this.m.rocketPivot.x
      const dy = y - this.m.rocketPivot.y
      const tx = this.m.rocketPivot.x + dx * Math.cos(a) - dy * Math.sin(a)
      const ty = this.m.rocketPivot.y + dx * Math.sin(a) + dy * Math.cos(a)
      const o = this.flight.origin
      this.addPuff(
        {
          x: o.x + tx + between(-2, 2),
          y: o.y + this.m.petH - ty + between(-2, 2),
        },
        0,
        0,
        between(0.8, 1.2),
      )
    }

    if (s.puffs.length === 0 && !riding && this.state !== 'landing') {
      this.hideSmoke()
    } else if (this.tick % 2 === 0 || s.puffs.length > 0) {
      this.needsSmokeRedraw = true
    }
  }

  // --- Render State ---

  render(): void {
    if (this.tick % 30 === 0 && Math.random() < 0.2) {
      this.blinkUntil = this.tick + 9
    }
    const v = this.view
    const pose = this.computePose()

    const riding = this.state === 'falling' && this.fall.kind === 'rocket'
    const touching = this.state === 'landing' && this.land.kind === 'rocket'
    const hanging = this.state === 'dragging' && this.held.moved
    let at = { x: this.m.boxX, y: this.m.boxY }
    v.sprites = []

    if (riding) {
      at.y = this.m.rocketY - 13
      v.sprites = [
        rocketArt,
        Math.floor(this.tick / 5) % 2 === 0 ? flameBig : flameSmall,
      ]
    } else if (touching) {
      at.y = this.m.rocketY - 13
      const t = clamp((this.land.frame - rocketSkid) / 16, 0, 1)
      if (t > 0) {
        const ground = this.m.rocketY + rocketArt.length - 14
        at = {
          x: this.m.boxX + 10 * t,
          y: at.y + (ground - at.y) * t - Math.sin(Math.PI * t) * 4,
        }
      }
      if (this.land.frame < 50) {
        v.sprites.push(rocketArt)
      }
      if (this.land.frame < 18) {
        v.sprites.push(flameSmall)
      }
    } else if (hanging) {
      at.y -= this.m.hangUp / this.m.S
    } else if (this.state === 'falling' && this.fall.kind === 'tumble') {
      at.y -= 4
    }

    v.actorAt = { x: at.x * this.m.S, y: at.y * this.m.S }
    v.actorBehind = riding || (touching && this.land.frame <= rocketSkid)

    v.pivot = null
    const middle = rectMid(this.m.petBox)
    if (touching) {
      v.pivot = this.m.rocketPivot
      v.mirrored = this.flight.noseRight
    } else if (riding) {
      v.pivot = this.m.rocketPivot
      v.mirrored = this.flight.noseRight
      v.rotation = v.mirrored ? this.flight.heading : -this.flight.heading
    } else if (hanging) {
      v.pivot = this.m.hangPoint
      v.rotation = this.held.swing
    } else if (this.state === 'falling') {
      v.pivot = middle
      v.rotation = 0
      if (this.fall.kind === 'tumble') {
        v.pivot = { x: middle.x, y: middle.y - 4 * this.m.S }
        v.rotation = this.fall.spin % 360
      } else if (this.fall.kind === 'balloon' || this.fall.kind === 'copter') {
        v.rotation = 7 * Math.cos(this.tick * 0.045)
      }
    } else if (this.state !== 'walking') {
      v.rotation = 0
    } else if (this.leap.frame === 0) {
      v.rotation = sideRotation(this.side)
    }

    if (this.moveDir !== 0 && this.state === 'walking') {
      v.mirrored = (this.moveDir > 0) !== (this.side === 'roof')
    }
    if (this.state === 'walking' && this.antic === 'dance') {
      v.mirrored = Math.floor(this.tick / 20) % 2 === 0
    }

    this.aimEyes(pose)
    v.pose = pose

    v.bubble = ''
    if (this.tick < this.speechEnd) {
      v.bubble = this.speech
    } else if (this.sleeping) {
      v.bubble = ['z', 'z z', 'z z Z'][Math.floor(this.tick / 40) % 3]
    }
    v.bubbleY = this.m.petBox.y - 24 * this.m.K
    if (pose.desk === 'bug') {
      v.bubbleY = this.m.petBox.y - 42 * this.m.K
    }
    const kind = this.state === 'landing' ? this.land.kind : this.fall.kind
    if (hanging || kind === 'balloon' || kind === 'copter') {
      v.bubbleY = 4
    }

    this.needsPetRedraw = true
  }

  private aimEyes(pose: Pose): void {
    const upright = this.side === 'floor' || this.side === 'roof'
    if (pose.desk !== 'none') {
      pose.look = { x: -1, y: 0 }
    } else if (pose.walk !== null && pose.prop === 'laptop') {
      pose.look = { x: -0.7, y: 0.9 }
    } else if (
      this.state === 'falling' ||
      (this.state === 'walking' && !upright)
    ) {
      pose.look = { x: -0.6, y: 0 }
    } else {
      const dx = this.mouse.x - this.frameMid().x
      const dy = this.mouse.y - this.origin.y - 30
      const length = Math.max(Math.hypot(dx, dy), 60)
      pose.look = {
        x: (this.view.mirrored ? -dx : dx) / length,
        y: -dy / length,
      }
    }
  }

  computePose(): Pose {
    const t = this.tick
    const wave = Math.sin(t * 0.25)
    const slow = Math.sin(t * 0.06)
    const pose = createDefaultPose(t)
    pose.hair = 0.15 * slow
    pose.eyesOpen = !this.sleeping && this.tick >= this.blinkUntil
    pose.dizzy = this.tick < this.dizzyUntil && !this.sleeping

    switch (this.state) {
      case 'dragging':
        this.poseHeld(pose, wave, slow)
        break
      case 'falling':
        this.poseComingDown(pose, this.fall.kind, 0, wave, slow)
        break
      case 'landing':
        this.poseComingDown(pose, this.land.kind, this.land.frame, wave, slow)
        break
      case 'walking':
        if (this.leap.frame > 0) {
          pose.armL = -50
          pose.armR = -50
          pose.kick = 1
          pose.flap = wave
          pose.hair = 0.8
          pose.mouth = 'open'
        } else if (this.sleeping) {
          pose.worm = 0.1 + 0.08 * slow
          pose.mouth = 'sleepy'
        } else if (this.moveDir !== 0) {
          this.poseWalk(pose)
        } else {
          this.poseAntic(pose, wave, slow)
        }
        break
    }
    return pose
  }

  private poseHeld(pose: Pose, wave: number, slow: number): void {
    const h = this.held
    if (!h.moved) {
      pose.brow = 1
      return
    }
    pose.pull = h.pull
    pose.flap = clamp(h.swing / 40, -1, 1)
    pose.tilt = -h.swing * 0.15
    if (h.still > 150) {
      pose.prop = 'chai'
      pose.armL = 5 + 12 * slow
      pose.kick = 0.4 * slow
      pose.brow = 1
    } else if (Math.hypot(h.v.x, h.v.y) > 6) {
      const fast = Math.sin(this.tick * 0.6)
      pose.armL = -40 + 35 * fast
      pose.armR = -40 - 35 * fast
      pose.kick = fast
      pose.mouth = 'open'
    } else {
      pose.armL = 35 + 8 * wave
      pose.armR = 35 - 8 * wave
      pose.kick = clamp(h.swingV * 0.4, -1, 1)
      pose.brow = 1
    }
  }

  private poseComingDown(
    pose: Pose,
    kind: Glide,
    frame: number,
    wave: number,
    slow: number,
  ): void {
    const inAir = this.state === 'falling'
    const f = frame
    if (kind === 'rocket' && frame <= rocketSkid) {
      pose.seated = true
      pose.armL = 20
      pose.armR = 20
      pose.hair = 0.9 + 0.3 * wave
      pose.flap = wave
      pose.kick = 0.4 * wave
    } else if (kind === 'balloon') {
      if (inAir) {
        pose.puff =
          Math.min(1, this.fall.vy < -1.9 ? 1 : -this.fall.vy / 2) + 0.04 * wave
      } else {
        pose.puff = Math.max(0, 1 - f / 50) * (0.9 + 0.1 * Math.sin(f * 1.3))
        pose.tilt = f < 50 ? 8 * Math.sin(f * 0.9) : 0
      }
      pose.armL = 30 + 8 * slow
      pose.armR = 30 - 8 * slow
      pose.kick = 0.6 * slow
      pose.mouth = 'smirk'
    } else if (kind === 'copter') {
      const power = inAir ? 1 : Math.max(0, 1 - f / 50)
      this.fall.rotor += 0.7 * power
      pose.seated = true
      pose.rotor = this.fall.rotor
      pose.armL = 20
      pose.armR = 20
      pose.hair = 0.6 * power * wave
      pose.kick = 0.4 * slow
    } else if (inAir) {
      pose.armL = -50 + 15 * wave
      pose.armR = -50 - 15 * wave
      pose.kick = wave
      pose.flap = wave
      pose.hair = wave
      pose.mouth = 'open'
    } else if (kind === 'tumble') {
      pose.worm = frame < 70 ? 0 : 0.4
    } else {
      pose.armL = -20
      pose.armR = -20
      pose.mouth = 'smirk'
      pose.hair = wave
    }
  }

  private poseWalk(pose: Pose): void {
    const stride = Math.cos(this.walkPhase)
    pose.walk = this.walkPhase
    pose.bob = 1.6 * Math.abs(Math.sin(this.walkPhase))
    pose.tilt = 3 * stride
    pose.flap = 0.5 + 0.4 * stride
    pose.hair = 0.35 + 0.35 * stride
    if (this.strolling && this.side !== 'ceiling') {
      pose.prop = 'laptop'
      pose.armL = 12 + 10 * Math.sin(this.tick * 0.6)
      pose.armR = 70
    } else {
      pose.armL = 75 - 32 * stride
      pose.armR = 75 - 32 * stride
    }
  }

  private poseAntic(pose: Pose, wave: number, slow: number): void {
    const t = this.tick
    const since = this.tick - this.anticStart
    switch (this.antic) {
      case 'coding': {
        const fast = Math.sin(t * 1.1)
        pose.seated = true
        if (since < bugAt) {
          pose.desk = 'code'
          pose.armL = -14 + 7 * Math.sin(t * 0.6)
          pose.armR = 60
          pose.brow = slow > 0.6 ? 1.0 : 0
        } else if (since < fixAt) {
          pose.desk = 'bug'
          pose.armL = -50
          pose.armR = -50
          pose.mouth = 'open'
          pose.puff = 0.3 + 0.05 * fast
          pose.tilt = 3 * fast
        } else if (since < doneAt) {
          pose.desk = 'code'
          pose.armL = -14 + 12 * fast
          pose.armR = 60
          pose.hair = 0.3 * fast
          pose.kick = fast
          pose.time *= 3
        } else {
          pose.desk = 'done'
          pose.armL = -55 + 20 * wave
          pose.armR = -55 - 20 * wave
          pose.mouth = 'smirk'
          pose.hair = wave
          pose.shades = Math.min((since - doneAt) / 40, 1)
        }
        break
      }
      case 'dance':
        pose.armL = -20 + 50 * wave
        pose.armR = -20 - 50 * wave
        pose.kick = wave
        pose.flap = wave
        pose.hair = -wave
        pose.bob = 2 * Math.abs(wave)
        pose.tilt = 8 * wave
        break
      case 'chaiBreak':
        pose.prop = 'chai'
        pose.armL = 5 + 12 * slow
        pose.mouth = slow < -0.3 ? 'open' : 'smirk'
        break
      case 'onLaptop':
        pose.seated = true
        pose.prop = 'laptop'
        pose.armL = 25 + 10 * Math.sin(t * 0.6)
        pose.brow = slow > 0.5 ? 1.0 : 0
        break
      case 'inChair':
        pose.seated = true
        pose.armL = 50
        pose.armR = 20
        pose.kick = wave * 0.7
        pose.brow = 0.5 + 0.5 * slow
        break
      case 'coolShades':
        pose.shades = Math.min(since / 70, 1)
        if (since > 70) {
          pose.mouth = 'smirk'
          pose.armR = 20
        }
        break
      case 'hairFlip':
        pose.tilt = 14 * wave
        pose.hair = -1.6 * Math.cos(t * 0.25)
        pose.mouth = 'smirk'
        pose.armR = -60
        pose.eyesOpen = false
        break
      default:
        pose.tilt = 2 * slow
        pose.brow = Math.sin(t * 0.02) > 0.8 ? 1.0 : 0
        break
    }
  }

  /**
   * Tight hit box in canvas top-left coordinates so pointer events only catch Mini Me's body,
   * letting clicks pass straight through the empty areas around him.
   */
  getLocalHitRect(): Rect {
    const m = this.m
    const pose = this.view.pose
    const riding = this.state === 'falling' && this.fall.kind === 'rocket'
    const touching = this.state === 'landing' && this.land.kind === 'rocket'
    if (riding || touching) {
      return {
        x: m.rocketX * m.S - 2 * m.S,
        y: (m.rocketY - 6) * m.S,
        w: 33 * m.S,
        h: 19 * m.S,
      }
    }

    const base = { ...m.petBox }
    const xPad = pose.desk !== 'none' ? 7 * m.S : 2 * m.S
    const yTopPad = pose.rotor !== null || pose.puff > 0.15 ? 8 * m.S : 4 * m.S

    if (this.state === 'dragging' && this.held.moved) {
      return {
        x: base.x - 3 * m.S,
        y: base.y - m.hangUp - 6 * m.S,
        w: base.w + 6 * m.S,
        h: base.h + m.hangUp + 6 * m.S,
      }
    }

    if (this.side === 'ceiling' && this.state === 'walking' && this.leap.frame === 0) {
      return {
        x: base.x - xPad,
        y: 0,
        w: base.w + xPad * 2,
        h: base.h + 6 * m.S,
      }
    }

    if (this.side === 'leftWall' && this.state === 'walking' && this.leap.frame === 0) {
      return {
        x: 0,
        y: m.petH - base.w - 2 * m.S,
        w: base.h + 6 * m.S,
        h: base.w + 4 * m.S,
      }
    }

    if (this.side === 'rightWall' && this.state === 'walking' && this.leap.frame === 0) {
      return {
        x: m.petW - base.h - 6 * m.S,
        y: m.petH - base.w - 2 * m.S,
        w: base.h + 6 * m.S,
        h: base.w + 4 * m.S,
      }
    }

    return {
      x: base.x - xPad,
      y: Math.max(0, base.y - yTopPad),
      w: base.w + xPad * 2,
      h: base.h + yTopPad,
    }
  }
}
