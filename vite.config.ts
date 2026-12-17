import crypto from 'node:crypto'
import type { IncomingMessage } from 'node:http'
import os from 'node:os'
import type { Duplex } from 'node:stream'
import react from '@vitejs/plugin-react'
import { defineConfig, type Plugin } from 'vite'

interface RoomMember {
  peerId: string
  name: string
  colorHex: number
  cssColor: string
  isHost: boolean
  socket: Duplex
}

interface LanRoom {
  code: string
  hostPeerId: string
  trackId: string
  difficulty: string
  fillAi: boolean
  started: boolean
  members: Map<string, RoomMember>
}

const PALETTE: Array<{ hex: number; css: string }> = [
  { hex: 0x35d6c5, css: '#67eadb' },
  { hex: 0xff5236, css: '#ff5236' },
  { hex: 0xffbe3d, css: '#ffbe3d' },
  { hex: 0xa78bfa, css: '#a78bfa' },
  { hex: 0x38bdf8, css: '#38bdf8' },
  { hex: 0xf472b6, css: '#f472b6' },
]

function getLanUrls(port: number): string[] {
  const urls: string[] = []
  const nets = os.networkInterfaces()
  for (const entries of Object.values(nets)) {
    if (!entries) continue
    for (const info of entries) {
      if (info.family === 'IPv4' && !info.internal) {
        urls.push(`http://${info.address}:${port}`)
      }
    }
  }
  return urls
}

function sendWsText(socket: Duplex, text: string) {
  if (socket.destroyed || !socket.writable) return
  const payload = Buffer.from(text, 'utf8')
  const len = payload.length
  let header: Buffer
  if (len < 126) {
    header = Buffer.from([0x81, len])
  } else if (len < 65536) {
    header = Buffer.from([0x81, 126, (len >> 8) & 0xff, len & 0xff])
  } else {
    header = Buffer.alloc(10)
    header[0] = 0x81
    header[1] = 127
    header.writeUInt32BE(0, 2)
    header.writeUInt32BE(len, 6)
  }
  socket.write(Buffer.concat([header, payload]))
}

function sendWsPong(socket: Duplex, data: Buffer) {
  if (socket.destroyed || !socket.writable) return
  const len = Math.min(125, data.length)
  socket.write(Buffer.concat([Buffer.from([0x8a, len]), data.subarray(0, len)]))
}

