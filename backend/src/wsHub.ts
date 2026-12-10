import { randomInt } from 'node:crypto'

import { WebSocket, WebSocketServer } from 'ws'

import { validateNickname, validateScoreSubmission } from './validation.js'

import type { GameStore } from './store.js'
import type { WsClientMessage, WsServerMessage } from './types.js'
import type { Server } from 'node:http'

interface SocketMeta {
  roomId: string
  nickname: string
  lastScore: number
  lastLines: number
}

const sendJson = (socket: WebSocket, message: WsServerMessage): void => {
  if (socket.readyState === WebSocket.OPEN) {
    socket.send(JSON.stringify(message))
  }
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null

export const attachWsHub = (
  httpServer: Server,
  store: GameStore,
): WebSocketServer => {
  const wss = new WebSocketServer({ server: httpServer, path: '/ws' })
  const roomConnections = new Map<string, Set<WebSocket>>()
  const socketMeta = new Map<WebSocket, SocketMeta>()
  const roomMatchStartedAt = new Map<string, number>()

  const recordValidatedScore = (payload: unknown): boolean => {
    const checked = validateScoreSubmission(payload)

    if (!checked.ok || !checked.data) {
      return false
    }

    store.recordScore(checked.data)

    return true
  }

  const getRoomPlayers = (roomId: string): string[] => {
    const sockets = roomConnections.get(roomId)

    if (!sockets) {
      return []
    }

    const players: string[] = []

    sockets.forEach((sock) => {
      const meta = socketMeta.get(sock)

      if (meta && !players.includes(meta.nickname)) {
        players.push(meta.nickname)
      }
    })

    return players
  }

  const broadcastToRoom = (
    roomId: string,
    message: WsServerMessage,
    exclude?: WebSocket,
  ): void => {
    const sockets = roomConnections.get(roomId)

    if (!sockets) {
      return
    }

    sockets.forEach((client) => {
      if (client !== exclude) {
        sendJson(client, message)
      }
    })
  }

  const handleDisconnect = (socket: WebSocket): void => {
    const meta = socketMeta.get(socket)

    if (!meta) {
      return
    }

    socketMeta.delete(socket)

    const sockets = roomConnections.get(meta.roomId)

    if (sockets) {
      sockets.delete(socket)

      if (sockets.size === 0) {
        roomConnections.delete(meta.roomId)
      }
    }

    const room = store.getRoom(meta.roomId)

    if (!room) {
      return
    }

    const remainingPlayers = getRoomPlayers(meta.roomId)

    if (room.status === 'playing' && remainingPlayers.length > 0) {
      const winner = remainingPlayers[0]
      const updated = store.updateRoom(meta.roomId, {
        status: 'finished',
        winner,
      })

      let winnerScore = 800
      let winnerLines = 4

      const activeSockets = roomConnections.get(meta.roomId)

      activeSockets?.forEach((sock) => {
        const sMeta = socketMeta.get(sock)

        if (sMeta && sMeta.nickname === winner && sMeta.lastScore > 0) {
          winnerScore = sMeta.lastScore
          winnerLines = sMeta.lastLines
        }
      })

      const elapsedMs = roomMatchStartedAt.has(meta.roomId)
        ? Math.max(1500, Date.now() - (roomMatchStartedAt.get(meta.roomId) ?? 0))
        : 15000

      recordValidatedScore({
        nickname: winner,
        score: winnerScore,
        linesCleared: winnerLines,
        durationMs: Math.max(15000, elapsedMs),
        mode: 'multiplayer',
        won: true,
        opponent: meta.nickname,
      })

      broadcastToRoom(meta.roomId, {
        type: 'match_finished',
        roomId: meta.roomId,
        winner,
        loser: meta.nickname,
        reason: 'opponent_disconnected',
      })

      if (updated) {
        broadcastToRoom(meta.roomId, {
          type: 'room_state',
          room: updated,
          players: remainingPlayers,
        })
      }
    } else {
      broadcastToRoom(meta.roomId, {
        type: 'room_state',
        room,
        players: remainingPlayers,
      })
    }
  }

  const handleClientMessage = (socket: WebSocket, rawText: string): void => {
    let parsed: unknown

    try {
      parsed = JSON.parse(rawText)
    } catch {
      sendJson(socket, {
        type: 'error_message',
        message: 'Некорректный JSON в WebSocket-сообщении.',
      })

      return
    }

    if (!isRecord(parsed) || typeof parsed.type !== 'string') {
      sendJson(socket, {
        type: 'error_message',
        message: 'Отсутствует поле type в сообщении.',
      })

      return
    }

    const msg = parsed as unknown as WsClientMessage

    if (msg.type === 'join_room') {
      const nickCheck = validateNickname(msg.nickname)

      if (!nickCheck.ok || !nickCheck.data) {
        sendJson(socket, {
          type: 'error_message',
          message: nickCheck.error ?? 'Некорректный никнейм.',
        })

        return
      }

      const room = store.getRoom(msg.roomId)

      if (!room) {
        sendJson(socket, {
          type: 'error_message',
          message: 'Комната не найдена.',
        })

        return
      }

      const existingPlayers = getRoomPlayers(room.id)
      const currentMeta = socketMeta.get(socket)
      const alreadyInRoom =
        currentMeta?.roomId === room.id || existingPlayers.includes(nickCheck.data)

      if (!alreadyInRoom && existingPlayers.length >= 2) {
        sendJson(socket, {
          type: 'error_message',
          message: 'Комната уже заполнена (максимум 2 игрока).',
        })

        return
      }

      handleDisconnect(socket)

      if (room.host !== nickCheck.data && room.guest === null) {
        store.updateRoom(room.id, { guest: nickCheck.data })
      }

      const roomSet = roomConnections.get(room.id) ?? new Set<WebSocket>()

      roomSet.add(socket)
      roomConnections.set(room.id, roomSet)
      socketMeta.set(socket, {
        roomId: room.id,
        nickname: nickCheck.data,
        lastScore: 0,
        lastLines: 0,
      })

      const freshRoom = store.getRoom(room.id) ?? room

      broadcastToRoom(room.id, {
        type: 'room_state',
        room: freshRoom,
        players: getRoomPlayers(room.id),
      })

      return
    }

    const meta = socketMeta.get(socket)

    if (!meta) {
      sendJson(socket, {
        type: 'error_message',
        message: 'Сначала необходимо войти в комнату (join_room).',
      })

      return
    }

    if (msg.type === 'start_match') {
      const room = store.getRoom(meta.roomId)

      if (!room) {
        return
      }

      const nextSeed = randomInt(100000, 2147483647)
      const startedAt = Date.now()

      roomMatchStartedAt.set(room.id, startedAt)
      roomConnections.get(room.id)?.forEach((sock) => {
        const sMeta = socketMeta.get(sock)

        if (sMeta) {
          sMeta.lastScore = 0
          sMeta.lastLines = 0
        }
      })

      const updated = store.updateRoom(room.id, {
        status: 'playing',
        seed: nextSeed,
        winner: null,
      })

      if (updated) {
        broadcastToRoom(room.id, {
          type: 'room_state',
          room: updated,
          players: getRoomPlayers(room.id),
        })
        broadcastToRoom(room.id, {
          type: 'match_started',
          roomId: room.id,
          seed: nextSeed,
          speedLevel: updated.speedLevel,
          startedAt,
        })
      }

      return
    }

    if (msg.type === 'board_update') {
      const room = store.getRoom(meta.roomId)

      if (!room || room.status !== 'playing') {
        return
      }

      meta.lastScore = Math.min(999999, Math.max(0, Math.floor(Number(msg.score) || 0)))
      meta.lastLines = Math.min(2000, Math.max(0, Math.floor(Number(msg.lines) || 0)))

      broadcastToRoom(
        meta.roomId,
        {
          type: 'opponent_board',
          nickname: meta.nickname,
          grid: Array.isArray(msg.grid) ? msg.grid : [],
          score: meta.lastScore,
          lines: meta.lastLines,
          nextPieceType:
            typeof msg.nextPieceType === 'string' ? msg.nextPieceType : 'T',
          pendingGarbage: Math.min(20, Math.max(0, Math.floor(Number(msg.pendingGarbage) || 0))),
        },
        socket,
      )

      return
    }

    if (msg.type === 'attack') {
      const room = store.getRoom(meta.roomId)

      if (!room || room.status !== 'playing') {
        return
      }

      const count = Math.min(12, Math.max(0, Math.floor(Number(msg.garbageCount) || 0)))

      if (count <= 0) {
        return
      }

      broadcastToRoom(
        meta.roomId,
        {
          type: 'incoming_garbage',
          from: meta.nickname,
          count,
          holeCol: randomInt(0, 10),
        },
        socket,
      )

      return
    }

    if (msg.type === 'game_over') {
      const room = store.getRoom(meta.roomId)

      if (!room || room.status !== 'playing') {
        return
      }

      const players = getRoomPlayers(meta.roomId)
      const opponent =
        players.find((name) => name !== meta.nickname) ??
        (room.host !== meta.nickname ? room.host : room.guest) ??
        meta.nickname

      const updated = store.updateRoom(meta.roomId, {
        status: 'finished',
        winner: opponent,
      })

      const durationMs = Math.max(2000, Number(msg.durationMs) || 15000)
      const loserScore = Math.max(0, Math.floor(Number(msg.score) || 0))
      const loserLines = Math.max(0, Math.floor(Number(msg.lines) || 0))

      if (loserScore > 0) {
        const accepted = recordValidatedScore({
          nickname: meta.nickname,
          score: loserScore,
          linesCleared: loserLines,
          durationMs,
          mode: 'multiplayer',
          won: opponent === meta.nickname,
          opponent,
        })

        if (!accepted) {
          sendJson(socket, {
            type: 'error_message',
            message: 'Результат матча отклонён античит-проверкой сервера.',
          })
        }
      }

      if (opponent !== meta.nickname) {
        let winnerScore = Math.max(loserScore + 200, 500)
        let winnerLines = Math.max(loserLines, 4)

        roomConnections.get(meta.roomId)?.forEach((sock) => {
          const sMeta = socketMeta.get(sock)

          if (sMeta && sMeta.nickname === opponent && sMeta.lastScore > 0) {
            winnerScore = sMeta.lastScore
            winnerLines = sMeta.lastLines
          }
        })

        recordValidatedScore({
          nickname: opponent,
          score: winnerScore,
          linesCleared: winnerLines,
          durationMs,
          mode: 'multiplayer',
          won: true,
          opponent: meta.nickname,
        })
      }

      broadcastToRoom(meta.roomId, {
        type: 'match_finished',
        roomId: meta.roomId,
        winner: opponent,
        loser: opponent === meta.nickname ? null : meta.nickname,
        reason: 'top_out',
      })

      if (updated) {
        broadcastToRoom(meta.roomId, {
          type: 'room_state',
          room: updated,
          players,
        })
      }

      return
    }

    if (msg.type === 'leave_room') {
      handleDisconnect(socket)

      return
    }

    sendJson(socket, {
      type: 'error_message',
      message: 'Неизвестный тип команды WebSocket.',
    })
  }

  wss.on('connection', (socket) => {
    socket.on('message', (data) => {
      handleClientMessage(socket, data.toString('utf-8'))
    })
    socket.on('close', () => {
      handleDisconnect(socket)
    })
  })

  return wss
}