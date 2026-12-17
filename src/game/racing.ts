import * as THREE from 'three'
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js'
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js'
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js'
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js'
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js'
import type { GraphicsQuality } from './presentation'
import { createRaceCar, type CarRig } from './carModels'
import {
  type CarNetState,
  type HostRaceSnapshot,
  type LobbyState,
  PLAYER_PALETTE,
  type RaceMultiplayerSession,
} from './raceMultiplayer'
import { createRacingAudio } from './racingAudio'
import { buildTrack, TRACKS, type TrackId } from './racetracks'

export type RaceDifficulty = 'competitive' | 'ruthless' | 'nightmare'

export interface RacingInput {
  keys: Set<string>
  throttle: number
  brake: number
  steer: number
  nitro: boolean
  drift: boolean
  cameraToggle: boolean
  resetCar: boolean
}

export interface RaceStanding {
  id: string
  name: string
  color: string
  isPlayer: boolean
  isHuman?: boolean
  position: number
  lap: number
  finished: boolean
  finishTime: number | null
  bestLap: number | null
}

export interface RaceCarDot {
  x: number
  y: number
  isPlayer: boolean
  color: string
}

export interface RacingHud {
  trackName: string
  laps: number
  lap: number
  position: number
  totalCars: number
  speedKmh: number
  gear: number
  rpm: number
  nitro: number
  drifting: boolean
  boosting: boolean
  drafting: boolean
  offTrack: boolean
  countdown: number
  raceTime: number
  currentLapTime: number
  bestLapTime: number | null
  wrongWay: boolean
  finished: boolean
  standings: RaceStanding[]
  minimapPath: string
  carDots: RaceCarDot[]
  cameraMode: string
  fps: number
  roomCode?: string
}

export interface RacingMultiplayerBridge {
  session: RaceMultiplayerSession
  lobby: LobbyState
  onLobbyClosed?: (reason: string) => void
}

interface RacerSpec {
  id: string
  name: string
  colorHex: number
  cssColor: string
  skill: number
  aggression: number
  laneBias: number
}

const AI_RIVALS: RacerSpec[] = [
  { id: 'ai-1', name: 'APEX-01', colorHex: 0xff5236, cssColor: '#ff5236', skill: 1.0, aggression: 0.95, laneBias: -0.2 },
  { id: 'ai-2', name: 'VORTEX', colorHex: 0xffbe3d, cssColor: '#ffbe3d', skill: 0.985, aggression: 0.9, laneBias: 0.25 },
  { id: 'ai-3', name: 'SPECTRE', colorHex: 0xa78bfa, cssColor: '#a78bfa', skill: 0.965, aggression: 0.85, laneBias: -0.35 },
  { id: 'ai-4', name: 'KINETIX', colorHex: 0x38bdf8, cssColor: '#38bdf8', skill: 0.945, aggression: 0.8, laneBias: 0.4 },
  { id: 'ai-5', name: 'RAZOR', colorHex: 0xf472b6, cssColor: '#f472b6', skill: 0.925, aggression: 0.75, laneBias: 0.0 },
]

interface CarState {
  id: string
  name: string
  cssColor: string
  colorHex: number
  isPlayer: boolean
  isHuman: boolean
  isRemote: boolean
  spec: RacerSpec | null
  rig: CarRig
  pos: THREE.Vector3
  vel: THREE.Vector3
  yaw: number
  steerVisual: number
  wheelSpin: number
  nitro: number
  boosting: boolean
  drifting: boolean
  drafting: boolean
  offTrack: boolean
  braking: boolean
  kerbRumble: number
  brakeHeat: number
  gear: number
  prevGear: number
  rpmNorm: number
  lat: number
  hintIndex: number
  lastS: number
  totalDist: number
  lap: number
  lapStartTime: number
  bestLap: number | null
  finished: boolean
  finishTime: number | null
  aiLane: number
  aiBoostTimer: number
  aiStuckTimer: number
  skidCooldown: number
  smokeCooldown: number
}

const DIFFICULTY_MULT: Record<RaceDifficulty, { pace: number; grip: number; nitroGain: number }> = {
  competitive: { pace: 0.89, grip: 0.91, nitroGain: 0.65 },
  ruthless: { pace: 0.975, grip: 1.0, nitroGain: 1.0 },
  nightmare: { pace: 1.035, grip: 1.06, nitroGain: 1.25 },
}

const GEAR_MAX_SPEEDS = [16, 26, 37, 48, 59, 86] as const
const CAMERA_MODES = ['CHASE', 'CLOSE', 'HOOD'] as const

