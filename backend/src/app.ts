import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http'

import { GameStore, type StoreOptions } from './store.js'
import { validateRoomCreation, validateScoreSubmission } from './validation.js'
import { attachWsHub } from './wsHub.js'

import type { GameMode } from './types.js'
import type { WebSocketServer } from 'ws'

const safeDecodeParam = (raw: string): string | null => {
  try {
    return decodeURIComponent(raw)
  } catch {
    return null
  }
}

const setCorsHeaders = (res: ServerResponse): void => {
  res.setHeader('Access-Control-Allow-Origin', '*')
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS')
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type')
}

const sendJsonResponse = (
  res: ServerResponse,
  statusCode: number,
  body: unknown,
): void => {
  setCorsHeaders(res)
  res.statusCode = statusCode
  res.setHeader('Content-Type', 'application/json; charset=utf-8')
  res.end(JSON.stringify(body))
}

const readJsonBody = (req: IncomingMessage): Promise<unknown> =>
  new Promise((resolve, reject) => {
    const chunks: Buffer[] = []
    let totalBytes = 0

    req.on('data', (chunk: Buffer) => {
      totalBytes += chunk.length

      if (totalBytes > 65536) {
        reject(new Error('Payload too large'))
        req.destroy()

        return
      }

      chunks.push(chunk)
    })

    req.on('end', () => {
      try {
        const raw = Buffer.concat(chunks).toString('utf-8')

        resolve(raw.length > 0 ? JSON.parse(raw) : {})
      } catch {
        reject(new Error('Invalid JSON'))
      }
    })

    req.on('error', (err) => {
      reject(err)
    })
  })

export interface AppServerBundle {
  server: Server
  wss: WebSocketServer
  store: GameStore
}

export const createAppServer = (
  storeOptions: StoreOptions = {},
): AppServerBundle => {
  const store = new GameStore(storeOptions)

  const server = createServer(async (req, res) => {
    if (req.method === 'OPTIONS') {
      setCorsHeaders(res)
      res.statusCode = 204
      res.end()

      return
    }

    const parsedUrl = new URL(req.url ?? '/', 'http://localhost')
    const pathname = parsedUrl.pathname

    if (req.method === 'GET' && pathname === '/api/health') {
      sendJsonResponse(res, 200, { status: 'ok', service: 'tetris-battle-backend' })

      return
    }

    if (req.method === 'GET' && pathname === '/api/leaderboard') {
      const modeParam = parsedUrl.searchParams.get('mode')
      const filterMode: 'all' | GameMode =
        modeParam === 'solo' || modeParam === 'multiplayer' ? modeParam : 'all'

      sendJsonResponse(res, 200, { entries: store.getLeaderboard(filterMode) })

      return
    }

    if (req.method === 'POST' && pathname === '/api/scores') {
      try {
        const payload = await readJsonBody(req)
        const validation = validateScoreSubmission(payload)

        if (!validation.ok || !validation.data) {
          sendJsonResponse(res, 400, { error: validation.error })

          return
        }

        const entry = store.recordScore(validation.data)

        sendJsonResponse(res, 201, {
          entry,
          leaderboard: store.getLeaderboard('all'),
        })
      } catch {
        sendJsonResponse(res, 400, { error: 'Некорректный JSON-запрос.' })
      }

      return
    }

    if (req.method === 'GET' && pathname.startsWith('/api/players/')) {
      const playerId = safeDecodeParam(pathname.slice('/api/players/'.length))

      if (playerId === null) {
        sendJsonResponse(res, 400, { error: 'Некорректный URL-параметр игрока.' })

        return
      }

      const profile = store.getPlayerProfile(playerId)

      if (!profile) {
        sendJsonResponse(res, 404, { error: 'Игрок не найден.' })

        return
      }

      sendJsonResponse(res, 200, { profile })

      return
    }

    if (req.method === 'GET' && pathname === '/api/rooms') {
      sendJsonResponse(res, 200, { rooms: store.listRooms() })

      return
    }

    if (req.method === 'GET' && pathname.startsWith('/api/rooms/')) {
      const roomId = safeDecodeParam(pathname.slice('/api/rooms/'.length))

      if (roomId === null) {
        sendJsonResponse(res, 400, { error: 'Некорректный URL-параметр комнаты.' })

        return
      }

      const room = store.getRoom(roomId)

      if (!room) {
        sendJsonResponse(res, 404, { error: 'Комната не найдена.' })

        return
      }

      sendJsonResponse(res, 200, { room })

      return
    }

    if (req.method === 'POST' && pathname === '/api/rooms') {
      try {
        const payload = await readJsonBody(req)
        const validation = validateRoomCreation(payload)

        if (!validation.ok || !validation.data) {
          sendJsonResponse(res, 400, { error: validation.error })

          return
        }

        const room = store.createRoom(validation.data)

        sendJsonResponse(res, 201, { room })
      } catch {
        sendJsonResponse(res, 400, { error: 'Некорректный JSON-запрос.' })
      }

      return
    }

    sendJsonResponse(res, 404, { error: 'Маршрут API не найден.' })
  })

  const wss = attachWsHub(server, store)

  return { server, wss, store }
}