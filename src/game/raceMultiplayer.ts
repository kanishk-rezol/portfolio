import Peer, { type DataConnection } from 'peerjs'
import type { RaceDifficulty } from './racing'
import type { TrackId } from './racetracks'

const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'

export const PLAYER_PALETTE: Array<{ hex: number; css: string }> = [
  { hex: 0x35d6c5, css: '#67eadb' },
  { hex: 0xff5236, css: '#ff5236' },
  { hex: 0xffbe3d, css: '#ffbe3d' },
  { hex: 0xa78bfa, css: '#a78bfa' },
  { hex: 0x38bdf8, css: '#38bdf8' },
  { hex: 0xf472b6, css: '#f472b6' },
]

export interface LobbyPlayer {
  peerId: string
  name: string
  colorHex: number
  cssColor: string
  isHost: boolean
}

export interface LobbyState {
  code: string
  trackId: TrackId
  difficulty: RaceDifficulty
  fillAi: boolean
  started: boolean
  players: LobbyPlayer[]
  lanUrls: string[]
  transportLabel: string
}

export interface CarNetState {
  id: string
  name: string
  cssColor: string
  colorHex: number
  isHuman: boolean
  x: number
  y: number
  z: number
  vx: number
  vz: number
  yaw: number
  steerVisual: number
  wheelSpin: number
  brakeHeat: number
  gear: number
  rpmNorm: number
  nitro: number
  drifting: boolean
  boosting: boolean
  drafting: boolean
  offTrack: boolean
  braking: boolean
  lap: number
  totalDist: number
  bestLap: number | null
  finished: boolean
  finishTime: number | null
}

export interface HostRaceSnapshot {
  countdown: number
  raceTime: number
  cars: CarNetState[]
}

export interface RaceMpCallbacks {
  onLobby: (lobby: LobbyState) => void
  onStart: (lobby: LobbyState) => void
  onHostSnapshot?: (snapshot: HostRaceSnapshot) => void
  onPeerState?: (peerId: string, state: CarNetState) => void
  onPeerLeft?: (peerId: string) => void
  onClosed?: (reason: string) => void
  onError?: (message: string) => void
}

export interface RaceMultiplayerSession {
  localPeerId: string
  isHost: boolean
  updateConfig: (trackId: TrackId, difficulty: RaceDifficulty, fillAi: boolean) => void
  startRace: () => void
  sendHostSnapshot: (snapshot: HostRaceSnapshot) => void
  sendPeerState: (state: CarNetState) => void
  setCallbacks: (next: Partial<RaceMpCallbacks>) => void
  close: () => void
}

export function normalizeHostCode(raw: string): string {
  return raw
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, 4)
}

export function generateHostCode(): string {
  let out = ''
  for (let i = 0; i < 4; i++) {
    out += CODE_ALPHABET[Math.floor(Math.random() * CODE_ALPHABET.length)]
  }
  return out
}

function makePeerId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return 'p-' + crypto.randomUUID().slice(0, 8)
  }
  return 'p-' + Math.random().toString(36).slice(2, 10)
}

interface ProbeInfo {
  ok: boolean
  lanUrls: string[]
}

async function probeLanServer(): Promise<ProbeInfo | null> {
  try {
    const controller = new AbortController()
    const timer = window.setTimeout(() => controller.abort(), 500)
    const res = await fetch('/__race-info', { signal: controller.signal, cache: 'no-store' })
    window.clearTimeout(timer)
    if (!res.ok) return null
    const data = (await res.json()) as Partial<ProbeInfo>
    if (!data.ok) return null
    return { ok: true, lanUrls: Array.isArray(data.lanUrls) ? data.lanUrls : [] }
  } catch {
    return null
  }
}

