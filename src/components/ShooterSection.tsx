import { useCallback, useEffect, useRef, useState } from 'react'
import type { PointerEvent as ReactPointerEvent } from 'react'
import { createPortal, flushSync } from 'react-dom'
import { Euler, Quaternion, Vector3 } from 'three'
import {
  Camera,
  Check,
  Copy,
  Crosshair,
  Flag,
  Flame,
  Gamepad2,
  Gauge,
  Maximize,
  Pause,
  RefreshCw,
  RotateCcw,
  Trophy,
  Users,
  Wifi,
  X,
} from 'lucide-react'
import type { GameHud, GameInput, GraphicsQuality } from '../game/shooter'
import type { RaceDifficulty, RacingHud, RacingInput } from '../game/racing'
import {
  createOrJoinRaceRoom,
  generateHostCode,
  normalizeHostCode,
  type LobbyState,
  type RaceMultiplayerSession,
} from '../game/raceMultiplayer'
import { TRACKS, type TrackId } from '../game/racetracks'
import './ShooterSection.css'

type GameMode = 'zombie' | 'racing'
type PlayStyle = 'solo' | 'host' | 'join'

const initialHud: GameHud = {
  weapon: 'rifle',
  capacity: 30,
  grenades: 3,
  health: 100,
  ammo: 30,
  reserve: 150,
  wave: 1,
  kills: 0,
  remaining: 8,
  status: 'ELIMINATE THE INFECTED',
  hit: 0,
  damage: 0,
  aiming: false,
  fps: 0,
}

const initialRaceHud: RacingHud = {
  trackName: TRACKS.coastal.name,
  laps: 3,
  lap: 1,
  position: 6,
  totalCars: 6,
  speedKmh: 0,
  gear: 1,
  rpm: 22,
  nitro: 100,
  drifting: false,
  boosting: false,
  drafting: false,
  offTrack: false,
  countdown: 3,
  raceTime: 0,
  currentLapTime: 0,
  bestLapTime: null,
  wrongWay: false,
  finished: false,
  standings: [],
  minimapPath: '',
  carDots: [],
  cameraMode: 'CHASE',
  fps: 60,
}

const touchDevice = () =>
  navigator.maxTouchPoints > 0 &&
  (matchMedia('(pointer: coarse)').matches ||
    /Android|iPhone|iPad|Mobile/i.test(navigator.userAgent))

const qualityLabels: Record<GraphicsQuality, string> = {
  performance: 'Performance',
  balanced: 'Balanced',
  cinematic: 'Cinematic',
}

const difficultyLabels: Record<RaceDifficulty, { label: string; hint: string }> = {
  competitive: { label: 'Competitive', hint: 'Balanced pack pace' },
  ruthless: { label: 'Ruthless', hint: 'Fast apexes · active blocking' },
  nightmare: { label: 'Apex Nightmare', hint: 'Pro racing line · zero mercy' },
}

const TRACK_PREVIEWS: Record<TrackId, string> = {
  coastal: 'M20,76 L20,24 Q20,10 38,12 L68,22 L76,40 L86,52 Q84,78 60,78 L42,64 L26,82 Z',
  neon: 'M18,74 L18,22 Q24,8 50,10 Q84,16 86,50 Q80,82 54,74 L42,84 L22,78 Z',
  canyon: 'M20,74 L20,28 Q34,10 56,12 Q84,24 78,52 L60,58 L78,76 Q58,88 42,74 L26,82 Z',
}

function formatRaceTime(sec: number | null): string {
  if (sec === null || !Number.isFinite(sec)) return '--:--.--'
  const mins = Math.floor(sec / 60)
  const rem = sec % 60
  return `${mins}:${rem.toFixed(2).padStart(5, '0')}`
}

type Engine = {
  dispose(): void
  pause(value: boolean): void
  setQuality(value: GraphicsQuality): void
  resumeAudio(): void
}