const SPEED_GRADING_SHADER = {
  uniforms: {
    tDiffuse: { value: null },
    speedFactor: { value: 0 },
    boost: { value: 0 },
  },
  vertexShader:
    'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: `
    varying vec2 vUv;
    uniform sampler2D tDiffuse;
    uniform float speedFactor;
    uniform float boost;
    void main() {
      vec2 centered = vUv - 0.5;
      float radial = length(centered);
      float edgeMask = smoothstep(0.24, 0.78, radial);
      float chroma = (speedFactor * 0.0022 + boost * 0.0038) * edgeMask;
      vec2 dir = radial > 0.0001 ? centered / radial : vec2(0.0);
      float r = texture2D(tDiffuse, vUv + dir * chroma).r;
      float g = texture2D(tDiffuse, vUv).g;
      float b = texture2D(tDiffuse, vUv - dir * chroma).b;
      vec3 c = vec3(r, g, b);
      float vignette = smoothstep(0.28, 0.88, length(centered * vec2(1.06, 1.0)));
      c *= 1.0 - vignette * (0.22 + speedFactor * 0.14 + boost * 0.08);
      gl_FragColor = vec4(max(c, 0.0), 1.0);
    }
  `,
}

export function createRacingGame(
  host: HTMLElement,
  input: RacingInput,
  trackId: TrackId,
  difficulty: RaceDifficulty,
  updateHud: (hud: RacingHud) => void,
  initialQuality: GraphicsQuality,
  multiplayer?: RacingMultiplayerBridge,
) {
  const meta = TRACKS[trackId]
  const scene = new THREE.Scene()
  scene.background = new THREE.Color(meta.sky)
  scene.fog = new THREE.FogExp2(meta.fog, meta.fogDensity)

  const camera = new THREE.PerspectiveCamera(68, 1, 0.2, 760)
  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' })
  renderer.shadowMap.type = THREE.PCFSoftShadowMap
  renderer.toneMapping = THREE.ACESFilmicToneMapping
  renderer.toneMappingExposure = trackId === 'neon' ? 1.24 : 1.12
  host.appendChild(renderer.domElement)

  const hemi = new THREE.HemisphereLight(
    meta.ambientSky,
    meta.ambientGround,
    trackId === 'neon' ? 1.15 : 1.45,
  )
  const sun = new THREE.DirectionalLight(meta.sunColor, trackId === 'neon' ? 1.45 : 2.35)
  sun.position.set(-45, 70, 35)
  Object.assign(sun.shadow.camera, { left: -68, right: 68, top: 68, bottom: -68, near: 5, far: 220 })
  sun.shadow.bias = -0.0003
  sun.shadow.normalBias = 0.03
  scene.add(hemi, sun, sun.target)

  const track = buildTrack(trackId, scene)
  scene.background = track.skyTexture
  scene.backgroundIntensity = trackId === 'neon' ? 1.0 : 1.05

  const pmrem = new THREE.PMREMGenerator(renderer)
  const envTarget = pmrem.fromEquirectangular(track.skyTexture)
  pmrem.dispose()
  scene.environment = envTarget.texture
  scene.environmentIntensity = trackId === 'neon' ? 0.92 : 1.05

  const composer = new EffectComposer(renderer)
  const renderPass = new RenderPass(scene, camera)
  const bloomPass = new UnrealBloomPass(
    new THREE.Vector2(1, 1),
    trackId === 'neon' ? 0.56 : 0.3,
    0.36,
    trackId === 'neon' ? 0.86 : 1.04,
  )
  const gradingPass = new ShaderPass(SPEED_GRADING_SHADER)
  const outputPass = new OutputPass()
  composer.addPass(renderPass)
  composer.addPass(bloomPass)
  composer.addPass(gradingPass)
  composer.addPass(outputPass)

  const audio = createRacingAudio()
  audio.resume()

  const diffCfg = DIFFICULTY_MULT[difficulty]
  const cars: CarState[] = []

  const isMp = Boolean(multiplayer)
  const isHostMp = multiplayer?.session.isHost ?? true

  interface GridSlot {
    id: string
    name: string
    colorHex: number
    cssColor: string
    isPlayer: boolean
    isHuman: boolean
    isRemote: boolean
    spec: RacerSpec | null
    distBack: number
    lat: number
  }

  const gridSlots: GridSlot[] = []
  if (multiplayer) {
    const humans = multiplayer.lobby.players
    const aiFillCount = multiplayer.lobby.fillAi ? Math.max(0, 6 - humans.length) : 0
    const aiSpecs = AI_RIVALS.slice(0, aiFillCount)

    // AI pack lines up ahead, humans take the starting challenge behind/alongside in deterministic lobby order
    let slotIdx = 0
    aiSpecs.forEach((spec, idx) => {
      const pal = PLAYER_PALETTE[(humans.length + idx) % PLAYER_PALETTE.length]
      gridSlots.push({
        id: spec.id,
        name: spec.name,
        colorHex: pal.hex,
        cssColor: pal.css,
        isPlayer: false,
        isHuman: false,
        isRemote: !isHostMp,
        spec,
        distBack: 8 + slotIdx * 5.2,
        lat: slotIdx % 2 === 0 ? -3.1 : 3.1,
      })
      slotIdx++
    })

    humans.forEach((hp) => {
      const isMe = hp.peerId === multiplayer.session.localPeerId
      gridSlots.push({
        id: hp.peerId,
        name: isMe ? `YOU (${hp.name})` : hp.name,
        colorHex: hp.colorHex,
        cssColor: hp.cssColor,
        isPlayer: isMe,
        isHuman: true,
        isRemote: !isMe,
        spec: null,
        distBack: 8 + slotIdx * 5.2,
        lat: slotIdx % 2 === 0 ? -3.1 : 3.1,
      })
      slotIdx++
    })
  } else {
    AI_RIVALS.forEach((spec, idx) => {
      gridSlots.push({
        id: spec.id,
        name: spec.name,
        colorHex: spec.colorHex,
        cssColor: spec.cssColor,
        isPlayer: false,
        isHuman: false,
        isRemote: false,
        spec,
        distBack: 8 + idx * 5.2,
        lat: idx % 2 === 0 ? -3.1 : 3.1,
      })
    })
    gridSlots.push({
      id: 'player',
      name: 'YOU',
      colorHex: 0x35d6c5,
      cssColor: '#67eadb',
      isPlayer: true,
      isHuman: true,
      isRemote: false,
      spec: null,
      distBack: 34,
      lat: 3.1,
    })
  }

  for (const slot of gridSlots) {
    const startDist = track.totalLength - slot.distBack
    const proj = track.sampleAtDistance(startDist)
    const rig = createRaceCar(slot.colorHex, 0x11171c, slot.isPlayer)
    const startPos = proj.pos.clone().addScaledVector(proj.right, slot.lat)
    const yaw = Math.atan2(-proj.tangent.x, -proj.tangent.z)

    rig.root.position.copy(startPos)
    rig.root.rotation.set(0, yaw, 0)
    scene.add(rig.root)

    cars.push({
      id: slot.id,
      name: slot.name,
      cssColor: slot.cssColor,
      colorHex: slot.colorHex,
      isPlayer: slot.isPlayer,
      isHuman: slot.isHuman,
      isRemote: slot.isRemote,
      spec: slot.spec,
      rig,
      pos: startPos,
      vel: new THREE.Vector3(),
      yaw,
      steerVisual: 0,
      wheelSpin: 0,
      nitro: 100,
      boosting: false,
      drifting: false,
      drafting: false,
      offTrack: false,
      braking: false,
      kerbRumble: 0,
      brakeHeat: 0,
      gear: 1,
      prevGear: 1,
      rpmNorm: 0.22,
      lat: slot.lat,
      hintIndex: proj.index,
      lastS: proj.s,
      totalDist: startDist - track.totalLength,
      lap: 1,
      lapStartTime: 0,
      bestLap: null,
      finished: false,
      finishTime: null,
      aiLane: slot.lat,
      aiBoostTimer: 0,
      aiStuckTimer: 0,
      skidCooldown: 0,
      smokeCooldown: 0,
    })
  }

  const player = cars.find((c) => c.isPlayer) ?? cars[0]

  // Network sync maps for multiplayer interpolation
  const remoteNetStates = new Map<string, { state: CarNetState; receivedAt: number }>()
  let netSendTimer = 0

  if (multiplayer) {
    multiplayer.session.setCallbacks({
      onPeerState(peerId, state) {
        remoteNetStates.set(peerId, { state, receivedAt: performance.now() })
      },
      onHostSnapshot(snapshot) {
        if (Math.abs(countdown - snapshot.countdown) > 0.35) {
          countdown = snapshot.countdown
        }
        if (snapshot.countdown <= 0 && Math.abs(raceTime - snapshot.raceTime) > 0.35) {
          raceTime = snapshot.raceTime
        }
        const nowTs = performance.now()
        for (const netCar of snapshot.cars) {
          if (netCar.id === multiplayer.session.localPeerId) continue
          remoteNetStates.set(netCar.id, { state: netCar, receivedAt: nowTs })
        }
      },
      onPeerLeft(peerId) {
        const leftCar = cars.find((c) => c.id === peerId)
        if (leftCar && !leftCar.name.endsWith(' (LEFT)')) {
          leftCar.name = `${leftCar.name} (LEFT)`
        }
      },
      onClosed(reason) {
        multiplayer.onLobbyClosed?.(reason)
      },
    })
  }

  // Spark particles for wall scrapes & car bumps
  const sparkGeo = new THREE.BoxGeometry(0.14, 0.14, 0.35)
  const sparkMat = new THREE.MeshBasicMaterial({ color: 0xffb84d })
  const sparks: { mesh: THREE.Mesh; vel: THREE.Vector3; life: number }[] = []

  function spawnSparks(at: THREE.Vector3, count: number) {
    for (let i = 0; i < count; i++) {
      if (sparks.length > 90) break
      const m = new THREE.Mesh(sparkGeo, sparkMat)
      m.position.copy(at)
      scene.add(m)
      sparks.push({
        mesh: m,
        vel: new THREE.Vector3((Math.random() - 0.5) * 14, 3 + Math.random() * 6, (Math.random() - 0.5) * 14),
        life: 0.25 + Math.random() * 0.3,
      })
    }
  }

  // Persistent pooled rubber skid marks on asphalt (ring buffer)
  const SKID_POOL_SIZE = 180
  const skidGeo = new THREE.PlaneGeometry(0.32, 1.45)
  skidGeo.rotateX(-Math.PI / 2)
  const skidMat = new THREE.MeshBasicMaterial({
    color: 0x090b0f,
    transparent: true,
    opacity: 0.44,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  })
  const skidPool: THREE.Mesh[] = []
  for (let i = 0; i < SKID_POOL_SIZE; i++) {
    const m = new THREE.Mesh(skidGeo, skidMat)
    m.visible = false
    scene.add(m)
    skidPool.push(m)
  }
  let skidCursor = 0

  function placeSkidMark(pos: THREE.Vector3, quat: THREE.Quaternion) {
    const m = skidPool[skidCursor]
    skidCursor = (skidCursor + 1) % SKID_POOL_SIZE
    m.position.copy(pos)
    m.position.y += 0.025
    m.quaternion.copy(quat)
    m.visible = true
  }

  // Pooled tire smoke & off-track dust particles
  const SMOKE_POOL_SIZE = 64
  const smokeGeo = new THREE.IcosahedronGeometry(0.36, 1)
  interface SmokePuff {
    mesh: THREE.Mesh
    mat: THREE.MeshBasicMaterial
    vel: THREE.Vector3
    life: number
    maxLife: number
    active: boolean
  }
  const smokePool: SmokePuff[] = []
  for (let i = 0; i < SMOKE_POOL_SIZE; i++) {
    const mat = new THREE.MeshBasicMaterial({
      color: trackId === 'canyon' ? 0xd29c72 : 0xdce4ec,
      transparent: true,
      opacity: 0,
      depthWrite: false,
    })
    const mesh = new THREE.Mesh(smokeGeo, mat)
    mesh.visible = false
    scene.add(mesh)
    smokePool.push({
      mesh,
      mat,
      vel: new THREE.Vector3(),
      life: 0,
      maxLife: 0.6,
      active: false,
    })
  }
  let smokeCursor = 0

  function spawnSmoke(pos: THREE.Vector3, carVel: THREE.Vector3, dusty: boolean) {
    const puff = smokePool[smokeCursor]
    smokeCursor = (smokeCursor + 1) % SMOKE_POOL_SIZE
    puff.active = true
    puff.maxLife = dusty ? 0.55 : 0.48
    puff.life = puff.maxLife
    puff.mat.color.setHex(
      dusty ? (trackId === 'canyon' ? 0xc88856 : 0x8f968b) : 0xe4ebf2,
    )
    puff.mat.opacity = dusty ? 0.42 : 0.34
    puff.mesh.position.copy(pos)
    puff.mesh.position.y += 0.24
    puff.mesh.scale.setScalar(0.65)
    puff.mesh.visible = true
    puff.vel.set(
      carVel.x * 0.14 + (Math.random() - 0.5) * 2.2,
      1.2 + Math.random() * 1.4,
      carVel.z * 0.14 + (Math.random() - 0.5) * 2.2,
    )
  }

  let quality = initialQuality
  let cameraModeIdx = 0
  let paused = false
  let stopped = false
  let countdown = 3.2
  let lastCountdownBeep = 4
  let raceTime = 0
  let hudTimer = 0
  let fps = 60
  let lastTime = performance.now()
  let rafId = 0
  let playerThrottleInput = 0

  const camPos = new THREE.Vector3()
  const camLook = new THREE.Vector3()
  const initProj = track.sampleAtDistance(player.lastS)
  camPos.copy(player.pos).addScaledVector(initProj.tangent, -10).add(new THREE.Vector3(0, 4.2, 0))
  camLook.copy(player.pos).addScaledVector(initProj.tangent, 14)

  function resize() {
    const w = Math.max(1, host.clientWidth)
    const h = Math.max(1, host.clientHeight)
    const maxPx = quality === 'cinematic' ? 2560 * 1440 : quality === 'balanced' ? 1920 * 1080 : 1280 * 720
    const dpr = Math.min(
      quality === 'cinematic' ? 1.6 : quality === 'balanced' ? 1.2 : 1,
      devicePixelRatio,
      Math.sqrt(maxPx / (w * h)),
    )
    renderer.setPixelRatio(dpr)
    renderer.setSize(w, h)
    composer.setPixelRatio(dpr)
    composer.setSize(w, h)
    bloomPass.resolution.set(w, h)
    camera.aspect = w / h
    camera.updateProjectionMatrix()
  }

  function setQuality(value: GraphicsQuality) {
    quality = value
    const shadows = value !== 'performance'
    renderer.shadowMap.enabled = shadows
    sun.castShadow = shadows
    const mapSize = value === 'cinematic' ? 2048 : 1024
    if (sun.shadow.mapSize.x !== mapSize) {
      sun.shadow.map?.dispose()
      sun.shadow.map = null
      sun.shadow.mapSize.set(mapSize, mapSize)
    }
    bloomPass.enabled = value !== 'performance'
    bloomPass.strength =
      value === 'cinematic' ? (trackId === 'neon' ? 0.56 : 0.3) : trackId === 'neon' ? 0.36 : 0.18
    resize()
  }

  const observer = new ResizeObserver(resize)
  observer.observe(host)
  setQuality(initialQuality)

  const basisMat = new THREE.Matrix4()
  const targetQuat = new THREE.Quaternion()

  function computeStandings(): RaceStanding[] {
    const sorted = [...cars].sort((a, b) => {
      if (a.finished && b.finished) return (a.finishTime ?? 0) - (b.finishTime ?? 0)
      if (a.finished) return -1
      if (b.finished) return 1
      return b.totalDist - a.totalDist
    })
    return sorted.map((c, idx) => ({
      id: c.id,
      name: c.name,
      color: c.cssColor,
      isPlayer: c.isPlayer,
      isHuman: c.isHuman,
      position: idx + 1,
      lap: c.lap,
      finished: c.finished,
      finishTime: c.finishTime,
      bestLap: c.bestLap,
    }))
  }

  function emitHud(wrongWay: boolean) {
    const standings = computeStandings()
    const playerStanding = standings.find((s) => s.isPlayer) ?? standings[0]
    const playerSpeed = Math.hypot(player.vel.x, player.vel.z)
    updateHud({
      trackName: meta.name,
      laps: meta.laps,
      lap: player.lap,
      position: playerStanding.position,
      totalCars: cars.length,
      speedKmh: Math.round(playerSpeed * 3.6),
      gear: player.gear,
      rpm: Math.round(player.rpmNorm * 100),
      nitro: Math.round(player.nitro),
      drifting: player.drifting,
      boosting: player.boosting,
      drafting: player.drafting,
      offTrack: player.offTrack,
      countdown: Math.ceil(countdown),
      raceTime,
      currentLapTime: Math.max(0, raceTime - player.lapStartTime),
      bestLapTime: player.bestLap,
      wrongWay,
      finished: player.finished,
      standings,
      minimapPath: track.minimapPath,
      carDots: cars.map((c) => ({
        ...track.projectToMinimap(c.pos.x, c.pos.z),
        isPlayer: c.isPlayer,
        color: c.cssColor,
      })),
      cameraMode: CAMERA_MODES[cameraModeIdx],
      fps: Math.round(fps),
      roomCode: multiplayer?.lobby.code,
    })
  }

  function resetPlayerToTrack() {
    const proj = track.project(player.pos.x, player.pos.z, player.hintIndex)
    player.pos.copy(proj.pos)
    player.vel.set(0, 0, 0)
    player.yaw = Math.atan2(-proj.tangent.x, -proj.tangent.z)
    player.gear = 1
    player.prevGear = 1
    player.rpmNorm = 0.22
  }

  function updateTransmission(car: CarState, fwdSpeed: number) {
    const absSpeed = Math.max(0, fwdSpeed)
    let gear = 1
    for (let g = 0; g < GEAR_MAX_SPEEDS.length - 1; g++) {
      if (absSpeed > GEAR_MAX_SPEEDS[g]) gear = g + 2
    }
    const minGearSpeed = gear === 1 ? 0 : GEAR_MAX_SPEEDS[gear - 2] * 0.84
    const maxGearSpeed = GEAR_MAX_SPEEDS[gear - 1]
    const spanRatio = THREE.MathUtils.clamp((absSpeed - minGearSpeed) / Math.max(1, maxGearSpeed - minGearSpeed), 0, 1)
    let rpmNorm = 0.24 + spanRatio * 0.72 + (car.drifting ? 0.08 : 0) + (car.boosting ? 0.05 : 0)
    rpmNorm = THREE.MathUtils.clamp(rpmNorm, 0.22, 1.0)

    if (car.isPlayer && gear > car.prevGear) {
      audio.gearShift()
    }
    car.prevGear = gear
    car.gear = gear
    car.rpmNorm = rpmNorm
  }

  function stepCarPhysics(
    car: CarState,
    throttle: number,
    brake: number,
    steerInput: number,
    wantsNitro: boolean,
    wantsDrift: boolean,
    dt: number,
  ) {
    const proj = track.project(car.pos.x, car.pos.z, car.hintIndex)
    car.hintIndex = proj.index
    car.lat = proj.lateral

    // Track lap progression
    let ds = proj.s - car.lastS
    if (ds < -track.totalLength * 0.5) ds += track.totalLength
    else if (ds > track.totalLength * 0.5) ds -= track.totalLength
    car.totalDist += ds
    car.lastS = proj.s

    const completedLaps = Math.floor(Math.max(0, car.totalDist) / track.totalLength)
    const nextLap = Math.min(meta.laps, completedLaps + 1)
    if (completedLaps > car.lap - 1 && !car.finished) {
      const lapDur = raceTime - car.lapStartTime
      if (car.lap >= 1 && lapDur > 5) {
        car.bestLap = car.bestLap === null ? lapDur : Math.min(car.bestLap, lapDur)
      }
      car.lapStartTime = raceTime
      if (completedLaps >= meta.laps) {
        car.finished = true
        car.finishTime = raceTime
        if (car.isPlayer) audio.finish()
      } else {
        car.lap = nextLap
        if (car.isPlayer) audio.lap()
      }
    }

    const fwdX = -Math.sin(car.yaw)
    const fwdZ = -Math.cos(car.yaw)
    const rightX = Math.cos(car.yaw)
    const rightZ = -Math.sin(car.yaw)

    const fwdSpeed = car.vel.x * fwdX + car.vel.z * fwdZ
    const latSpeed = car.vel.x * rightX + car.vel.z * rightZ
    const absSpeed = Math.hypot(car.vel.x, car.vel.z)

    // Track surface: asphalt vs kerb strips vs off-track gravel/grass
    const absLat = Math.abs(proj.lateral)
    const onKerb = absLat >= meta.halfWidth - 0.15 && absLat <= meta.halfWidth + 1.1
    car.offTrack = absLat > meta.halfWidth + 1.1
    car.kerbRumble =
      (onKerb || car.offTrack) && absSpeed > 10
        ? THREE.MathUtils.clamp((absSpeed - 10) / 36, 0, 1) * (car.offTrack ? 0.65 : 1.0)
        : 0

    // Slipstream detection
    let drafting = false
    if (absSpeed > 22) {
      for (const other of cars) {
        if (other === car) continue
        let aheadDs = other.lastS - proj.s
        if (aheadDs < -track.totalLength * 0.5) aheadDs += track.totalLength
        else if (aheadDs > track.totalLength * 0.5) aheadDs -= track.totalLength
        if (aheadDs > 3 && aheadDs < 24 && Math.abs(other.lat - proj.lateral) < 2.3) {
          drafting = true
          break
        }
      }
    }
    car.drafting = drafting

    // Nitro handling (engages full boost thrust unless actively braking, so mobile 1-thumb Nitro works cleanly)
    car.boosting = wantsNitro && car.nitro > 4 && brake < 0.2
    const effectiveThrottle = car.boosting ? Math.max(throttle, 1) : throttle
    if (car.boosting) {
      car.nitro = Math.max(0, car.nitro - dt * 28)
    } else {
      const passiveGain = car.drifting && absSpeed > 18 ? 22 : car.drafting ? 8.5 : 4.2
      car.nitro = Math.min(100, car.nitro + dt * passiveGain)
    }

    const isDrifting = wantsDrift && absSpeed > 16
    car.drifting = isDrifting && Math.abs(latSpeed) > 3.2
    car.braking = brake > 0.1

    // Longitudinal forces
    const maxSpeedBase = car.isHuman ? 67.5 : 67.5 * (car.spec?.skill ?? 1) * diffCfg.pace
    let topSpeed = car.boosting ? maxSpeedBase * 1.21 : maxSpeedBase
    if (car.drafting) topSpeed *= 1.1
    let accel = 0
    if (effectiveThrottle > 0) {
      const speedRatio = THREE.MathUtils.clamp(fwdSpeed / topSpeed, 0, 1)
      const curveFactor = 1 - speedRatio * 0.62
      accel = effectiveThrottle * (car.boosting ? 47 : 31.5) * curveFactor * (car.drafting ? 1.14 : 1)
      if (!car.isHuman) {
        accel *= (car.spec?.skill ?? 1) * (0.94 + diffCfg.pace * 0.06)
      }
    }
    if (brake > 0) {
      if (fwdSpeed > 1.5) accel -= brake * 49
      else accel -= brake * 18
    }

    let nextFwd = fwdSpeed + accel * dt
    const dragCoeff = car.offTrack ? 1.55 : car.drafting ? 0.16 : 0.28
    nextFwd -= nextFwd * dragCoeff * dt
    nextFwd = THREE.MathUtils.clamp(nextFwd, -18, topSpeed)

    // Steering torque
    const speedSteerFactor =
      THREE.MathUtils.clamp(absSpeed / 9, 0.22, 1.0) * (1 - THREE.MathUtils.clamp(absSpeed / 125, 0, 0.34))
    const steerSign = fwdSpeed >= -0.5 ? 1 : -1
    const turnRate = (isDrifting ? 2.45 : 1.98) * speedSteerFactor
    car.yaw -= steerInput * turnRate * steerSign * dt

    const gripStrength = isDrifting ? 2.9 : car.offTrack ? 4.3 : 8.8
    const nextLat = latSpeed * Math.exp(-gripStrength * dt)

    const nFwdX = -Math.sin(car.yaw)
    const nFwdZ = -Math.cos(car.yaw)
    const nRightX = Math.cos(car.yaw)
    const nRightZ = -Math.sin(car.yaw)

    car.vel.x = nFwdX * nextFwd + nRightX * nextLat
    car.vel.z = nFwdZ * nextFwd + nRightZ * nextLat

    car.pos.x += car.vel.x * dt
    car.pos.z += car.vel.z * dt

    // Guardrail clamping
    const postProj = track.project(car.pos.x, car.pos.z, car.hintIndex)
    car.hintIndex = postProj.index
    car.lat = postProj.lateral
    const wallLimit = meta.barrierOffset - 1.15
    if (Math.abs(postProj.lateral) > wallLimit) {
      const sign = Math.sign(postProj.lateral)
      const excess = Math.abs(postProj.lateral) - wallLimit
      car.pos.addScaledVector(postProj.right, -sign * excess)

      const vIntoWall = car.vel.x * postProj.right.x + car.vel.z * postProj.right.z
      if (vIntoWall * sign > 0) {
        car.vel.x -= postProj.right.x * vIntoWall * 1.25
        car.vel.z -= postProj.right.z * vIntoWall * 1.25
        car.vel.multiplyScalar(0.84)
        if (Math.abs(vIntoWall) > 5) {
          spawnSparks(car.pos.clone().add(new THREE.Vector3(0, 0.5, 0)), 6)
          if (car.isPlayer) audio.bump(Math.abs(vIntoWall) / 25)
        }
      }
      const wallYaw = Math.atan2(-postProj.tangent.x, -postProj.tangent.z)
      const yawErr = Math.atan2(Math.sin(wallYaw - car.yaw), Math.cos(wallYaw - car.yaw))
      car.yaw += yawErr * Math.min(1, dt * 6)
    }

    car.pos.y = postProj.groundY

    car.rig.root.position.copy(car.pos)
    const flatFwd = new THREE.Vector3(nFwdX, 0, nFwdZ)
    const cRight = new THREE.Vector3().crossVectors(flatFwd, postProj.up).normalize()
    const cFwd = new THREE.Vector3().crossVectors(postProj.up, cRight).normalize()
    basisMat.makeBasis(cRight, postProj.up, cFwd.clone().negate())
    targetQuat.setFromRotationMatrix(basisMat)
    car.rig.root.quaternion.slerp(targetQuat, Math.min(1, dt * 16))

    updateTransmission(car, nextFwd)

    car.steerVisual = THREE.MathUtils.lerp(car.steerVisual, -steerInput * 0.42, Math.min(1, dt * 12))
    car.rig.frontPivots.forEach((p) => {
      p.rotation.y = car.steerVisual
    })
    car.wheelSpin -= (nextFwd * dt) / 0.36
    car.rig.wheels.forEach((w) => {
      w.rotation.x = car.wheelSpin
    })

    const roll = THREE.MathUtils.clamp((steerInput * absSpeed) / 460, -0.095, 0.095)
    const pitch = THREE.MathUtils.clamp(brake * 0.048 - effectiveThrottle * 0.026, -0.04, 0.052)
    car.rig.body.rotation.z = THREE.MathUtils.lerp(car.rig.body.rotation.z, roll, Math.min(1, dt * 10))
    car.rig.body.rotation.x = THREE.MathUtils.lerp(car.rig.body.rotation.x, pitch, Math.min(1, dt * 10))

    car.rig.brakeLights.emissiveIntensity = car.braking ? 3.8 : 0.9
    const heating = brake > 0.18 && absSpeed > 9
    car.brakeHeat = THREE.MathUtils.lerp(
      car.brakeHeat,
      heating ? 1 : 0,
      Math.min(1, dt * (heating ? 5.2 : 1.5)),
    )
    car.rig.brakeDiscs.emissiveIntensity = car.brakeHeat * 3.2

    car.rig.nitroFlames.forEach((f) => {
      f.visible = car.boosting
      if (car.boosting) {
        const pulse = 0.85 + Math.random() * 0.45
        f.scale.set(1, pulse, 1)
      }
    })
    car.rig.nitroLight.intensity = car.boosting ? 4.5 : 0

    // Tire skid marks & smoke
    const lockingBrakes = brake > 0.65 && absSpeed > 24 && Math.abs(latSpeed) < 3.5
    const laySkids = (car.drifting || lockingBrakes) && !car.offTrack && absSpeed > 15
    car.skidCooldown -= dt
    if (laySkids && car.skidCooldown <= 0) {
      car.skidCooldown = 0.032
      const rearCenter = car.pos.clone().addScaledVector(cFwd, -1.42)
      placeSkidMark(rearCenter.clone().addScaledVector(cRight, -0.86), targetQuat)
      placeSkidMark(rearCenter.clone().addScaledVector(cRight, 0.86), targetQuat)
    }

    car.smokeCooldown -= dt
    const emitDust = car.offTrack && absSpeed > 14
    const emitSmoke = car.drifting && absSpeed > 16
    if ((emitSmoke || emitDust) && car.smokeCooldown <= 0) {
      car.smokeCooldown = car.isPlayer ? 0.042 : 0.095
      const rearCenter = car.pos.clone().addScaledVector(cFwd, -1.45)
      const offset = (Math.random() < 0.5 ? -1 : 1) * 0.86
      spawnSmoke(rearCenter.addScaledVector(cRight, offset), car.vel, emitDust)
    }
  }

  function stepRemoteCar(car: CarState, dt: number, now: number) {
    const entry = remoteNetStates.get(car.id)
    if (!entry) {
      const p = track.project(car.pos.x, car.pos.z, car.hintIndex)
      car.rig.root.position.copy(car.pos)
      const flatFwd = new THREE.Vector3(-Math.sin(car.yaw), 0, -Math.cos(car.yaw))
      const cRight = new THREE.Vector3().crossVectors(flatFwd, p.up).normalize()
      const cFwd = new THREE.Vector3().crossVectors(p.up, cRight).normalize()
      basisMat.makeBasis(cRight, p.up, cFwd.clone().negate())
      car.rig.root.quaternion.setFromRotationMatrix(basisMat)
      return
    }

    const ns = entry.state
    const leadSec = Math.min(0.11, Math.max(0, (now - entry.receivedAt) / 1000))
    const targetX = ns.x + ns.vx * leadSec
    const targetZ = ns.z + ns.vz * leadSec
    const alpha = Math.min(1, dt * 16)

    car.pos.x = THREE.MathUtils.lerp(car.pos.x, targetX, alpha)
    car.pos.z = THREE.MathUtils.lerp(car.pos.z, targetZ, alpha)
    car.pos.y = THREE.MathUtils.lerp(car.pos.y, ns.y, alpha)
    car.vel.set(ns.vx, 0, ns.vz)

    const yawDiff = Math.atan2(Math.sin(ns.yaw - car.yaw), Math.cos(ns.yaw - car.yaw))
    car.yaw += yawDiff * alpha

    const postProj = track.project(car.pos.x, car.pos.z, car.hintIndex)
    car.hintIndex = postProj.index
    car.lastS = postProj.s
    car.lat = postProj.lateral

    car.totalDist = ns.totalDist
    car.lap = ns.lap
    car.bestLap = ns.bestLap
    car.finished = ns.finished
    car.finishTime = ns.finishTime
    car.nitro = ns.nitro
    car.drifting = ns.drifting
    car.boosting = ns.boosting
    car.drafting = ns.drafting
    car.offTrack = ns.offTrack
    car.braking = ns.braking
    car.brakeHeat = ns.brakeHeat
    car.gear = ns.gear
    car.rpmNorm = ns.rpmNorm
    car.steerVisual = ns.steerVisual
    car.wheelSpin = ns.wheelSpin

    car.rig.root.position.copy(car.pos)
    const flatFwd = new THREE.Vector3(-Math.sin(car.yaw), 0, -Math.cos(car.yaw))
    const cRight = new THREE.Vector3().crossVectors(flatFwd, postProj.up).normalize()
    const cFwd = new THREE.Vector3().crossVectors(postProj.up, cRight).normalize()
    basisMat.makeBasis(cRight, postProj.up, cFwd.clone().negate())
    targetQuat.setFromRotationMatrix(basisMat)
    car.rig.root.quaternion.slerp(targetQuat, alpha)

    car.rig.frontPivots.forEach((p) => {
      p.rotation.y = car.steerVisual
    })
    car.rig.wheels.forEach((w) => {
      w.rotation.x = car.wheelSpin
    })
    car.rig.brakeLights.emissiveIntensity = car.braking ? 3.8 : 0.9
    car.rig.brakeDiscs.emissiveIntensity = car.brakeHeat * 3.2
    car.rig.nitroFlames.forEach((f) => {
      f.visible = car.boosting
      if (car.boosting) f.scale.set(1, 0.85 + Math.random() * 0.45, 1)
    })
    car.rig.nitroLight.intensity = car.boosting ? 4.5 : 0

    const absSpeed = Math.hypot(car.vel.x, car.vel.z)
    car.skidCooldown -= dt
    if (car.drifting && !car.offTrack && absSpeed > 15 && car.skidCooldown <= 0) {
      car.skidCooldown = 0.038
      const rearCenter = car.pos.clone().addScaledVector(cFwd, -1.42)
      placeSkidMark(rearCenter.clone().addScaledVector(cRight, -0.86), targetQuat)
      placeSkidMark(rearCenter.clone().addScaledVector(cRight, 0.86), targetQuat)
    }
    car.smokeCooldown -= dt
    if ((car.drifting || car.offTrack) && absSpeed > 16 && car.smokeCooldown <= 0) {
      car.smokeCooldown = 0.09
      const rearCenter = car.pos.clone().addScaledVector(cFwd, -1.45)
      const offset = (Math.random() < 0.5 ? -1 : 1) * 0.86
      spawnSmoke(rearCenter.addScaledVector(cRight, offset), car.vel, car.offTrack)
    }
  }

  function toCarNetState(car: CarState): CarNetState {
    return {
      id: car.id,
      name: car.name,
      cssColor: car.cssColor,
      colorHex: car.colorHex,
      isHuman: car.isHuman,
      x: Number(car.pos.x.toFixed(2)),
      y: Number(car.pos.y.toFixed(2)),
      z: Number(car.pos.z.toFixed(2)),
      vx: Number(car.vel.x.toFixed(2)),
      vz: Number(car.vel.z.toFixed(2)),
      yaw: Number(car.yaw.toFixed(3)),
      steerVisual: Number(car.steerVisual.toFixed(2)),
      wheelSpin: Number(car.wheelSpin.toFixed(2)),
      brakeHeat: Number(car.brakeHeat.toFixed(2)),
      gear: car.gear,
      rpmNorm: Number(car.rpmNorm.toFixed(2)),
      nitro: Math.round(car.nitro),
      drifting: car.drifting,
      boosting: car.boosting,
      drafting: car.drafting,
      offTrack: car.offTrack,
      braking: car.braking,
      lap: car.lap,
      totalDist: Number(car.totalDist.toFixed(2)),
      bestLap: car.bestLap,
      finished: car.finished,
      finishTime: car.finishTime,
    }
  }

  function computeAiControls(car: CarState, dt: number) {
    const spec = car.spec!
    const proj = track.project(car.pos.x, car.pos.z, car.hintIndex)
    const speed = Math.hypot(car.vel.x, car.vel.z)

    const lookSamples = [15, 32, 54, 80, 110]
    let maxCurv = 0
    let nearCurv = 0
    for (let i = 0; i < lookSamples.length; i++) {
      const ahead = track.sampleAtDistance(proj.s + lookSamples[i])
      const absC = Math.abs(ahead.curvature)
      if (absC > maxCurv) maxCurv = absC
      if (i === 1) nearCurv = ahead.curvature
    }

    const gripFactor = 46 * diffCfg.grip * spec.skill
    const cornerLimit = maxCurv > 0.003 ? Math.sqrt(gripFactor / maxCurv) : 95
    const desiredSpeed = Math.min(72 * spec.skill * diffCfg.pace, cornerLimit)

    const apexSign = Math.abs(nearCurv) > 0.006 ? -Math.sign(nearCurv) : spec.laneBias
    let desiredLane = apexSign * meta.halfWidth * (difficulty === 'nightmare' ? 0.68 : 0.56)

    for (const other of cars) {
      if (other === car) continue
      let ds = other.lastS - proj.s
      if (ds < -track.totalLength * 0.5) ds += track.totalLength
      else if (ds > track.totalLength * 0.5) ds -= track.totalLength

      const dLat = other.lat - proj.lateral
      if (ds > 0 && ds < 26 && Math.abs(dLat) < 3.4) {
        const canGoRight = other.lat + 4.2 < meta.halfWidth - 1.2
        const canGoLeft = other.lat - 4.2 > -meta.halfWidth + 1.2
        if (dLat <= 0 && canGoRight) desiredLane = other.lat + 3.9
        else if (canGoLeft) desiredLane = other.lat - 3.9
        else if (canGoRight) desiredLane = other.lat + 3.9
      } else if (
        other.isHuman &&
        ds < -2 &&
        ds > -15 &&
        difficulty !== 'competitive' &&
        Math.abs(nearCurv) < 0.01
      ) {
        desiredLane = THREE.MathUtils.clamp(other.lat, -meta.halfWidth * 0.7, meta.halfWidth * 0.7)
      }
    }

    desiredLane = THREE.MathUtils.clamp(desiredLane, -meta.halfWidth + 1.5, meta.halfWidth - 1.5)
    car.aiLane = THREE.MathUtils.lerp(car.aiLane, desiredLane, Math.min(1, dt * 4.5))

    const aimDist = THREE.MathUtils.clamp(12 + speed * 0.28, 12, 34)
    const targetProj = track.sampleAtDistance(proj.s + aimDist)
    const targetWorld = targetProj.pos.clone().addScaledVector(targetProj.right, car.aiLane)

    const toTargetYaw = Math.atan2(-(targetWorld.x - car.pos.x), -(targetWorld.z - car.pos.z))
    const angleErr = Math.atan2(Math.sin(toTargetYaw - car.yaw), Math.cos(toTargetYaw - car.yaw))

    const steer = THREE.MathUtils.clamp(-angleErr * 2.15, -1, 1)
    let throttle = 1
    let brake = 0

    if (speed > desiredSpeed + 3.5) {
      throttle = 0
      brake = THREE.MathUtils.clamp((speed - desiredSpeed) / 14, 0.25, 1)
    } else if (speed > desiredSpeed) {
      throttle = 0.25
    }

    if (car.aiBoostTimer > 0) car.aiBoostTimer -= dt
    else if (
      maxCurv < 0.011 &&
      Math.abs(angleErr) < 0.16 &&
      speed > 32 &&
      car.nitro > 45 &&
      Math.random() < dt * 1.4 * diffCfg.nitroGain
    ) {
      car.aiBoostTimer = 1.4
    }

    if (speed < 3 && raceTime > 3) {
      car.aiStuckTimer += dt
      if (car.aiStuckTimer > 2.2) {
        car.aiStuckTimer = 0
        car.pos.copy(proj.pos)
        car.yaw = Math.atan2(-proj.tangent.x, -proj.tangent.z)
        car.vel.set(-Math.sin(car.yaw) * 18, 0, -Math.cos(car.yaw) * 18)
      }
    } else {
      car.aiStuckTimer = 0
    }

    const wantDrift = Math.abs(angleErr) > 0.45 && speed > 28
    return { throttle, brake, steer, nitro: car.aiBoostTimer > 0, drift: wantDrift }
  }

  function resolveCarCollisions() {
    const minDist = 2.6
    for (let i = 0; i < cars.length; i++) {
      for (let j = i + 1; j < cars.length; j++) {
        const a = cars[i]
        const b = cars[j]
        if (a.isRemote && b.isRemote) continue
        const dx = b.pos.x - a.pos.x
        const dz = b.pos.z - a.pos.z
        const dist = Math.hypot(dx, dz)
        if (dist > 0.001 && dist < minDist) {
          const nx = dx / dist
          const nz = dz / dist
          const overlap = (minDist - dist) * 0.5
          if (!a.isRemote) {
            a.pos.x -= nx * overlap
            a.pos.z -= nz * overlap
          }
          if (!b.isRemote) {
            b.pos.x += nx * overlap
            b.pos.z += nz * overlap
          }

          const rvx = b.vel.x - a.vel.x
          const rvz = b.vel.z - a.vel.z
          const velAlongNormal = rvx * nx + rvz * nz
          if (velAlongNormal < 0) {
            const impulse = -(1 + 0.42) * velAlongNormal * 0.5
            if (!a.isRemote) {
              a.vel.x -= impulse * nx
              a.vel.z -= impulse * nz
            }
            if (!b.isRemote) {
              b.vel.x += impulse * nx
              b.vel.z += impulse * nz
            }
            if (Math.abs(velAlongNormal) > 4) {
              const mid = a.pos.clone().lerp(b.pos, 0.5).add(new THREE.Vector3(0, 0.6, 0))
              spawnSparks(mid, 5)
              if (a.isPlayer || b.isPlayer) audio.bump(Math.abs(velAlongNormal) / 22)
            }
          }
        }
      }
    }
  }

  function tick(now: number) {
    if (stopped) return
    rafId = requestAnimationFrame(tick)

    const rawDelta = (now - lastTime) / 1000
    const dt = Math.min(rawDelta, 0.05)
    lastTime = now
    if (!isMp && paused) return
    if (rawDelta > 0) fps = THREE.MathUtils.lerp(fps, Math.min(165, 1 / rawDelta), 0.06)

    if (input.cameraToggle) {
      cameraModeIdx = (cameraModeIdx + 1) % CAMERA_MODES.length
      input.cameraToggle = false
    }
    if (input.resetCar) {
      resetPlayerToTrack()
      input.resetCar = false
    }

    if (countdown > 0) {
      countdown = Math.max(0, countdown - dt)
      const ceilVal = Math.ceil(countdown)
      if (ceilVal < lastCountdownBeep && ceilVal >= 0) {
        lastCountdownBeep = ceilVal
        audio.countdown(ceilVal === 0)
      }
    } else {
      raceTime += dt
    }

    const canDrive = countdown <= 0
    playerThrottleInput = 0
    for (const car of cars) {
      if (car.isRemote) {
        stepRemoteCar(car, dt, now)
        continue
      }

      if (!canDrive) {
        const p = track.project(car.pos.x, car.pos.z, car.hintIndex)
        car.rig.root.position.copy(car.pos)
        const flatFwd = new THREE.Vector3(-Math.sin(car.yaw), 0, -Math.cos(car.yaw))
        const cRight = new THREE.Vector3().crossVectors(flatFwd, p.up).normalize()
        const cFwd = new THREE.Vector3().crossVectors(p.up, cRight).normalize()
        basisMat.makeBasis(cRight, p.up, cFwd.clone().negate())
        car.rig.root.quaternion.setFromRotationMatrix(basisMat)
        if (car.isPlayer && !paused) {
          const revKey = input.keys.has('KeyW') || input.keys.has('ArrowUp') ? 1 : 0
          const rev = Math.max(revKey, input.throttle)
          playerThrottleInput = rev
          const targetRpm = rev > 0.1 ? 0.78 + 0.12 * Math.sin(now * 0.025) : 0.22
          car.rpmNorm = THREE.MathUtils.lerp(car.rpmNorm, targetRpm, Math.min(1, dt * 8))
        }
        continue
      }

      if (car.isPlayer && !car.finished) {
        if (paused) {
          stepCarPhysics(car, 0, 0.35, 0, false, false, dt)
        } else {
          const keyThrottle = input.keys.has('KeyW') || input.keys.has('ArrowUp') ? 1 : 0
          const keyBrake = input.keys.has('KeyS') || input.keys.has('ArrowDown') ? 1 : 0
          const keyLeft = input.keys.has('KeyA') || input.keys.has('ArrowLeft') ? 1 : 0
          const keyRight = input.keys.has('KeyD') || input.keys.has('ArrowRight') ? 1 : 0

          const throttle = Math.max(keyThrottle, input.throttle)
          const brake = Math.max(keyBrake, input.brake)
          const steer = THREE.MathUtils.clamp(keyRight - keyLeft + input.steer, -1, 1)
          const nitro = input.nitro || input.keys.has('Space')
          playerThrottleInput = nitro && player.nitro > 4 && brake < 0.2 ? 1 : throttle
          const drift = input.drift || input.keys.has('ShiftLeft') || input.keys.has('ShiftRight')
          stepCarPhysics(car, throttle, brake, steer, nitro, drift, dt)
        }
      } else {
        const ai = computeAiControls(car, dt)
        stepCarPhysics(car, ai.throttle, ai.brake, ai.steer, ai.nitro, ai.drift, dt)
      }
    }

    if (canDrive) {
      resolveCarCollisions()
    }

    // Multiplayer network broadcast (~25Hz)
    if (multiplayer) {
      netSendTimer += dt
      if (netSendTimer >= 0.04) {
        netSendTimer = 0
        if (isHostMp) {
          const snapshot: HostRaceSnapshot = {
            countdown,
            raceTime,
            cars: cars.map(toCarNetState),
          }
          multiplayer.session.sendHostSnapshot(snapshot)
        } else {
          multiplayer.session.sendPeerState(toCarNetState(player))
        }
      }
    }

    // Update sparks
    for (let i = sparks.length - 1; i >= 0; i--) {
      const s = sparks[i]
      s.life -= dt
      s.vel.y -= dt * 22
      s.mesh.position.addScaledVector(s.vel, dt)
      if (s.life <= 0) {
        scene.remove(s.mesh)
        sparks.splice(i, 1)
      }
    }

    // Update pooled drift smoke & off-track dust
    for (let i = 0; i < smokePool.length; i++) {
      const puff = smokePool[i]
      if (!puff.active) continue
      puff.life -= dt
      if (puff.life <= 0) {
        puff.active = false
        puff.mesh.visible = false
        continue
      }
      const progress = 1 - puff.life / puff.maxLife
      puff.mesh.position.addScaledVector(puff.vel, dt)
      puff.mesh.scale.setScalar(0.65 + progress * 2.1)
      puff.mat.opacity = (1 - progress) * 0.34
    }

    // Chase Camera with speed/kerb micro-vibration & slipstream FOV boost
    const pFwd = new THREE.Vector3(-Math.sin(player.yaw), 0, -Math.cos(player.yaw))
    const pRight = new THREE.Vector3(Math.cos(player.yaw), 0, -Math.sin(player.yaw))
    const playerSpeed = Math.hypot(player.vel.x, player.vel.z)
    const speedNorm = THREE.MathUtils.clamp(playerSpeed / 76, 0, 1)
    const kerbShake = player.kerbRumble * Math.sin(now * 0.055) * 0.045
    const speedShake = speedNorm * (player.boosting ? 0.025 : 0.012) * Math.sin(now * 0.047)
    const mode = CAMERA_MODES[cameraModeIdx]

    if (mode === 'HOOD') {
      camPos
        .copy(player.pos)
        .addScaledVector(pFwd, 0.35)
        .add(new THREE.Vector3(0, 1.38 + kerbShake * 0.6, 0))
      camLook
        .copy(player.pos)
        .addScaledVector(pFwd, 24)
        .add(new THREE.Vector3(0, 1.1 + kerbShake * 0.3, 0))
      camera.position.copy(camPos)
      camera.lookAt(camLook)
    } else {
      const backDist = mode === 'CLOSE' ? 6.5 : 9.1
      const height = mode === 'CLOSE' ? 2.75 : 3.85
      const lateralSlip = (player.vel.x * pRight.x + player.vel.z * pRight.z) * 0.085
      const desiredCam = player.pos
        .clone()
        .addScaledVector(pFwd, -backDist)
        .addScaledVector(pRight, -lateralSlip)
        .add(new THREE.Vector3(0, height + kerbShake + speedShake, 0))
      const desiredLook = player.pos
        .clone()
        .addScaledVector(pFwd, 12)
        .add(new THREE.Vector3(0, 1.1 + kerbShake * 0.4, 0))

      camPos.lerp(desiredCam, Math.min(1, dt * 11))
      camLook.lerp(desiredLook, Math.min(1, dt * 14))
      camera.position.copy(camPos)
      camera.lookAt(camLook)
    }

    const baseFov = camera.aspect < 1 ? 78 : 66
    const targetFov =
      baseFov +
      speedNorm * 13 +
      (player.drafting ? 4 : 0) +
      (player.boosting ? 7.5 : 0)
    camera.fov = THREE.MathUtils.lerp(camera.fov, targetFov, Math.min(1, dt * 8))
    camera.updateProjectionMatrix()

    gradingPass.uniforms.speedFactor.value = speedNorm
    gradingPass.uniforms.boost.value = THREE.MathUtils.lerp(
      gradingPass.uniforms.boost.value as number,
      player.boosting ? 1 : 0,
      Math.min(1, dt * 8),
    )

    const driftSound = player.drifting ? Math.min(1, playerSpeed / 34) : 0
    audio.updateEngine(player.rpmNorm, playerThrottleInput, driftSound, player.boosting, player.kerbRumble)

    sun.position.set(player.pos.x - 45, player.pos.y + 70, player.pos.z + 35)
    sun.target.position.copy(player.pos)
    sun.target.updateMatrixWorld()

    hudTimer += dt
    if (hudTimer >= 0.05 || player.finished) {
      hudTimer = 0
      const proj = track.project(player.pos.x, player.pos.z, player.hintIndex)
      const fwdDot = pFwd.x * proj.tangent.x + pFwd.z * proj.tangent.z
      const wrongWay = playerSpeed > 8 && fwdDot < -0.35
      emitHud(wrongWay)
    }

    if (quality === 'performance') {
      renderer.render(scene, camera)
    } else {
      composer.render()
    }
  }

  emitHud(false)
  rafId = requestAnimationFrame(tick)

  return {
    setQuality,
    pause(value: boolean) {
      paused = value
      audio.pause(value)
      if (!value) lastTime = performance.now()
    },
    resumeAudio: audio.resume,
    dispose() {
      stopped = true
      cancelAnimationFrame(rafId)
      observer.disconnect()
      cars.forEach((c) => c.rig.dispose())
      track.dispose()
      envTarget.dispose()
      sparkGeo.dispose()
      sparkMat.dispose()
      skidGeo.dispose()
      skidMat.dispose()
      smokeGeo.dispose()
      smokePool.forEach((p) => p.mat.dispose())
      bloomPass.dispose()
      gradingPass.dispose()
      outputPass.dispose()
      composer.dispose()
      audio.dispose()
      renderer.dispose()
      renderer.forceContextLoss()
      renderer.domElement.remove()
    },
  }
}