function createLanWsSession(
  mode: 'host' | 'join',
  code: string,
  playerName: string,
  lanUrls: string[],
  initConfig: { trackId: TrackId; difficulty: RaceDifficulty; fillAi: boolean },
  callbacks: RaceMpCallbacks,
): Promise<RaceMultiplayerSession> {
  return new Promise((resolve, reject) => {
    const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:'
    const ws = new WebSocket(`${proto}//${window.location.host}/__race-ws`)
    const localPeerId = makePeerId()
    const isHost = mode === 'host'
    let settled = false
    let cb: RaceMpCallbacks = { ...callbacks }
    let closedByUser = false

    const timeout = window.setTimeout(() => {
      if (!settled) {
        settled = true
        ws.close()
        reject(new Error('Timed out connecting to LAN race server.'))
      }
    }, 3500)

    ws.addEventListener('open', () => {
      if (mode === 'host') {
        ws.send(
          JSON.stringify({
            type: 'host',
            code,
            peerId: localPeerId,
            name: playerName,
            trackId: initConfig.trackId,
            difficulty: initConfig.difficulty,
            fillAi: initConfig.fillAi,
          }),
        )
      } else {
        ws.send(JSON.stringify({ type: 'join', code, peerId: localPeerId, name: playerName }))
      }
    })

    ws.addEventListener('message', (event) => {
      let msg: Record<string, unknown>
      try {
        msg = JSON.parse(String(event.data)) as Record<string, unknown>
      } catch {
        return
      }

      if (msg.type === 'error') {
        const message = String(msg.message ?? 'Multiplayer error')
        if (!settled) {
          window.clearTimeout(timeout)
          settled = true
          ws.close()
          reject(new Error(message))
        } else {
          cb.onError?.(message)
        }
        return
      }

      if (msg.type === 'hosted' || msg.type === 'joined') {
        window.clearTimeout(timeout)
        const rawLobby = msg.lobby as Omit<LobbyState, 'lanUrls' | 'transportLabel'>
        const lobby: LobbyState = {
          ...rawLobby,
          lanUrls,
          transportLabel: 'Same-Network LAN Server',
        }
        if (!settled) {
          settled = true
          resolve({
            localPeerId,
            isHost,
            updateConfig(trackId, difficulty, fillAi) {
              if (ws.readyState === WebSocket.OPEN) {
                ws.send(JSON.stringify({ type: 'config', trackId, difficulty, fillAi }))
              }
            },
            startRace() {
              if (ws.readyState === WebSocket.OPEN) {
                ws.send(JSON.stringify({ type: 'start' }))
              }
            },
            sendHostSnapshot(snapshot) {
              if (ws.readyState === WebSocket.OPEN) {
                ws.send(JSON.stringify({ type: 'host_snapshot', snapshot }))
              }
            },
            sendPeerState(state) {
              if (ws.readyState === WebSocket.OPEN) {
                ws.send(JSON.stringify({ type: 'peer_state', state }))
              }
            },
            setCallbacks(next) {
              cb = { ...cb, ...next }
            },
            close() {
              closedByUser = true
              if (ws.readyState === WebSocket.OPEN) {
                ws.send(JSON.stringify({ type: 'leave' }))
              }
              ws.close()
            },
          })
        }
        cb.onLobby(lobby)
        return
      }

      if (msg.type === 'lobby') {
        const rawLobby = msg.lobby as Omit<LobbyState, 'lanUrls' | 'transportLabel'>
        cb.onLobby({ ...rawLobby, lanUrls, transportLabel: 'Same-Network LAN Server' })
      } else if (msg.type === 'start') {
        const rawLobby = msg.lobby as Omit<LobbyState, 'lanUrls' | 'transportLabel'>
        cb.onStart({ ...rawLobby, lanUrls, transportLabel: 'Same-Network LAN Server' })
      } else if (msg.type === 'host_snapshot') {
        cb.onHostSnapshot?.(msg.snapshot as HostRaceSnapshot)
      } else if (msg.type === 'peer_state') {
        cb.onPeerState?.(String(msg.peerId ?? ''), msg.state as CarNetState)
      } else if (msg.type === 'peer_left') {
        cb.onPeerLeft?.(String(msg.peerId ?? ''))
      } else if (msg.type === 'closed') {
        cb.onClosed?.(String(msg.message ?? 'Lobby closed.'))
      }
    })

    ws.addEventListener('close', () => {
      window.clearTimeout(timeout)
      if (!settled) {
        settled = true
        reject(new Error('LAN WebSocket connection closed.'))
      } else if (!closedByUser) {
        cb.onClosed?.('Connection to LAN host closed.')
      }
    })

    ws.addEventListener('error', () => {
      window.clearTimeout(timeout)
      if (!settled) {
        settled = true
        reject(new Error('Unable to reach LAN race server.'))
      }
    })
  })
}

function peerRoomId(code: string) {
  return `apex-circuit-kp-${code}`
}