function racingLanPlugin(): Plugin {
  const rooms = new Map<string, LanRoom>()

  function roomLobbyPayload(room: LanRoom) {
    return {
      code: room.code,
      trackId: room.trackId,
      difficulty: room.difficulty,
      fillAi: room.fillAi,
      started: room.started,
      players: Array.from(room.members.values()).map((m) => ({
        peerId: m.peerId,
        name: m.name,
        colorHex: m.colorHex,
        cssColor: m.cssColor,
        isHost: m.isHost,
      })),
    }
  }

  function broadcastRoom(room: LanRoom, msg: unknown, excludePeerId?: string) {
    const raw = JSON.stringify(msg)
    for (const member of room.members.values()) {
      if (excludePeerId && member.peerId === excludePeerId) continue
      sendWsText(member.socket, raw)
    }
  }

  function attachRelay(server: {
    middlewares: {
      use: (
        fn: (
          req: IncomingMessage,
          res: { statusCode: number; setHeader: (k: string, v: string) => void; end: (b: string) => void },
          next: () => void,
        ) => void,
      ) => void
    }
    httpServer: {
      on: (event: string, listener: (req: IncomingMessage, socket: Duplex, head: Buffer) => void) => void
      address: () => string | { port: number } | null
    } | null
  }) {
    server.middlewares.use((req, res, next) => {
      if (req.url === '/__race-info') {
        const addr = server.httpServer?.address()
        const port = typeof addr === 'object' && addr ? addr.port : 5173
        res.statusCode = 200
        res.setHeader('Content-Type', 'application/json')
        res.end(JSON.stringify({ ok: true, lanUrls: getLanUrls(port) }))
        return
      }
      next()
    })

    const httpServer = server.httpServer
    if (!httpServer) return

    httpServer.on('upgrade', (req, socket) => {
      if (!req.url || !req.url.startsWith('/__race-ws')) return
      const keyHeader = req.headers['sec-websocket-key']
      if (!keyHeader || Array.isArray(keyHeader)) {
        socket.destroy()
        return
      }

      const acceptKey = crypto
        .createHash('sha1')
        .update(keyHeader + '258EAFA5-E914-47DA-95CA-C5AB0DC85B11')
        .digest('base64')

      socket.write(
        'HTTP/1.1 101 Switching Protocols\r\n' +
          'Upgrade: websocket\r\n' +
          'Connection: Upgrade\r\n' +
          `Sec-WebSocket-Accept: ${acceptKey}\r\n\r\n`,
      )

      let activeRoom: LanRoom | null = null
      let activePeerId = ''
      let buffer = Buffer.alloc(0)

      function cleanupSocket() {
        if (!activeRoom || !activePeerId) return
        const room = activeRoom
        const leavingId = activePeerId
        activeRoom = null
        activePeerId = ''
        const member = room.members.get(leavingId)
        if (!member) return
        room.members.delete(leavingId)

        if (member.isHost) {
          broadcastRoom(room, { type: 'closed', message: 'Host disconnected from the race lobby.' })
          rooms.delete(room.code)
        } else {
          broadcastRoom(room, { type: 'peer_left', peerId: leavingId })
          broadcastRoom(room, { type: 'lobby', lobby: roomLobbyPayload(room) })
        }
      }

      function handleJsonMessage(rawText: string) {
        let msg: Record<string, unknown>
        try {
          msg = JSON.parse(rawText) as Record<string, unknown>
        } catch {
          return
        }

        const type = msg.type
        if (type === 'host') {
          const code = String(msg.code ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 4)
          const peerId = String(msg.peerId ?? '')
          const name = String(msg.name ?? 'HOST').slice(0, 14) || 'HOST'
          if (code.length !== 4 || !peerId) {
            sendWsText(socket, JSON.stringify({ type: 'error', message: 'Host ID must be 4 letters or digits.' }))
            return
          }
          if (rooms.has(code)) {
            sendWsText(socket, JSON.stringify({ type: 'error', message: `Host ID "${code}" is already active.` }))
            return
          }
          const color = PALETTE[0]
          const room: LanRoom = {
            code,
            hostPeerId: peerId,
            trackId: String(msg.trackId ?? 'coastal'),
            difficulty: String(msg.difficulty ?? 'ruthless'),
            fillAi: Boolean(msg.fillAi ?? true),
            started: false,
            members: new Map([
              [peerId, { peerId, name, colorHex: color.hex, cssColor: color.css, isHost: true, socket }],
            ]),
          }
          rooms.set(code, room)
          activeRoom = room
          activePeerId = peerId
          sendWsText(socket, JSON.stringify({ type: 'hosted', lobby: roomLobbyPayload(room) }))
          return
        }

        if (type === 'join') {
          const code = String(msg.code ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 4)
          const peerId = String(msg.peerId ?? '')
          const name = String(msg.name ?? 'RACER').slice(0, 14) || 'RACER'
          const room = rooms.get(code)
          if (!room) {
            sendWsText(
              socket,
              JSON.stringify({ type: 'error', message: `No active race found for Host ID "${code}".` }),
            )
            return
          }
          if (room.started) {
            sendWsText(socket, JSON.stringify({ type: 'error', message: `Race "${code}" has already started.` }))
            return
          }
          if (room.members.size >= 6) {
            sendWsText(socket, JSON.stringify({ type: 'error', message: 'Room is full (max 6 players).' }))
            return
          }
          const paletteSlot = PALETTE[room.members.size % PALETTE.length]
          room.members.set(peerId, {
            peerId,
            name,
            colorHex: paletteSlot.hex,
            cssColor: paletteSlot.css,
            isHost: false,
            socket,
          })
          activeRoom = room
          activePeerId = peerId
          const lobby = roomLobbyPayload(room)
          sendWsText(socket, JSON.stringify({ type: 'joined', lobby }))
          broadcastRoom(room, { type: 'lobby', lobby }, peerId)
          return
        }

        if (!activeRoom) return

        if (type === 'config' && activePeerId === activeRoom.hostPeerId) {
          activeRoom.trackId = String(msg.trackId ?? activeRoom.trackId)
          activeRoom.difficulty = String(msg.difficulty ?? activeRoom.difficulty)
          activeRoom.fillAi = Boolean(msg.fillAi ?? activeRoom.fillAi)
          broadcastRoom(activeRoom, { type: 'lobby', lobby: roomLobbyPayload(activeRoom) })
        } else if (type === 'start' && activePeerId === activeRoom.hostPeerId) {
          activeRoom.started = true
          broadcastRoom(activeRoom, { type: 'start', lobby: roomLobbyPayload(activeRoom) })
        } else if (type === 'restart' && activePeerId === activeRoom.hostPeerId) {
          activeRoom.started = false
          broadcastRoom(activeRoom, { type: 'lobby', lobby: roomLobbyPayload(activeRoom) })
        } else if (type === 'host_snapshot' && activePeerId === activeRoom.hostPeerId) {
          broadcastRoom(activeRoom, { type: 'host_snapshot', snapshot: msg.snapshot }, activePeerId)
        } else if (type === 'peer_state') {
          const host = activeRoom.members.get(activeRoom.hostPeerId)
          if (host) {
            sendWsText(host.socket, JSON.stringify({ type: 'peer_state', peerId: activePeerId, state: msg.state }))
          }
        } else if (type === 'leave') {
          cleanupSocket()
        }
      }

      socket.on('data', (chunk: Buffer) => {
        buffer = Buffer.concat([buffer, chunk])
        while (buffer.length >= 2) {
          const opcode = buffer[0] & 0x0f
          const masked = (buffer[1] & 0x80) !== 0
          let payloadLen = buffer[1] & 0x7f
          let offset = 2
          if (payloadLen === 126) {
            if (buffer.length < 4) return
            payloadLen = buffer.readUInt16BE(2)
            offset = 4
          } else if (payloadLen === 127) {
            socket.destroy()
            return
          }
          const maskBytes = masked ? 4 : 0
          const totalFrame = offset + maskBytes + payloadLen
          if (buffer.length < totalFrame) return

          const payload = Buffer.from(buffer.subarray(offset + maskBytes, totalFrame))
          if (masked) {
            const mask = buffer.subarray(offset, offset + 4)
            for (let i = 0; i < payload.length; i++) {
              payload[i] ^= mask[i % 4]
            }
          }
          buffer = buffer.subarray(totalFrame)

          if (opcode === 0x8) {
            cleanupSocket()
            socket.end()
            return
          }
          if (opcode === 0x9) {
            sendWsPong(socket, payload)
            continue
          }
          if (opcode === 0x1) {
            handleJsonMessage(payload.toString('utf8'))
          }
        }
      })

      socket.on('close', cleanupSocket)
      socket.on('error', cleanupSocket)
    })
  }

  return {
    name: 'racing-lan-multiplayer',
    configureServer(server) {
      attachRelay(server)
    },
    configurePreviewServer(server) {
      attachRelay(server)
    },
  }
}

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), racingLanPlugin()],
})