export default function ShooterSection() {
  const [gameMode, setGameMode] = useState<GameMode>('zombie')
  const [mobile, setMobile] = useState(touchDevice)
  const [quality, setQuality] = useState<GraphicsQuality>(() =>
    touchDevice() ? 'performance' : 'cinematic',
  )

  // Zombie game state
  const [open, setOpen] = useState(false)
  const [hud, setHud] = useState(initialHud)
  const [paused, setPaused] = useState(false)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [session, setSession] = useState(0)
  const [stick, setStick] = useState({ x: 0, y: 0 })
  const [gyroEnabled, setGyroEnabled] = useState(touchDevice)
  const [gyroDenied, setGyroDenied] = useState(false)

  // Racing game state
  const [selectedTrack, setSelectedTrack] = useState<TrackId>('coastal')
  const [difficulty, setDifficulty] = useState<RaceDifficulty>('ruthless')
  const [raceOpen, setRaceOpen] = useState(false)
  const [raceHud, setRaceHud] = useState<RacingHud>(initialRaceHud)
  const [racePaused, setRacePaused] = useState(false)
  const [raceLoading, setRaceLoading] = useState(false)
  const [raceError, setRaceError] = useState('')
  const [raceSession, setRaceSession] = useState(0)

  // Same-network multiplayer lobby state & scroll immersion state
  const [immersed, setImmersed] = useState(false)
  const [playStyle, setPlayStyle] = useState<PlayStyle>('solo')
  const [playerName, setPlayerName] = useState('RACER')
  const [hostCodeInput, setHostCodeInput] = useState(() => generateHostCode())
  const [joinCodeInput, setJoinCodeInput] = useState('')
  const [fillAi, setFillAi] = useState(true)
  const [mpLobby, setMpLobby] = useState<LobbyState | null>(null)
  const [mpBusy, setMpBusy] = useState(false)
  const [mpError, setMpError] = useState('')
  const [copiedCode, setCopiedCode] = useState(false)

  const sectionRef = useRef<HTMLElement>(null)
  const mpSessionRef = useRef<RaceMultiplayerSession | null>(null)
  const mpLobbyRef = useRef<LobbyState | null>(null)

  const overlay = useRef<HTMLDivElement>(null)
  const stage = useRef<HTMLDivElement>(null)
  const pausedRef = useRef(false)
  const qualityRef = useRef(quality)
  const engine = useRef<Engine | null>(null)
  const input = useRef<GameInput>({
    keys: new Set(),
    weapon: null,
    grenade: false,
    firePressed: false,
    moveX: 0,
    moveY: 0,
    firing: false,
    aiming: false,
    lookX: 0,
    lookY: 0,
    gyroYaw: 0,
    gyroPitch: 0,
    reload: false,
    jump: false,
  })
  const look = useRef<{ id: number; x: number; y: number } | null>(null)
  const launch = useRef<HTMLButtonElement>(null)

  const raceOverlay = useRef<HTMLDivElement>(null)
  const raceStage = useRef<HTMLDivElement>(null)
  const racePausedRef = useRef(false)
  const raceEngine = useRef<Engine | null>(null)
  const raceInput = useRef<RacingInput>({
    keys: new Set(),
    throttle: 0,
    brake: 0,
    steer: 0,
    nitro: false,
    drift: false,
    cameraToggle: false,
    resetCar: false,
  })
  const raceLaunch = useRef<HTMLButtonElement>(null)

  const resetInput = useCallback(() => {
    Object.assign(input.current, {
      weapon: null,
      grenade: false,
      firePressed: false,
      moveX: 0,
      moveY: 0,
      firing: false,
      aiming: false,
      lookX: 0,
      lookY: 0,
      gyroYaw: 0,
      gyroPitch: 0,
      reload: false,
      jump: false,
    })
    input.current.keys.clear()
    look.current = null
    setStick({ x: 0, y: 0 })
  }, [])

  const resetRaceInput = useCallback(() => {
    Object.assign(raceInput.current, {
      throttle: 0,
      brake: 0,
      steer: 0,
      nitro: false,
      drift: false,
      cameraToggle: false,
      resetCar: false,
    })
    raceInput.current.keys.clear()
  }, [])

  function requestCapture() {
    const element = overlay.current
    if (!element) return
    if (!touchDevice() && document.pointerLockElement !== stage.current) {
      try {
        void Promise.resolve(stage.current?.requestPointerLock?.()).catch(() => {})
      } catch {
        /* click-drag fallback */
      }
    }
    if (!document.fullscreenElement) void element.requestFullscreen?.().catch(() => {})
    engine.current?.resumeAudio()
  }

  function requestGyroPermission(forceEnable = false) {
    if (!touchDevice()) return
    const devOrient = window.DeviceOrientationEvent as unknown as {
      requestPermission?: () => Promise<'granted' | 'denied'>
    }
    if (typeof devOrient?.requestPermission === 'function') {
      void devOrient
        .requestPermission()
        .then((res) => {
          const granted = res === 'granted'
          setGyroDenied(!granted)
          if (granted && forceEnable) setGyroEnabled(true)
          else if (!granted) setGyroEnabled(false)
        })
        .catch(() => {
          setGyroDenied(true)
          setGyroEnabled(false)
        })
    } else if (forceEnable) {
      setGyroDenied(false)
      setGyroEnabled(true)
    }
  }

  function toggleMobileGyro() {
    if (gyroEnabled) {
      setGyroEnabled(false)
      return
    }
    requestGyroPermission(true)
  }

  function capturePointerSafe(event: ReactPointerEvent<HTMLElement>) {
    try {
      event.currentTarget.setPointerCapture(event.pointerId)
    } catch {
      /* ignore mobile capture quirks */
    }
  }

  function start() {
    pausedRef.current = false
    const isMob = touchDevice()
    flushSync(() => {
      setMobile(isMob)
      setHud(initialHud)
      setError('')
      setPaused(false)
      setLoading(true)
      setOpen(true)
    })
    if (isMob) requestGyroPermission(false)
    requestCapture()
  }

  function close() {
    if (document.pointerLockElement === stage.current) document.exitPointerLock()
    if (document.fullscreenElement === overlay.current) {
      void document.exitFullscreen().catch(() => {})
    }
    flushSync(() => setOpen(false))
    launch.current?.focus()
  }

  const pauseGame = useCallback(() => {
    pausedRef.current = true
    engine.current?.pause(true)
    setPaused(true)
    resetInput()
    if (document.pointerLockElement === stage.current) document.exitPointerLock()
  }, [resetInput])

  function resume() {
    pausedRef.current = false
    setPaused(false)
    requestCapture()
  }

  function retry() {
    resetInput()
    setError('')
    setHud(initialHud)
    setLoading(true)
    setSession((value) => value + 1)
    resume()
  }

  function startRace(trackOverride?: TrackId) {
    const activeTrack = trackOverride ?? selectedTrack
    racePausedRef.current = false
    resetRaceInput()
    flushSync(() => {
      setMobile(touchDevice())
      setRaceHud({ ...initialRaceHud, trackName: TRACKS[activeTrack].name, laps: TRACKS[activeTrack].laps })
      setRaceError('')
      setRacePaused(false)
      setRaceLoading(true)
      setRaceOpen(true)
    })
    if (raceOverlay.current && !document.fullscreenElement) {
      void raceOverlay.current.requestFullscreen?.().catch(() => {})
    }
    raceEngine.current?.resumeAudio()
  }

  function closeRace() {
    if (document.fullscreenElement === raceOverlay.current) {
      void document.exitFullscreen().catch(() => {})
    }
    flushSync(() => setRaceOpen(false))
    if (mpSessionRef.current) {
      mpSessionRef.current.close()
      mpSessionRef.current = null
      mpLobbyRef.current = null
      setMpLobby(null)
    }
    raceLaunch.current?.focus()
  }

  const leaveMultiplayerLobby = useCallback(() => {
    mpSessionRef.current?.close()
    mpSessionRef.current = null
    mpLobbyRef.current = null
    setMpLobby(null)
    setMpError('')
  }, [])

  function selectPlayStyle(next: PlayStyle) {
    if (next === playStyle) return
    leaveMultiplayerLobby()
    setPlayStyle(next)
  }

  async function handleConnectLobby(mode: 'host' | 'join') {
    const code = normalizeHostCode(mode === 'host' ? hostCodeInput : joinCodeInput)
    if (code.length !== 4) {
      setMpError('Enter a 4-character Host ID (letters or numbers).')
      return
    }
    leaveMultiplayerLobby()
    setMpBusy(true)
    setMpError('')
    const isHostSession = mode === 'host'
    try {
      const cleanName = playerName.trim().slice(0, 12) || (mode === 'host' ? 'HOST' : 'RACER')
      const sessionObj = await createOrJoinRaceRoom({
        mode,
        code,
        playerName: cleanName,
        trackId: selectedTrack,
        difficulty,
        fillAi,
        callbacks: {
          onLobby(nextLobby) {
            mpLobbyRef.current = nextLobby
            setMpLobby(nextLobby)
            if (!isHostSession) {
              setSelectedTrack(nextLobby.trackId)
              setDifficulty(nextLobby.difficulty)
              setFillAi(nextLobby.fillAi)
            }
          },
          onStart(nextLobby) {
            mpLobbyRef.current = nextLobby
            setMpLobby(nextLobby)
            setSelectedTrack(nextLobby.trackId)
            setDifficulty(nextLobby.difficulty)
            setFillAi(nextLobby.fillAi)
            startRace(nextLobby.trackId)
          },
          onClosed(reason) {
            mpSessionRef.current = null
            mpLobbyRef.current = null
            setMpLobby(null)
            setMpError(reason)
          },
          onError(msg) {
            setMpError(msg)
          },
        },
      })
      mpSessionRef.current = sessionObj
    } catch (err) {
      setMpError(err instanceof Error ? err.message : 'Unable to connect to lobby.')
    } finally {
      setMpBusy(false)
    }
  }

  function handleCopyCode(text: string) {
    void navigator.clipboard?.writeText(text).then(() => {
      setCopiedCode(true)
      window.setTimeout(() => setCopiedCode(false), 1600)
    }).catch(() => {})
  }

  useEffect(() => {
    return () => {
      mpSessionRef.current?.close()
      mpSessionRef.current = null
      mpLobbyRef.current = null
    }
  }, [])

  // Fullscreen backdrop immersion when the game showcase occupies the viewport until scrolled past
  useEffect(() => {
    const updateImmersed = () => {
      const el = sectionRef.current
      if (!el) return
      const rect = el.getBoundingClientRect()
      const vh = window.innerHeight || 800
      const visibleTop = Math.max(0, rect.top)
      const visibleBottom = Math.min(vh, rect.bottom)
      const visibleHeight = Math.max(0, visibleBottom - visibleTop)
      const mostlyInView = rect.height > 0 && visibleHeight / Math.min(rect.height, vh) >= 0.76
      const centeredInView = rect.top <= vh * 0.24 && rect.bottom >= vh * 0.72
      setImmersed(mostlyInView || centeredInView)
    }
    updateImmersed()
    window.addEventListener('scroll', updateImmersed, { passive: true })
    window.addEventListener('resize', updateImmersed)
    return () => {
      window.removeEventListener('scroll', updateImmersed)
      window.removeEventListener('resize', updateImmersed)
    }
  }, [])

  const pauseRace = useCallback(() => {
    racePausedRef.current = true
    raceEngine.current?.pause(true)
    setRacePaused(true)
    resetRaceInput()
  }, [resetRaceInput])

  function resumeRace() {
    racePausedRef.current = false
    setRacePaused(false)
    raceEngine.current?.pause(false)
    raceEngine.current?.resumeAudio()
  }

  function restartRace() {
    racePausedRef.current = false
    resetRaceInput()
    setRaceError('')
    setRaceHud({ ...initialRaceHud, trackName: TRACKS[selectedTrack].name, laps: TRACKS[selectedTrack].laps })
    setRacePaused(false)
    setRaceLoading(true)
    setRaceSession((value) => value + 1)
  }

  function changeQuality(value: GraphicsQuality) {
    qualityRef.current = value
    setQuality(value)
    engine.current?.setQuality(value)
    raceEngine.current?.setQuality(value)
  }

  // Zombie keyboard & pointer listeners
  useEffect(() => {
    if (!open) return
    const previous = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    overlay.current?.focus()
    let hadLock = document.pointerLockElement === stage.current

    const onKey = (event: KeyboardEvent) => {
      if (event.code === 'Escape' && event.type === 'keydown') {
        pauseGame()
        return
      }
      if (
        ['Digit1', 'Digit2', 'KeyQ', 'KeyG', 'KeyF'].includes(event.code) &&
        (event.target as HTMLElement)?.tagName !== 'SELECT'
      ) {
        event.preventDefault()
        const pressed = event.type === 'keydown' && !pausedRef.current
        if (event.code === 'KeyF') input.current.aiming = pressed
        if (pressed && !event.repeat) {
          if (event.code === 'Digit1') input.current.weapon = 'rifle'
          if (event.code === 'Digit2') input.current.weapon = 'pistol'
          if (event.code === 'KeyQ') input.current.weapon = 'swap'
          if (event.code === 'KeyG') input.current.grenade = true
        }
      }
      if (['KeyW', 'KeyA', 'KeyS', 'KeyD', 'Space', 'ShiftLeft', 'KeyR'].includes(event.code)) {
        if ((event.target as HTMLElement)?.tagName === 'SELECT') return
        event.preventDefault()
        if (event.type === 'keydown' && !pausedRef.current) {
          input.current.keys.add(event.code)
          if (!event.repeat && event.code === 'KeyR') input.current.reload = true
          if (!event.repeat && event.code === 'Space') input.current.jump = true
        } else {
          input.current.keys.delete(event.code)
        }
      }
    }

    const onMove = (event: MouseEvent) => {
      if (document.pointerLockElement === stage.current) {
        input.current.lookX += event.movementX
        input.current.lookY += event.movementY
      }
    }

    const onLock = () => {
      if (document.pointerLockElement === stage.current) hadLock = true
      else if (hadLock) {
        hadLock = false
        pauseGame()
      }
    }

    const onVisibility = () => {
      if (document.hidden) pauseGame()
    }

    const onMouseDown = (event: MouseEvent) => {
      if (pausedRef.current || touchDevice()) return
      if (
        document.pointerLockElement !== stage.current &&
        !stage.current?.contains(event.target as Node)
      ) {
        return
      }
      if (event.button === 0) {
        input.current.firing = true
        input.current.firePressed = true
      }
      if (event.button === 2) {
        event.preventDefault()
        input.current.aiming = true
      }
      engine.current?.resumeAudio()
    }

    const onMouseUp = (event: MouseEvent) => {
      if (event.button === 0) input.current.firing = false
      if (event.button === 2) input.current.aiming = false
    }

    const onContextMenu = (event: MouseEvent) => {
      if (stage.current?.contains(event.target as Node) || document.pointerLockElement === stage.current) {
        event.preventDefault()
      }
    }

    const onUp = (event: PointerEvent) => {
      if (event.pointerType === 'touch') return
      if (event.button === 0) input.current.firing = false
      if (event.button === 2) input.current.aiming = false
    }

    document.addEventListener('keydown', onKey)
    document.addEventListener('keyup', onKey)
    document.addEventListener('mousemove', onMove)
    document.addEventListener('mousedown', onMouseDown)
    document.addEventListener('mouseup', onMouseUp)
    document.addEventListener('contextmenu', onContextMenu)
    document.addEventListener('pointerlockchange', onLock)
    document.addEventListener('visibilitychange', onVisibility)
    window.addEventListener('blur', pauseGame)
    window.addEventListener('pointerup', onUp)
    return () => {
      document.body.style.overflow = previous
      document.removeEventListener('keydown', onKey)
      document.removeEventListener('keyup', onKey)
      document.removeEventListener('mousemove', onMove)
      document.removeEventListener('mousedown', onMouseDown)
      document.removeEventListener('mouseup', onMouseUp)
      document.removeEventListener('contextmenu', onContextMenu)
      document.removeEventListener('pointerlockchange', onLock)
      document.removeEventListener('visibilitychange', onVisibility)
      window.removeEventListener('blur', pauseGame)
      window.removeEventListener('pointerup', onUp)
      resetInput()
    }
  }, [open, pauseGame, resetInput])

  // Zombie engine mount
  useEffect(() => {
    if (!open || !stage.current) return
    let cancelled = false
    const target = stage.current
    import('../game/shooter')
      .then(({ createShooter }) => {
        if (cancelled) return
        engine.current = createShooter(target, input.current, mobile, setHud, qualityRef.current)
        engine.current.pause(pausedRef.current)
        setLoading(false)
      })
      .catch((cause: unknown) => {
        if (!cancelled) {
          console.error('Iron Outpost initialization failed', cause)
          setError('Unable to initialize WebGL. Try a browser with hardware acceleration enabled.')
          setLoading(false)
        }
      })
    return () => {
      cancelled = true
      engine.current?.dispose()
      engine.current = null
    }
  }, [open, mobile, session])

  useEffect(() => {
    pausedRef.current = paused
    engine.current?.pause(paused)
  }, [paused])

  useEffect(() => {
    if (hud.health <= 0 && document.pointerLockElement === stage.current) document.exitPointerLock()
  }, [hud.health])

  // Mobile-only gyroscope aiming for Iron Outpost (gimbal-lock-free quaternion delta)
  useEffect(() => {
    if (!open || !mobile || !gyroEnabled || paused || loading || Boolean(error) || hud.health <= 0) {
      return
    }
    if (typeof window.DeviceOrientationEvent === 'undefined') return

    const zee = new Vector3(0, 0, 1)
    const euler = new Euler()
    const deltaEuler = new Euler()
    const qCamAdjust = new Quaternion(-Math.sqrt(0.5), 0, 0, Math.sqrt(0.5))
    const qOrient = new Quaternion()
    const qCurr = new Quaternion()
    const qPrev = new Quaternion()
    const deltaQ = new Quaternion()
    let hasPrev = false

    const onOrientation = (event: DeviceOrientationEvent) => {
      if (event.alpha === null || event.beta === null || event.gamma === null) return
      const alpha = (event.alpha * Math.PI) / 180
      const beta = (event.beta * Math.PI) / 180
      const gamma = (event.gamma * Math.PI) / 180
      const orientDeg =
        window.screen?.orientation?.angle ??
        (window as unknown as { orientation?: number }).orientation ??
        0
      const orientRad = (orientDeg * Math.PI) / 180

      euler.set(beta, alpha, -gamma, 'YXZ')
      qCurr.setFromEuler(euler)
      qCurr.multiply(qCamAdjust)
      qCurr.multiply(qOrient.setFromAxisAngle(zee, -orientRad))

      if (!hasPrev) {
        qPrev.copy(qCurr)
        hasPrev = true
        return
      }

      deltaQ.copy(qPrev).invert().multiply(qCurr)
      qPrev.copy(qCurr)
      deltaEuler.setFromQuaternion(deltaQ, 'YXZ')

      const dy = deltaEuler.y
      const dx = deltaEuler.x
      if (Math.abs(dy) < 0.45 && Math.abs(dx) < 0.45) {
        if (Math.abs(dy) > 0.00025) input.current.gyroYaw += dy * 1.15
        if (Math.abs(dx) > 0.00025) input.current.gyroPitch += dx * 1.15
      }
    }

    window.addEventListener('deviceorientation', onOrientation)
    return () => {
      window.removeEventListener('deviceorientation', onOrientation)
    }
  }, [open, mobile, gyroEnabled, paused, loading, error, hud.health])

  // Racing keyboard listeners
  useEffect(() => {
    if (!raceOpen) return
    const previous = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    raceOverlay.current?.focus()

    const handled = new Set([
      'KeyW',
      'KeyA',
      'KeyS',
      'KeyD',
      'ArrowUp',
      'ArrowDown',
      'ArrowLeft',
      'ArrowRight',
      'Space',
      'ShiftLeft',
      'ShiftRight',
      'KeyC',
      'KeyR',
    ])

    const onKey = (event: KeyboardEvent) => {
      const tag = (event.target as HTMLElement)?.tagName
      if (tag === 'SELECT' || tag === 'INPUT' || tag === 'TEXTAREA') return
      if (event.code === 'Escape' && event.type === 'keydown') {
        pauseRace()
        return
      }
      if (!handled.has(event.code)) return
      event.preventDefault()
      if (event.type === 'keydown' && !racePausedRef.current) {
        raceInput.current.keys.add(event.code)
        raceEngine.current?.resumeAudio()
        if (!event.repeat && event.code === 'KeyC') raceInput.current.cameraToggle = true
        if (!event.repeat && event.code === 'KeyR') raceInput.current.resetCar = true
      } else {
        raceInput.current.keys.delete(event.code)
      }
    }

    const onVisibility = () => {
      if (document.hidden) pauseRace()
    }

    document.addEventListener('keydown', onKey)
    document.addEventListener('keyup', onKey)
    document.addEventListener('visibilitychange', onVisibility)
    window.addEventListener('blur', pauseRace)
    return () => {
      document.body.style.overflow = previous
      document.removeEventListener('keydown', onKey)
      document.removeEventListener('keyup', onKey)
      document.removeEventListener('visibilitychange', onVisibility)
      window.removeEventListener('blur', pauseRace)
      resetRaceInput()
    }
  }, [raceOpen, pauseRace, resetRaceInput])

  // Racing engine mount
  useEffect(() => {
    if (!raceOpen || !raceStage.current) return
    let cancelled = false
    const target = raceStage.current
    import('../game/racing')
      .then(({ createRacingGame }) => {
        if (cancelled) return
        const mpBridge =
          mpSessionRef.current && mpLobbyRef.current
            ? {
                session: mpSessionRef.current,
                lobby: mpLobbyRef.current,
                onLobbyClosed(reason: string) {
                  setRaceError(reason)
                  setRaceLoading(false)
                },
              }
            : undefined
        raceEngine.current = createRacingGame(
          target,
          raceInput.current,
          selectedTrack,
          difficulty,
          setRaceHud,
          qualityRef.current,
          mpBridge,
        )
        raceEngine.current.pause(racePausedRef.current)
        setRaceLoading(false)
      })
      .catch((cause: unknown) => {
        if (!cancelled) {
          console.error('Apex Circuit initialization failed', cause)
          setRaceError('Unable to initialize WebGL racing scene.')
          setRaceLoading(false)
        }
      })
    return () => {
      cancelled = true
      raceEngine.current?.dispose()
      raceEngine.current = null
    }
  }, [raceOpen, selectedTrack, difficulty, raceSession])

  useEffect(() => {
    racePausedRef.current = racePaused
    raceEngine.current?.pause(racePaused)
  }, [racePaused])

  function moveStick(event: ReactPointerEvent<HTMLDivElement>) {
    const bounds = event.currentTarget.getBoundingClientRect()
    let x = (event.clientX - bounds.left - bounds.width / 2) / (bounds.width / 2)
    let y = (event.clientY - bounds.top - bounds.height / 2) / (bounds.height / 2)
    const length = Math.hypot(x, y)
    if (length > 1) {
      x /= length
      y /= length
    }
    input.current.moveX = x
    input.current.moveY = y
    setStick({ x: x * 32, y: y * 32 })
  }

  function endStick() {
    input.current.moveX = 0
    input.current.moveY = 0
    setStick({ x: 0, y: 0 })
  }

  function finishLook(event: ReactPointerEvent<HTMLDivElement>) {
    if (look.current?.id === event.pointerId) look.current = null
    if (event.pointerType !== 'touch') {
      if (event.button === 0 || event.type === 'pointercancel') input.current.firing = false
      if (event.button === 2 || event.type === 'pointercancel') input.current.aiming = false
    }
  }

  const qualityPicker = (id: string) => (
    <label className="shooter-quality" htmlFor={id}>
      Graphics
      <select
        id={id}
        value={quality}
        onChange={(event) => changeQuality(event.target.value as GraphicsQuality)}
      >
        {Object.entries(qualityLabels).map(([value, label]) => (
          <option key={value} value={value}>
            {label}
          </option>
        ))}
      </select>
    </label>
  )

  const active = !paused && !loading && !error && hud.health > 0
  const raceActive = !racePaused && !raceLoading && !raceError && !raceHud.finished
  const trackMeta = TRACKS[selectedTrack]

  return (
    <section
      ref={sectionRef}
      id="game"
      className={`section-wrap shooter-section ${immersed ? 'is-immersed' : ''}`}
    >
      <div
        className={`game-immersed-backdrop ${immersed ? 'is-visible' : ''} ${
          gameMode === 'racing' ? `is-racing is-track-${selectedTrack}` : 'is-zombie'
        }`}
        style={{ '--race-accent': trackMeta.accent } as React.CSSProperties}
        aria-hidden="true"
      >
        {gameMode === 'racing' && (
          <div className="racing-art racing-art--fullscreen">
            <svg viewBox="0 0 100 94" className="racing-art-map" preserveAspectRatio="xMidYMid meet">
              <path d={TRACK_PREVIEWS[selectedTrack]} className="racing-art-track-glow" />
              <path d={TRACK_PREVIEWS[selectedTrack]} className="racing-art-track" />
            </svg>
          </div>
        )}
      </div>
      <div className="game-selector-bar" role="tablist" aria-label="Interactive game selector">
        <button
          type="button"
          role="tab"
          aria-selected={gameMode === 'zombie'}
          className={`game-selector-tab ${gameMode === 'zombie' ? 'is-active' : ''}`}
          onClick={() => setGameMode('zombie')}
        >
          <Crosshair size={16} />
          <span>Zombie Survival</span>
          <small>Iron Outpost</small>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={gameMode === 'racing'}
          className={`game-selector-tab ${gameMode === 'racing' ? 'is-active' : ''}`}
          onClick={() => setGameMode('racing')}
        >
          <Flag size={16} />
          <span>Circuit Racing</span>
          <small>Apex Circuit</small>
        </button>
      </div>

      {gameMode === 'zombie' ? (
        <div className="shooter-card" data-minime-perch="game-card">
          <div className="shooter-art" aria-hidden="true" />
          <div className="shooter-intro">
            <p className="eyebrow">
              <span />
              Interactive experience
            </p>
            <h2>
              IRON
              <br />
              OUTPOST<span>.</span>
            </h2>
            <p>
              Sector 07 has gone dark. Deploy into a rain-soaked coastal reactor complex, fight
              infected workers, feral hounds, Runners, Spitters and Splitters with your rifle,
              pistol and grenades.
            </p>
            <div className="shooter-launch-row">
              <button ref={launch} className="shooter-launch" onClick={start}>
                <Gamepad2 size={21} /> Press to play <Maximize size={17} />
              </button>
              {qualityPicker('shooter-launch-quality')}
            </div>
            <small>3D FIRST-PERSON SHOOTER / DESKTOP &amp; MOBILE</small>
          </div>
          <div className="shooter-card-label">
            <span /> SECTOR 07 / COASTAL REACTOR
          </div>
        </div>
      ) : (
        <div
          className={`shooter-card shooter-card--racing shooter-card--${selectedTrack}`}
          data-minime-perch="game-card"
          style={{ '--race-accent': trackMeta.accent } as React.CSSProperties}
        >
          <div className="racing-art" aria-hidden="true">
            <svg viewBox="0 0 100 94" className="racing-art-map" preserveAspectRatio="xMidYMid meet">
              <path d={TRACK_PREVIEWS[selectedTrack]} className="racing-art-track-glow" />
              <path d={TRACK_PREVIEWS[selectedTrack]} className="racing-art-track" />
            </svg>
          </div>
          <div className="shooter-intro shooter-intro--racing">
            <p className="eyebrow">
              <span />
              3D Circuit Racing
            </p>
            <h2>
              APEX
              <br />
              CIRCUIT<span>.</span>
            </h2>
            <p>
              Pick your circuit and take on five ruthless AI rivals using slip-angle drifting,
              corner-exit nitro boosts, and aggressive racing lines across three-lap battles.
            </p>

            <div className="racing-setup">
              <div className="racing-picker-group">
                <span className="racing-picker-label">Mode &amp; Network Play</span>
                <div className="racing-play-tabs" role="radiogroup" aria-label="Racing play mode">
                  <button
                    type="button"
                    role="radio"
                    aria-checked={playStyle === 'solo'}
                    className={`racing-play-tab ${playStyle === 'solo' ? 'is-active' : ''}`}
                    onClick={() => selectPlayStyle('solo')}
                  >
                    <Gauge size={14} /> Solo vs AI
                  </button>
                  <button
                    type="button"
                    role="radio"
                    aria-checked={playStyle === 'host'}
                    className={`racing-play-tab ${playStyle === 'host' ? 'is-active' : ''}`}
                    onClick={() => selectPlayStyle('host')}
                  >
                    <Wifi size={14} /> Host Room
                  </button>
                  <button
                    type="button"
                    role="radio"
                    aria-checked={playStyle === 'join'}
                    className={`racing-play-tab ${playStyle === 'join' ? 'is-active' : ''}`}
                    onClick={() => selectPlayStyle('join')}
                  >
                    <Users size={14} /> Join Room
                  </button>
                </div>
              </div>

              {playStyle !== 'solo' && (
                <div className="racing-mp-panel">
                  {!mpLobby ? (
                    <div className="racing-mp-form">
                      <label className="racing-mp-field">
                        <span>Your Racer Name</span>
                        <input
                          type="text"
                          maxLength={12}
                          value={playerName}
                          onChange={(e) => setPlayerName(e.target.value.toUpperCase())}
                          placeholder="RACER"
                        />
                      </label>

                      {playStyle === 'host' ? (
                        <div className="racing-mp-field">
                          <span>Create 4-Char Host ID</span>
                          <div className="racing-mp-code-row">
                            <input
                              type="text"
                              maxLength={4}
                              value={hostCodeInput}
                              onChange={(e) => setHostCodeInput(normalizeHostCode(e.target.value))}
                              placeholder="A7K9"
                              aria-label="4-character Host ID"
                            />
                            <button
                              type="button"
                              className="racing-mp-icon-btn"
                              title="Generate new 4-char Host ID"
                              aria-label="Generate new 4-char Host ID"
                              onClick={() => setHostCodeInput(generateHostCode())}
                            >
                              <RefreshCw size={15} />
                            </button>
                          </div>
                        </div>
                      ) : (
                        <label className="racing-mp-field">
                          <span>Enter 4-Char Host ID</span>
                          <input
                            type="text"
                            maxLength={4}
                            value={joinCodeInput}
                            onChange={(e) => setJoinCodeInput(normalizeHostCode(e.target.value))}
                            placeholder="A7K9"
                            aria-label="Join 4-character Host ID"
                          />
                        </label>
                      )}

                      <div className="racing-mp-actions">
                        {playStyle === 'host' && (
                          <label className="racing-mp-check">
                            <input
                              type="checkbox"
                              checked={fillAi}
                              onChange={(e) => setFillAi(e.target.checked)}
                            />
                            <span>Include AI pack (up to 6 cars)</span>
                          </label>
                        )}
                        <button
                          type="button"
                          className="racing-mp-connect-btn"
                          disabled={mpBusy}
                          onClick={() => void handleConnectLobby(playStyle === 'host' ? 'host' : 'join')}
                        >
                          {mpBusy
                            ? 'CONNECTING...'
                            : playStyle === 'host'
                              ? 'CREATE HOST ROOM'
                              : 'JOIN HOST ROOM'}
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="racing-mp-lobby">
                      <div className="racing-mp-lobby-head">
                        <div className="racing-mp-code-badge">
                          <small>HOST ID</small>
                          <strong>{mpLobby.code}</strong>
                          <button
                            type="button"
                            onClick={() => handleCopyCode(mpLobby.code)}
                            title="Copy Host ID"
                            aria-label="Copy Host ID"
                          >
                            {copiedCode ? <Check size={13} /> : <Copy size={13} />}
                          </button>
                        </div>
                        <div className="racing-mp-meta">
                          <span>{mpLobby.transportLabel}</span>
                          <small>{mpLobby.players.length} / 6 Racers Connected</small>
                        </div>
                        <button
                          type="button"
                          className="racing-mp-leave"
                          onClick={leaveMultiplayerLobby}
                        >
                          Leave
                        </button>
                      </div>

                      {mpLobby.lanUrls.length > 0 && playStyle === 'host' && (
                        <div className="racing-mp-lan-hint">
                          <small>Same-WiFi URL:</small>{' '}
                          <code>{mpLobby.lanUrls[0]}</code>
                        </div>
                      )}

                      <div className="racing-mp-roster">
                        {mpLobby.players.map((p) => (
                          <span key={p.peerId} className="racing-mp-player">
                            <i style={{ background: p.cssColor }} />
                            <b>{p.name}</b>
                            {p.isHost && <small>HOST</small>}
                          </span>
                        ))}
                      </div>

                      {playStyle === 'host' && (
                        <label className="racing-mp-check">
                          <input
                            type="checkbox"
                            checked={fillAi}
                            onChange={(e) => {
                              const nextFill = e.target.checked
                              setFillAi(nextFill)
                              mpSessionRef.current?.updateConfig(selectedTrack, difficulty, nextFill)
                            }}
                          />
                          <span>Fill empty slots with AI opponents</span>
                        </label>
                      )}
                    </div>
                  )}
                  {mpError && <p className="racing-mp-error">{mpError}</p>}
                </div>
              )}

              <div className="racing-picker-group">
                <span className="racing-picker-label">
                  Choose Map {playStyle === 'join' && mpLobby ? '(Controlled by Host)' : ''}
                </span>
                <div className="racing-map-grid" role="radiogroup" aria-label="Select race track">
                  {(Object.keys(TRACKS) as TrackId[]).map((id) => {
                    const item = TRACKS[id]
                    const lockedByHost = playStyle === 'join' && Boolean(mpLobby)
                    return (
                      <button
                        key={id}
                        type="button"
                        role="radio"
                        disabled={lockedByHost}
                        aria-checked={selectedTrack === id}
                        className={`racing-map-pill ${selectedTrack === id ? 'is-active' : ''}`}
                        onClick={() => {
                          setSelectedTrack(id)
                          if (mpSessionRef.current?.isHost) {
                            mpSessionRef.current.updateConfig(id, difficulty, fillAi)
                          }
                        }}
                      >
                        <strong>{item.name}</strong>
                        <small>{item.difficultyTag}</small>
                      </button>
                    )
                  })}
                </div>
              </div>

              <div className="racing-picker-group">
                <span className="racing-picker-label">
                  AI Opponents {playStyle === 'join' && mpLobby ? '(Controlled by Host)' : ''}
                </span>
                <div className="racing-diff-row" role="radiogroup" aria-label="Opponent toughness">
                  {(Object.keys(difficultyLabels) as RaceDifficulty[]).map((tier) => {
                    const lockedByHost = playStyle === 'join' && Boolean(mpLobby)
                    return (
                      <button
                        key={tier}
                        type="button"
                        role="radio"
                        disabled={lockedByHost}
                        aria-checked={difficulty === tier}
                        className={`racing-diff-pill ${difficulty === tier ? 'is-active' : ''}`}
                        onClick={() => {
                          setDifficulty(tier)
                          if (mpSessionRef.current?.isHost) {
                            mpSessionRef.current.updateConfig(selectedTrack, tier, fillAi)
                          }
                        }}
                      >
                        <strong>{difficultyLabels[tier].label}</strong>
                        <small>{difficultyLabels[tier].hint}</small>
                      </button>
                    )
                  })}
                </div>
              </div>
            </div>

            <div className="shooter-launch-row">
              {playStyle === 'solo' && (
                <button
                  ref={raceLaunch}
                  className="shooter-launch shooter-launch--racing"
                  onClick={() => startRace()}
                >
                  <Gauge size={21} /> Start race <Maximize size={17} />
                </button>
              )}
              {playStyle === 'host' && mpLobby && (
                <button
                  ref={raceLaunch}
                  className="shooter-launch shooter-launch--racing"
                  onClick={() => mpSessionRef.current?.startRace()}
                >
                  <Gauge size={21} /> Start network race ({mpLobby.players.length}) <Maximize size={17} />
                </button>
              )}
              {playStyle === 'join' && mpLobby && (
                <div className="racing-waiting-pill">Waiting for host to launch race...</div>
              )}
              {qualityPicker('racing-launch-quality')}
            </div>
            <small>3D ARCADE-SIM RACING · 6-CAR GRID · {trackMeta.laps} LAPS</small>
          </div>
          <div className="shooter-card-label">
            <span /> {trackMeta.name.toUpperCase()} / {difficultyLabels[difficulty].label.toUpperCase()}
          </div>
        </div>
      )}

      {open &&
        createPortal(
          <div
            ref={overlay}
            className="shooter-overlay"
            role="dialog"
            aria-modal="true"
            aria-label="Iron Outpost game"
            tabIndex={-1}
          >
            <div
              ref={stage}
              className="shooter-stage"
              onContextMenu={(event) => event.preventDefault()}
              onPointerDown={(event) => {
                if (!active) return
                engine.current?.resumeAudio()
                if (!mobile && event.button === 0) {
                  input.current.firing = true
                  input.current.firePressed = true
                }
                if (!mobile && event.button === 2) input.current.aiming = true
                if (!document.pointerLockElement && !look.current) {
                  event.currentTarget.setPointerCapture(event.pointerId)
                  look.current = { id: event.pointerId, x: event.clientX, y: event.clientY }
                }
              }}
              onPointerMove={(event) => {
                const previous = look.current
                if (!previous || previous.id !== event.pointerId || document.pointerLockElement) {
                  return
                }
                input.current.lookX += event.clientX - previous.x
                input.current.lookY += event.clientY - previous.y
                look.current = { id: event.pointerId, x: event.clientX, y: event.clientY }
              }}
              onPointerUp={finishLook}
              onPointerCancel={finishLook}
            />
            {active && hud.aiming && hud.weapon === 'rifle' && (
              <div className="shooter-scope" aria-hidden="true">
                <div>
                  <i />
                  <b />
                  <span />
                </div>
              </div>
            )}
            <div
              className="shooter-vignette"
              style={{ opacity: hud.damage * 0.8 }}
              aria-hidden="true"
            />
            <div className="shooter-top">
              <div>
                <b>
                  IRON OUTPOST <span>/ 07</span>
                </b>
                <small>
                  {qualityLabels[quality].toUpperCase()} {hud.fps > 0 && '/ ' + hud.fps + ' FPS'}
                </small>
              </div>
              <button onClick={pauseGame} aria-label="Pause game">
                <Pause size={20} />
              </button>
              <button onClick={close} aria-label="Exit game">
                <X size={20} />
              </button>
            </div>
            {!loading && (
              <>
                <div className="shooter-objective">
                  <span>
                    WAVE {String(hud.wave).padStart(2, '0')} <i />{' '}
                    {String(hud.remaining).padStart(2, '0')} HOSTILES
                  </span>
                  <strong>{hud.status}</strong>
                </div>
                <div
                  className={
                    'shooter-crosshair' +
                    (hud.aiming ? ' is-aiming' : '') +
                    (hud.aiming && hud.weapon === 'pistol' ? ' is-pistol-ads' : '')
                  }
                  aria-hidden="true"
                >
                  <i />
                  <i />
                  <i />
                  <i />
                  <b />
                </div>
                <div
                  className="shooter-hitmarker"
                  style={{ opacity: hud.hit }}
                  aria-hidden="true"
                >
                  ×
                </div>
                <div className="shooter-bottom">
                  <div className="shooter-armor">
                    <small>SUIT INTEGRITY</small>
                    <strong>
                      {hud.health}
                      <span>%</span>
                    </strong>
                    <div className="shooter-health">
                      <i
                        style={{
                          width: hud.health + '%',
                          background: hud.health < 30 ? '#e76d49' : undefined,
                        }}
                      />
                    </div>
                  </div>
                  <div className="shooter-ammo">
                    <small>{hud.weapon === 'rifle' ? 'C-07 COIL RIFLE / AUTO' : 'P-12 SIDEARM · RDS'}</small>
                    <strong>
                      {String(hud.ammo).padStart(2, '0')}
                      <span> / {hud.reserve}</span>
                    </strong>
                    <small>
                      {hud.kills} ELIMINATIONS · {hud.grenades} GRENADES
                    </small>
                  </div>
                </div>
                {!mobile && (
                  <div className="shooter-hints">
                    WASD MOVE · MOUSE AIM · LMB FIRE · RMB/F SIGHTS · 1/2/Q WEAPON · G GRENADE · R
                    RELOAD · SPACE JUMP · SHIFT SPRINT · ESC PAUSE
                  </div>
                )}
              </>
            )}
            {mobile && active && (
              <div className="shooter-touch">
                <div
                  className="shooter-stick"
                  onPointerDown={(event) => {
                    event.currentTarget.setPointerCapture(event.pointerId)
                    moveStick(event)
                  }}
                  onPointerMove={(event) => {
                    if (event.currentTarget.hasPointerCapture(event.pointerId)) moveStick(event)
                  }}
                  onPointerUp={endStick}
                  onPointerCancel={endStick}
                  aria-label="Movement joystick"
                >
                  <i style={{ transform: `translate(${stick.x}px, ${stick.y}px)` }} />
                </div>
                <div className="shooter-touch-actions">
                  <button
                    className={gyroEnabled && !gyroDenied ? 'is-active' : ''}
                    onPointerDown={toggleMobileGyro}
                    title="Toggle gyroscope aim"
                  >
                    {gyroEnabled && !gyroDenied ? 'GYRO ON' : 'GYRO OFF'}
                  </button>
                  <button
                    onPointerDown={() => {
                      input.current.jump = true
                    }}
                  >
                    JUMP
                  </button>
                  <button
                    onPointerDown={() => {
                      input.current.reload = true
                    }}
                  >
                    RELOAD
                  </button>
                  <button
                    onPointerDown={() => {
                      input.current.weapon = 'swap'
                    }}
                  >
                    {hud.weapon === 'rifle' ? 'PISTOL' : 'RIFLE'}
                  </button>
                  <button
                    onPointerDown={() => {
                      input.current.grenade = true
                    }}
                  >
                    GREN {hud.grenades}
                  </button>
                  <button
                    className={hud.aiming ? 'is-active' : ''}
                    onPointerDown={() => {
                      input.current.aiming = !input.current.aiming
                    }}
                  >
                    ADS
                  </button>
                  <button
                    className="shooter-fire"
                    onPointerDown={(event) => {
                      engine.current?.resumeAudio()
                      event.currentTarget.setPointerCapture(event.pointerId)
                      input.current.firing = true
                      input.current.firePressed = true
                    }}
                    onPointerUp={() => {
                      input.current.firing = false
                    }}
                    onPointerCancel={() => {
                      input.current.firing = false
                    }}
                  >
                    <Crosshair size={20} /> FIRE
                  </button>
                </div>
              </div>
            )}
            {loading && (
              <div className="shooter-menu shooter-loading">
                <div>
                  <p>SECTOR 07</p>
                  <h2>DEPLOYING</h2>
                  <div className="shooter-loadbar">
                    <i />
                  </div>
                  <p>Preparing terrain, weapons and lighting.</p>
                </div>
              </div>
            )}
            {!loading && (paused || hud.health <= 0 || error) && (
              <div className="shooter-menu">
                <div>
                  <p>IRON OUTPOST / SECTOR 07</p>
                  <h2>{error ? 'UNAVAILABLE' : hud.health <= 0 ? 'MISSION FAILED' : 'PAUSED'}</h2>
                  <p>
                    {error ||
                      (hud.health <= 0
                        ? `Eliminations: ${hud.kills} / Wave ${hud.wave}`
                        : mobile
                          ? 'Tilt phone to aim with Gyro, drag to turn fast, and use the joystick to move.'
                          : 'WASD to move, hold right-click or F for sights, 1/2 to switch weapons, G to throw a grenade.')}
                  </p>
                  {qualityPicker('shooter-pause-quality')}
                  <button onClick={hud.health <= 0 || error ? retry : resume}>
                    {error ? 'TRY AGAIN' : hud.health <= 0 ? 'REDEPLOY' : 'RESUME'}
                  </button>
                  <button onClick={close}>RETURN TO PORTFOLIO</button>
                </div>
              </div>
            )}
          </div>,
          document.body,
        )}

      {raceOpen &&
        createPortal(
          <div
            ref={raceOverlay}
            className={`shooter-overlay racing-overlay ${
              raceHud.boosting || raceHud.speedKmh > 215 ? 'is-highspeed' : ''
            }`}
            role="dialog"
            aria-modal="true"
            aria-label="Apex Circuit racing game"
            tabIndex={-1}
          >
            <div ref={raceStage} className="shooter-stage" />
            <div className="racing-speed-fx" aria-hidden="true" />

            <div className="shooter-top racing-top">
              <div>
                <b>
                  {raceHud.trackName.toUpperCase()}{' '}
                  <span>
                    / {raceHud.roomCode ? `HOST ID ${raceHud.roomCode}` : difficultyLabels[difficulty].label.toUpperCase()}
                  </span>
                </b>
                <small>
                  {qualityLabels[quality].toUpperCase()} · {raceHud.cameraMode} CAM{' '}
                  {raceHud.fps > 0 && `/ ${raceHud.fps} FPS`}
                </small>
              </div>
              <button
                type="button"
                onClick={() => {
                  raceInput.current.cameraToggle = true
                }}
                aria-label="Switch camera"
                title="Switch camera (C)"
              >
                <Camera size={19} />
              </button>
              <button
                type="button"
                onClick={() => {
                  raceInput.current.resetCar = true
                }}
                aria-label="Reset car to track"
                title="Reset car to track (R)"
              >
                <RotateCcw size={19} />
              </button>
              <button type="button" onClick={pauseRace} aria-label="Pause race">
                <Pause size={20} />
              </button>
              <button type="button" onClick={closeRace} aria-label="Exit race">
                <X size={20} />
              </button>
            </div>

            {!raceLoading && !raceError && (
              <>
                {raceHud.countdown > 0 && (
                  <div className="racing-countdown" aria-live="assertive">
                    <span>{raceHud.countdown}</span>
                  </div>
                )}

                {raceHud.wrongWay && (
                  <div className="racing-wrong-way" role="status">
                    WRONG WAY · PRESS R TO RESET
                  </div>
                )}

                {raceHud.minimapPath && (
                  <div className="racing-minimap" aria-label="Track minimap">
                    <svg viewBox="0 0 100 100">
                      <path d={raceHud.minimapPath} className="racing-minimap-path" />
                      {raceHud.carDots.map((dot, idx) => (
                        <circle
                          key={idx}
                          cx={dot.x}
                          cy={dot.y}
                          r={dot.isPlayer ? 4.2 : 2.8}
                          fill={dot.color}
                          stroke="#0a1116"
                          strokeWidth={dot.isPlayer ? 1.4 : 0.9}
                        />
                      ))}
                    </svg>
                  </div>
                )}

                <div className="shooter-bottom racing-bottom">
                  <div className="racing-telemetry-left">
                    <div className="racing-pos-block">
                      <small>POSITION</small>
                      <strong>
                        P{raceHud.position}
                        <span> / {raceHud.totalCars}</span>
                      </strong>
                    </div>
                    <div className="racing-lap-block">
                      <small>
                        LAP {raceHud.lap} / {raceHud.laps}
                      </small>
                      <div className="racing-times">
                        <span>LAP {formatRaceTime(raceHud.currentLapTime)}</span>
                        <span>BEST {formatRaceTime(raceHud.bestLapTime)}</span>
                      </div>
                    </div>
                  </div>

                  <div className="racing-telemetry-right">
                    <div className="racing-badges">
                      {raceHud.offTrack && <span className="racing-badge is-offtrack">OFF-TRACK</span>}
                      {raceHud.drafting && <span className="racing-badge is-drafting">SLIPSTREAM</span>}
                      {raceHud.drifting && <span className="racing-badge is-drift">DRIFT</span>}
                      {raceHud.boosting && <span className="racing-badge is-nitro">NITRO</span>}
                    </div>
                    <div className="racing-speed-row">
                      <span className="racing-gear-pill" aria-label={`Gear ${raceHud.gear}`}>
                        G{raceHud.gear}
                      </span>
                      <strong>
                        {raceHud.speedKmh}
                        <span> KM/H</span>
                      </strong>
                    </div>
                    <div className="racing-rpm-wrap" aria-label={`Engine RPM ${raceHud.rpm}%`}>
                      <div className="racing-rpm-bar">
                        <i
                          className={raceHud.rpm >= 84 ? 'is-redline' : ''}
                          style={{ width: `${raceHud.rpm}%` }}
                        />
                      </div>
                    </div>
                    <div className="racing-nitro-wrap">
                      <small>
                        <Flame size={12} /> NITRO {raceHud.nitro}%
                      </small>
                      <div className="racing-nitro-bar">
                        <i style={{ width: `${raceHud.nitro}%` }} />
                      </div>
                    </div>
                  </div>
                </div>

                {!mobile && (
                  <div className="shooter-hints">
                    W/↑ ACCEL · S/↓ BRAKE · A/D OR ←/→ STEER · SPACE NITRO · SHIFT DRIFT · C CAMERA ·
                    R RESET · ESC PAUSE
                  </div>
                )}
              </>
            )}

            {mobile && raceActive && (
              <div className="racing-touch" onContextMenu={(e) => e.preventDefault()}>
                <div className="racing-touch-steer">
                  <button
                    type="button"
                    aria-label="Steer left"
                    onPointerDown={(e) => {
                      capturePointerSafe(e)
                      raceEngine.current?.resumeAudio()
                      raceInput.current.steer = -1
                    }}
                    onPointerUp={() => {
                      raceInput.current.steer = 0
                    }}
                    onPointerCancel={() => {
                      raceInput.current.steer = 0
                    }}
                    onLostPointerCapture={() => {
                      raceInput.current.steer = 0
                    }}
                  >
                    ◀
                  </button>
                  <button
                    type="button"
                    aria-label="Steer right"
                    onPointerDown={(e) => {
                      capturePointerSafe(e)
                      raceEngine.current?.resumeAudio()
                      raceInput.current.steer = 1
                    }}
                    onPointerUp={() => {
                      raceInput.current.steer = 0
                    }}
                    onPointerCancel={() => {
                      raceInput.current.steer = 0
                    }}
                    onLostPointerCapture={() => {
                      raceInput.current.steer = 0
                    }}
                  >
                    ▶
                  </button>
                </div>
                <div className="racing-touch-pedals">
                  <button
                    type="button"
                    onPointerDown={(e) => {
                      capturePointerSafe(e)
                      raceEngine.current?.resumeAudio()
                      raceInput.current.drift = true
                    }}
                    onPointerUp={() => {
                      raceInput.current.drift = false
                    }}
                    onPointerCancel={() => {
                      raceInput.current.drift = false
                    }}
                    onLostPointerCapture={() => {
                      raceInput.current.drift = false
                    }}
                  >
                    DRIFT
                  </button>
                  <button
                    type="button"
                    className={`is-nitro ${raceHud.boosting ? 'is-boosting' : ''}`}
                    onPointerDown={(e) => {
                      capturePointerSafe(e)
                      raceEngine.current?.resumeAudio()
                      raceInput.current.nitro = true
                    }}
                    onPointerUp={() => {
                      raceInput.current.nitro = false
                    }}
                    onPointerCancel={() => {
                      raceInput.current.nitro = false
                    }}
                    onLostPointerCapture={() => {
                      raceInput.current.nitro = false
                    }}
                  >
                    NITRO
                  </button>
                  <button
                    type="button"
                    onPointerDown={(e) => {
                      capturePointerSafe(e)
                      raceEngine.current?.resumeAudio()
                      raceInput.current.brake = 1
                    }}
                    onPointerUp={() => {
                      raceInput.current.brake = 0
                    }}
                    onPointerCancel={() => {
                      raceInput.current.brake = 0
                    }}
                    onLostPointerCapture={() => {
                      raceInput.current.brake = 0
                    }}
                  >
                    BRAKE
                  </button>
                  <button
                    type="button"
                    className="is-gas"
                    onPointerDown={(e) => {
                      capturePointerSafe(e)
                      raceEngine.current?.resumeAudio()
                      raceInput.current.throttle = 1
                    }}
                    onPointerUp={() => {
                      raceInput.current.throttle = 0
                    }}
                    onPointerCancel={() => {
                      raceInput.current.throttle = 0
                    }}
                    onLostPointerCapture={() => {
                      raceInput.current.throttle = 0
                    }}
                  >
                    GAS
                  </button>
                </div>
              </div>
            )}

            {raceLoading && (
              <div className="shooter-menu shooter-loading">
                <div>
                  <p>{trackMeta.name.toUpperCase()}</p>
                  <h2>GRIDDING</h2>
                  <div className="shooter-loadbar">
                    <i />
                  </div>
                  <p>Building circuit, physics, and AI rivals.</p>
                </div>
              </div>
            )}

            {!raceLoading && (racePaused || raceHud.finished || raceError) && (
              <div className="shooter-menu">
                <div className="racing-menu-card">
                  <p>
                    {trackMeta.name.toUpperCase()} / {difficultyLabels[difficulty].label.toUpperCase()}
                  </p>
                  <h2>
                    {raceError
                      ? 'UNAVAILABLE'
                      : raceHud.finished
                        ? raceHud.position === 1
                          ? 'VICTORY · P1'
                          : `FINISHED P${raceHud.position}`
                        : 'RACE PAUSED'}
                  </h2>

                  {raceHud.finished && raceHud.standings.length > 0 && (
                    <div className="racing-standings">
                      <div className="racing-standings-head">
                        <Trophy size={14} /> FINAL STANDINGS
                      </div>
                      {raceHud.standings.map((row) => (
                        <div
                          key={row.id}
                          className={`racing-standing-row ${row.isPlayer ? 'is-player' : ''}`}
                        >
                          <span>#{row.position}</span>
                          <i style={{ background: row.color }} />
                          <strong>{row.name}</strong>
                          <small>
                            {row.finishTime !== null
                              ? formatRaceTime(row.finishTime)
                              : `LAP ${row.lap}`}
                          </small>
                        </div>
                      ))}
                    </div>
                  )}

                  {!raceHud.finished && !raceError && (
                    <p>
                      Drift with Shift to recharge Nitro, hit apexes cleanly, and use Space on
                      straights to overtake the pack.
                    </p>
                  )}

                  <div className="racing-menu-selects">
                    {!mpLobby && (
                      <>
                        <label className="shooter-quality" htmlFor="race-pause-map">
                          Map
                          <select
                            id="race-pause-map"
                            value={selectedTrack}
                            onChange={(e) => {
                              const nextTrack = e.target.value as TrackId
                              resetRaceInput()
                              setSelectedTrack(nextTrack)
                              setRaceHud({ ...initialRaceHud, trackName: TRACKS[nextTrack].name, laps: TRACKS[nextTrack].laps })
                              setRacePaused(false)
                              racePausedRef.current = false
                              setRaceLoading(true)
                            }}
                          >
                            {(Object.keys(TRACKS) as TrackId[]).map((id) => (
                              <option key={id} value={id}>
                                {TRACKS[id].name}
                              </option>
                            ))}
                          </select>
                        </label>
                        <label className="shooter-quality" htmlFor="race-pause-diff">
                          Opponents
                          <select
                            id="race-pause-diff"
                            value={difficulty}
                            onChange={(e) => {
                              resetRaceInput()
                              setDifficulty(e.target.value as RaceDifficulty)
                              setRaceHud({ ...initialRaceHud, trackName: TRACKS[selectedTrack].name, laps: TRACKS[selectedTrack].laps })
                              setRacePaused(false)
                              racePausedRef.current = false
                              setRaceLoading(true)
                            }}
                          >
                            {(Object.keys(difficultyLabels) as RaceDifficulty[]).map((tier) => (
                              <option key={tier} value={tier}>
                                {difficultyLabels[tier].label}
                              </option>
                            ))}
                          </select>
                        </label>
                      </>
                    )}
                    {qualityPicker('racing-pause-quality')}
                  </div>

                  {!raceHud.finished && !raceError && (
                    <button type="button" onClick={resumeRace}>
                      RESUME RACE
                    </button>
                  )}
                  {!mpLobby && (
                    <button type="button" onClick={restartRace}>
                      {raceHud.finished || raceError ? 'RACE AGAIN' : 'RESTART RACE'}
                    </button>
                  )}
                  <button type="button" onClick={closeRace}>
                    RETURN TO PORTFOLIO
                  </button>
                </div>
              </div>
            )}
          </div>,
          document.body,
        )}
    </section>
  )
}