function createPeerJsSession(
  mode: 'host' | 'join',
  code: string,
  playerName: string,
  initConfig: { trackId: TrackId; difficulty: RaceDifficulty; fillAi: boolean },
  callbacks: RaceMpCallbacks,
): Promise<RaceMultiplayerSession> {
  return new Promise((resolve, reject) => {
    const localPeerId = makePeerId()
    const isHost = mode === 'host'
    let cb: RaceMpCallbacks = { ...callbacks }
    let settled = false
    let closedByUser = false

    // Also attach BroadcastChannel on same browser/device for instant same-machine multi-tab play
    const bc =
      typeof BroadcastChannel !== 'undefined'
        ? new BroadcastChannel(`apex-circuit-mp-${code}`)
        : null

    const hostPeerKey = peerRoomId(code)
    const peer = isHost ? new Peer(hostPeerKey) : new Peer()
    const clientConns = new Map<string, { conn: DataConnection; peerId: string }>()
    let hostConn: DataConnection | null = null

    let lobby: LobbyState = {
      code,
      trackId: initConfig.trackId,
      difficulty: initConfig.difficulty,
      fillAi: initConfig.fillAi,
      started: false,
      players: isHost
        ? [
            {
              peerId: localPeerId,
              name: playerName || 'HOST',
              colorHex: PLAYER_PALETTE[0].hex,
              cssColor: PLAYER_PALETTE[0].css,
              isHost: true,
            },
          ]
        : [],
      lanUrls: [],
      transportLabel: 'WebRTC Peer-to-Peer',
    }

    function hostBroadcast(msg: unknown) {
      for (const entry of clientConns.values()) {
        if (entry.conn.open) entry.conn.send(msg)
      }
      bc?.postMessage({ from: localPeerId, payload: msg })
    }

    function cleanup() {
      closedByUser = true
      bc?.close()
      hostConn?.close()
      for (const entry of clientConns.values()) entry.conn.close()
      clientConns.clear()
      peer.destroy()
    }

    const connectTimer = window.setTimeout(() => {
      if (!settled) {
        settled = true
        cleanup()
        reject(
          new Error(
            mode === 'host'
              ? 'Could not reach P2P signaling server (for offline Wi-Fi, run "npm run lan").'
              : `No race found for Host ID "${code}" on network.`,
          ),
        )
      }
    }, 8000)

    const sessionApi: RaceMultiplayerSession = {
      localPeerId,
      isHost,
      updateConfig(trackId, difficulty, fillAi) {
        if (!isHost) return
        lobby = { ...lobby, trackId, difficulty, fillAi }
        cb.onLobby(lobby)
        hostBroadcast({ type: 'lobby', lobby })
      },
      startRace() {
        if (!isHost) return
        lobby = { ...lobby, started: true }
        hostBroadcast({ type: 'start', lobby })
        cb.onStart(lobby)
      },
      sendHostSnapshot(snapshot) {
        if (!isHost) return
        hostBroadcast({ type: 'host_snapshot', snapshot })
      },
      sendPeerState(state) {
        if (isHost) return
        const msg = { type: 'peer_state', peerId: localPeerId, state }
        if (hostConn?.open) hostConn.send(msg)
        bc?.postMessage({ from: localPeerId, payload: msg })
      },
      setCallbacks(next) {
        cb = { ...cb, ...next }
      },
      close() {
        if (isHost) hostBroadcast({ type: 'closed', message: 'Host left the lobby.' })
        else bc?.postMessage({ from: localPeerId, payload: { type: 'leave', peerId: localPeerId } })
        cleanup()
      },
    }

    function handleHostIncomingMessage(raw: unknown, viaConn?: DataConnection) {
      const msg = raw as Record<string, unknown>
      if (!msg || typeof msg !== 'object') return

      if (msg.type === 'join_req') {
        const joinPeerId = String(msg.peerId ?? '')
        const joinName = String(msg.name ?? 'RACER').slice(0, 14) || 'RACER'
        if (!joinPeerId) return

        if (lobby.started) {
          viaConn?.send({ type: 'error', message: `Race "${code}" already started.` })
          return
        }
        if (lobby.players.length >= 6) {
          viaConn?.send({ type: 'error', message: 'Room is full (max 6 players).' })
          return
        }

        if (viaConn) clientConns.set(joinPeerId, { conn: viaConn, peerId: joinPeerId })
        if (!lobby.players.some((p) => p.peerId === joinPeerId)) {
          const pal = PLAYER_PALETTE[lobby.players.length % PLAYER_PALETTE.length]
          lobby = {
            ...lobby,
            players: [
              ...lobby.players,
              { peerId: joinPeerId, name: joinName, colorHex: pal.hex, cssColor: pal.css, isHost: false },
            ],
          }
        }
        if (viaConn?.open) viaConn.send({ type: 'joined', lobby })
        bc?.postMessage({ from: localPeerId, target: joinPeerId, payload: { type: 'joined', lobby } })
        hostBroadcast({ type: 'lobby', lobby })
        cb.onLobby(lobby)
      } else if (msg.type === 'peer_state') {
        cb.onPeerState?.(String(msg.peerId ?? ''), msg.state as CarNetState)
      } else if (msg.type === 'leave') {
        const goneId = String(msg.peerId ?? '')
        clientConns.delete(goneId)
        lobby = { ...lobby, players: lobby.players.filter((p) => p.peerId !== goneId) }
        hostBroadcast({ type: 'lobby', lobby })
        cb.onPeerLeft?.(goneId)
        cb.onLobby(lobby)
      }
    }

    function handleClientIncomingMessage(raw: unknown) {
      const msg = raw as Record<string, unknown>
      if (!msg || typeof msg !== 'object') return

      if (msg.type === 'error') {
        const errTxt = String(msg.message ?? 'Could not join room.')
        if (!settled) {
          window.clearTimeout(connectTimer)
          settled = true
          cleanup()
          reject(new Error(errTxt))
        } else {
          cb.onError?.(errTxt)
        }
      } else if (msg.type === 'joined') {
        lobby = msg.lobby as LobbyState
        if (!settled) {
          window.clearTimeout(connectTimer)
          settled = true
          resolve(sessionApi)
        }
        cb.onLobby(lobby)
      } else if (msg.type === 'lobby') {
        lobby = msg.lobby as LobbyState
        cb.onLobby(lobby)
      } else if (msg.type === 'start') {
        lobby = msg.lobby as LobbyState
        cb.onStart(lobby)
      } else if (msg.type === 'host_snapshot') {
        cb.onHostSnapshot?.(msg.snapshot as HostRaceSnapshot)
      } else if (msg.type === 'closed') {
        cb.onClosed?.(String(msg.message ?? 'Host disconnected.'))
      }
    }

    if (bc) {
      bc.onmessage = (ev) => {
        const envelope = ev.data as { from?: string; target?: string; payload?: unknown }
        if (!envelope || envelope.from === localPeerId) return
        if (envelope.target && envelope.target !== localPeerId) return
        if (isHost) handleHostIncomingMessage(envelope.payload)
        else handleClientIncomingMessage(envelope.payload)
      }
    }

    if (isHost) {
      peer.on('open', () => {
        if (!settled) {
          window.clearTimeout(connectTimer)
          settled = true
          resolve(sessionApi)
          cb.onLobby(lobby)
        }
      })

      peer.on('connection', (conn) => {
        conn.on('data', (data) => handleHostIncomingMessage(data, conn))
        conn.on('close', () => {
          let removedId = ''
          for (const [pid, item] of clientConns.entries()) {
            if (item.conn === conn) {
              removedId = pid
              clientConns.delete(pid)
              break
            }
          }
          if (removedId) {
            lobby = { ...lobby, players: lobby.players.filter((p) => p.peerId !== removedId) }
            hostBroadcast({ type: 'lobby', lobby })
            cb.onPeerLeft?.(removedId)
            cb.onLobby(lobby)
          }
        })
      })

      peer.on('error', (err) => {
        const message =
          err.type === 'unavailable-id'
            ? `Host ID "${code}" is currently taken. Choose another 4-character ID.`
            : `Network host error (${err.type || 'connection'}).`
        if (!settled) {
          window.clearTimeout(connectTimer)
          settled = true
          cleanup()
          reject(new Error(message))
        } else {
          cb.onError?.(message)
        }
      })
    } else {
      // Join mode: try BroadcastChannel immediately (same device) + PeerJS over network
      bc?.postMessage({
        from: localPeerId,
        payload: { type: 'join_req', peerId: localPeerId, name: playerName || 'RACER' },
      })

      peer.on('open', () => {
        if (closedByUser) return
        const conn = peer.connect(hostPeerKey, { reliable: true })
        hostConn = conn
        conn.on('open', () => {
          conn.send({ type: 'join_req', peerId: localPeerId, name: playerName || 'RACER' })
        })
        conn.on('data', (data) => handleClientIncomingMessage(data))
        conn.on('close', () => {
          if (!closedByUser && settled) cb.onClosed?.('Host closed the connection.')
        })
        conn.on('error', () => {
          if (!settled) {
            window.clearTimeout(connectTimer)
            settled = true
            cleanup()
            reject(new Error(`Unable to reach Host ID "${code}". Check the 4-char ID and network.`))
          }
        })
      })

      peer.on('error', (err) => {
        if (settled) return
        if (err.type === 'peer-unavailable') {
          window.clearTimeout(connectTimer)
          settled = true
          cleanup()
          reject(new Error(`Host ID "${code}" not found. Make sure Host created the room first.`))
        }
      })
    }
  })
}

export async function createOrJoinRaceRoom(params: {
  mode: 'host' | 'join'
  code: string
  playerName: string
  trackId: TrackId
  difficulty: RaceDifficulty
  fillAi: boolean
  callbacks: RaceMpCallbacks
}): Promise<RaceMultiplayerSession> {
  const code = normalizeHostCode(params.code)
  if (code.length !== 4) {
    throw new Error('Host ID must be exactly 4 characters (A-Z / 0-9).')
  }

  const probe = await probeLanServer()
  if (probe?.ok) {
    return createLanWsSession(
      params.mode,
      code,
      params.playerName,
      probe.lanUrls,
      { trackId: params.trackId, difficulty: params.difficulty, fillAi: params.fillAi },
      params.callbacks,
    )
  }

  return createPeerJsSession(
    params.mode,
    code,
    params.playerName,
    { trackId: params.trackId, difficulty: params.difficulty, fillAi: params.fillAi },
    params.callbacks,
  )
}
