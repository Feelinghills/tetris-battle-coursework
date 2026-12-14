import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import { WebSocket } from 'ws'

import { createAppServer, type AppServerBundle } from './app.js'
import {
  validateNickname,
  validateRoomCreation,
  validateScoreSubmission,
} from './validation.js'

import type { WsServerMessage } from './types.js'
import type { AddressInfo } from 'node:net'

const waitForMessage = (
  ws: WebSocket,
  predicate: (msg: WsServerMessage) => boolean,
): Promise<WsServerMessage> =>
  new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      reject(new Error('Timed out waiting for WebSocket message'))
    }, 3000)

    const onMessage = (raw: Buffer): void => {
      const parsed = JSON.parse(raw.toString('utf-8')) as WsServerMessage

      if (predicate(parsed)) {
        clearTimeout(timer)
        ws.off('message', onMessage)
        resolve(parsed)
      }
    }

    ws.on('message', onMessage)
  })

const openClient = (url: string): Promise<WebSocket> =>
  new Promise((resolve, reject) => {
    const ws = new WebSocket(url)

    ws.once('open', () => resolve(ws))
    ws.once('error', (err) => reject(err))
  })

describe('TetrisBattle backend validation, REST API and WebSocket hub', () => {
  let bundle: AppServerBundle
  let baseUrl = ''
  let wsUrl = ''
  let tempDir = ''

  beforeEach(async () => {
    tempDir = mkdtempSync(join(tmpdir(), 'tetris-battle-test-'))
    bundle = createAppServer({
      runtimeFilePath: join(tempDir, 'runtime.json'),
      persistToDisk: true,
    })

    await new Promise<void>((resolve) => {
      bundle.server.listen(0, () => resolve())
    })

    const address = bundle.server.address() as AddressInfo

    baseUrl = `http://127.0.0.1:${address.port}`
    wsUrl = `ws://127.0.0.1:${address.port}/ws`
  })

  afterEach(async () => {
    await new Promise<void>((resolve) => {
      bundle.wss.clients.forEach((client) => client.terminate())
      bundle.wss.close(() => {
        bundle.server.close(() => resolve())
      })
    })
    rmSync(tempDir, { recursive: true, force: true })
  })

  test('unit validates nicknames, room payloads and anti-cheat score rules', () => {
    expect(validateNickname(123).ok).toBe(false)
    expect(validateNickname('A').ok).toBe(false)
    expect(validateNickname('  Nikita  ')).toEqual({ ok: true, data: 'Nikita' })

    expect(validateRoomCreation(null).ok).toBe(false)
    expect(validateRoomCreation({ host: 'A', name: 'Room', speedLevel: 2 }).ok).toBe(false)
    expect(validateRoomCreation({ host: 'Nikita', name: 123, speedLevel: 2 }).ok).toBe(false)
    expect(validateRoomCreation({ host: 'Nikita', name: 'AB', speedLevel: 2 }).ok).toBe(false)
    expect(validateRoomCreation({ host: 'Nikita', name: 'Valid Room', speedLevel: 15 }).ok).toBe(false)
    expect(validateRoomCreation({ host: 'Nikita', name: 'Valid Room', speedLevel: 4 }).ok).toBe(true)

    expect(validateScoreSubmission('bad').ok).toBe(false)
    expect(validateScoreSubmission({ nickname: 'A', score: 100, linesCleared: 1, durationMs: 5000, mode: 'solo' }).ok).toBe(false)
    expect(validateScoreSubmission({ nickname: 'Nikita', score: 100, linesCleared: 1, durationMs: 5000, mode: 'arcade' }).ok).toBe(false)
    expect(validateScoreSubmission({ nickname: 'Nikita', score: 0, linesCleared: 1, durationMs: 5000, mode: 'solo' }).ok).toBe(false)
    expect(validateScoreSubmission({ nickname: 'Nikita', score: 100, linesCleared: -1, durationMs: 5000, mode: 'solo' }).ok).toBe(false)
    expect(validateScoreSubmission({ nickname: 'Nikita', score: 100, linesCleared: 1, durationMs: 500, mode: 'solo' }).ok).toBe(false)
    expect(validateScoreSubmission({ nickname: 'Nikita', score: 100, linesCleared: 80, durationMs: 2000, mode: 'solo' }).ok).toBe(false)
    expect(validateScoreSubmission({ nickname: 'Nikita', score: 900000, linesCleared: 2, durationMs: 5000, mode: 'solo' }).ok).toBe(false)
  })

  test('serves health, OPTIONS, leaderboard filtering, score persistence and player profiles', async () => {
    const optRes = await fetch(`${baseUrl}/api/scores`, { method: 'OPTIONS' })

    expect(optRes.status).toBe(204)

    const healthRes = await fetch(`${baseUrl}/api/health`)
    const healthJson = (await healthRes.json()) as { status: string }

    expect(healthRes.status).toBe(200)
    expect(healthJson.status).toBe('ok')

    const soloBefore = await fetch(`${baseUrl}/api/leaderboard?mode=solo`)
    const soloJson = (await soloBefore.json()) as { entries: Array<{ nickname: string }> }

    expect(soloJson.entries.length).toBeGreaterThan(0)

    const badScore = await fetch(`${baseUrl}/api/scores`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: '{bad json',
    })

    expect(badScore.status).toBe(400)

    const cheatScore = await fetch(`${baseUrl}/api/scores`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        nickname: 'Cheater',
        score: 500000,
        linesCleared: 2,
        durationMs: 3000,
        mode: 'solo',
      }),
    })

    expect(cheatScore.status).toBe(400)

    const validScore = await fetch(`${baseUrl}/api/scores`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        nickname: 'Student28',
        score: 5100,
        linesCleared: 28,
        durationMs: 45000,
        mode: 'solo',
        favoritePiece: 'I-образное (Прямое)',
      }),
    })
    const validJson = (await validScore.json()) as {
      entry: { rank: number; playerId: string; bestScore: number }
    }

    expect(validScore.status).toBe(201)
    expect(validJson.entry.rank).toBe(1)
    expect(validJson.entry.bestScore).toBe(5100)

    const updateExisting = await fetch(`${baseUrl}/api/scores`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        nickname: 'Student28',
        score: 5400,
        linesCleared: 32,
        durationMs: 55000,
        mode: 'solo',
        favoritePiece: 'T-образное',
      }),
    })

    expect(updateExisting.status).toBe(201)

    const profileRes = await fetch(
      `${baseUrl}/api/players/${validJson.entry.playerId}`,
    )
    const profileJson = (await profileRes.json()) as {
      profile: { nickname: string; totalGames: number; bestScore: number }
    }

    expect(profileRes.status).toBe(200)
    expect(profileJson.profile.nickname).toBe('Student28')
    expect(profileJson.profile.totalGames).toBe(2)
    expect(profileJson.profile.bestScore).toBe(5400)

    const badPlayerParam = await fetch(`${baseUrl}/api/players/%E0%A4%A`)

    expect(badPlayerParam.status).toBe(400)

    const badRoomParam = await fetch(`${baseUrl}/api/rooms/%E0%A4%A`)

    expect(badRoomParam.status).toBe(400)

    const noviceScore = await fetch(`${baseUrl}/api/scores`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        nickname: 'Newbie28',
        score: 900,
        linesCleared: 5,
        durationMs: 12000,
        mode: 'solo',
      }),
    })
    const noviceJson = (await noviceScore.json()) as {
      entry: { playerId: string }
    }

    expect(noviceScore.status).toBe(201)

    const noviceProfileRes = await fetch(
      `${baseUrl}/api/players/${noviceJson.entry.playerId}`,
    )
    const noviceProfileJson = (await noviceProfileRes.json()) as {
      profile: { rankTitle: string }
    }

    expect(noviceProfileJson.profile.rankTitle).toBe('Новичок')

    const missingProfile = await fetch(`${baseUrl}/api/players/unknown-id`)

    expect(missingProfile.status).toBe(404)

    const notFoundRoute = await fetch(`${baseUrl}/api/unknown`)

    expect(notFoundRoute.status).toBe(404)
  })

  test('creates rooms via REST and runs a full 2-player WebSocket duel with garbage lines', async () => {
    const badRoom = await fetch(`${baseUrl}/api/rooms`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'X', host: 'Host1', speedLevel: 3 }),
    })

    expect(badRoom.status).toBe(400)

    const createRes = await fetch(`${baseUrl}/api/rooms`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'Дуэль со штрафами #28',
        host: 'PlayerOne',
        speedLevel: 3,
      }),
    })
    const { room } = (await createRes.json()) as { room: { id: string } }

    expect(createRes.status).toBe(201)

    const roomGet = await fetch(`${baseUrl}/api/rooms/${room.id}`)

    expect(roomGet.status).toBe(200)

    const missingRoom = await fetch(`${baseUrl}/api/rooms/missing`)

    expect(missingRoom.status).toBe(404)

    const roomsList = await fetch(`${baseUrl}/api/rooms`)
    const roomsJson = (await roomsList.json()) as { rooms: Array<{ id: string }> }

    expect(roomsJson.rooms.some((r) => r.id === room.id)).toBe(true)

    const ws1 = await openClient(wsUrl)
    const ws2 = await openClient(wsUrl)

    const errBeforeJoin = waitForMessage(ws1, (m) => m.type === 'error_message')

    ws1.send(JSON.stringify({ type: 'start_match', roomId: room.id }))
    await errBeforeJoin

    const badJsonErr = waitForMessage(ws1, (m) => m.type === 'error_message')

    ws1.send('not-json')
    await badJsonErr

    const join1 = waitForMessage(
      ws1,
      (m) => m.type === 'room_state' && m.players.includes('PlayerOne'),
    )

    ws1.send(
      JSON.stringify({
        type: 'join_room',
        roomId: room.id,
        nickname: 'PlayerOne',
      }),
    )
    await join1

    const join2On1 = waitForMessage(
      ws1,
      (m) => m.type === 'room_state' && m.players.length === 2,
    )

    ws2.send(
      JSON.stringify({
        type: 'join_room',
        roomId: room.id,
        nickname: 'PlayerTwo',
      }),
    )
    const stateAfterJoin = await join2On1

    expect(stateAfterJoin.type).toBe('room_state')

    const ws3 = await openClient(wsUrl)
    const roomFullErr = waitForMessage(ws3, (m) => m.type === 'error_message')

    ws3.send(
      JSON.stringify({
        type: 'join_room',
        roomId: room.id,
        nickname: 'ThirdPlayer',
      }),
    )
    const fullMsg = await roomFullErr

    if (fullMsg.type === 'error_message') {
      expect(fullMsg.message).toContain('максимум 2 игрока')
    }

    ws3.close()

    const start1 = waitForMessage(ws1, (m) => m.type === 'match_started')
    const start2 = waitForMessage(ws2, (m) => m.type === 'match_started')

    ws1.send(JSON.stringify({ type: 'start_match', roomId: room.id }))
    const [started1, started2] = await Promise.all([start1, start2])

    if (started1.type === 'match_started' && started2.type === 'match_started') {
      expect(started1.seed).toBe(started2.seed)
    }

    const boardOn2 = waitForMessage(ws2, (m) => m.type === 'opponent_board')

    ws1.send(
      JSON.stringify({
        type: 'board_update',
        roomId: room.id,
        grid: [[0, 1]],
        score: 800,
        lines: 4,
        nextPieceType: 'I',
        pendingGarbage: 0,
      }),
    )
    const oppBoard = await boardOn2

    if (oppBoard.type === 'opponent_board') {
      expect(oppBoard.score).toBe(800)
      expect(oppBoard.nickname).toBe('PlayerOne')
    }

    const garbageOn2 = waitForMessage(ws2, (m) => m.type === 'incoming_garbage')

    ws1.send(
      JSON.stringify({
        type: 'attack',
        roomId: room.id,
        linesCleared: 4,
        garbageCount: 4,
      }),
    )
    const incoming = await garbageOn2

    if (incoming.type === 'incoming_garbage') {
      expect(incoming.count).toBe(4)
      expect(incoming.from).toBe('PlayerOne')
      expect(incoming.holeCol).toBeGreaterThanOrEqual(0)
      expect(incoming.holeCol).toBeLessThan(10)
    }

    const finishOn1 = waitForMessage(ws1, (m) => m.type === 'match_finished')

    ws2.send(
      JSON.stringify({
        type: 'game_over',
        roomId: room.id,
        score: 300,
        lines: 2,
        durationMs: 20000,
      }),
    )
    const finished = await finishOn1

    if (finished.type === 'match_finished') {
      expect(finished.winner).toBe('PlayerOne')
      expect(finished.reason).toBe('top_out')
    }

    ws1.close()
    ws2.close()
  })

  test('awards technical victory when opponent disconnects during playing match', async () => {
    const createRes = await fetch(`${baseUrl}/api/rooms`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'Тест разрыва соединения',
        host: 'Survivor',
        speedLevel: 2,
      }),
    })
    const { room } = (await createRes.json()) as { room: { id: string } }

    const ws1 = await openClient(wsUrl)
    const ws2 = await openClient(wsUrl)

    const bothJoined = waitForMessage(
      ws1,
      (m) => m.type === 'room_state' && m.players.length === 2,
    )

    ws1.send(
      JSON.stringify({
        type: 'join_room',
        roomId: room.id,
        nickname: 'Survivor',
      }),
    )
    ws2.send(
      JSON.stringify({
        type: 'join_room',
        roomId: room.id,
        nickname: 'Quitter',
      }),
    )
    await bothJoined

    const started = waitForMessage(ws1, (m) => m.type === 'match_started')

    ws1.send(JSON.stringify({ type: 'start_match', roomId: room.id }))
    await started

    const winByDisconnect = waitForMessage(
      ws1,
      (m) => m.type === 'match_finished',
    )

    ws2.close()
    const finished = await winByDisconnect

    if (finished.type === 'match_finished') {
      expect(finished.winner).toBe('Survivor')
      expect(finished.reason).toBe('opponent_disconnected')
    }

    ws1.close()
  })

  test('covers store reload from disk, rank tiers and WebSocket error/leave branches', async () => {
    await fetch(`${baseUrl}/api/scores`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        nickname: 'TierContender',
        score: 1700,
        linesCleared: 12,
        durationMs: 20000,
        mode: 'solo',
      }),
    })
    await fetch(`${baseUrl}/api/scores`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        nickname: 'TierMid',
        score: 2400,
        linesCleared: 18,
        durationMs: 25000,
        mode: 'solo',
      }),
    })
    await fetch(`${baseUrl}/api/scores`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        nickname: 'TierHigh',
        score: 3200,
        linesCleared: 24,
        durationMs: 30000,
        mode: 'solo',
      }),
    })
    await fetch(`${baseUrl}/api/scores`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        nickname: 'TieScore',
        score: 3200,
        linesCleared: 28,
        durationMs: 30000,
        mode: 'solo',
      }),
    })

    const reloaded = createAppServer({
      runtimeFilePath: join(tempDir, 'runtime.json'),
      persistToDisk: false,
    })

    const seededLoad = createAppServer({
      seedFilePath: join(tempDir, 'runtime.json'),
      persistToDisk: false,
    })

    expect(seededLoad.store.listRooms().length).toBeGreaterThan(0)

    const badRoomJson = await fetch(`${baseUrl}/api/rooms`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: '{invalid-json',
    })

    expect(badRoomJson.status).toBe(400)

    expect(
      reloaded.store.getLeaderboard('all').some((e) => e.nickname === 'TierHigh'),
    ).toBe(true)
    expect(reloaded.store.updateRoom('non-existent', { status: 'finished' })).toBeNull()

    const ws = await openClient(wsUrl)

    const missingTypeErr = waitForMessage(ws, (m) => m.type === 'error_message')

    ws.send(JSON.stringify({ hello: 'world' }))
    await missingTypeErr

    const badNickErr = waitForMessage(ws, (m) => m.type === 'error_message')

    ws.send(JSON.stringify({ type: 'join_room', roomId: 'room-1', nickname: 'X' }))
    await badNickErr

    const badRoomErr = waitForMessage(ws, (m) => m.type === 'error_message')

    ws.send(JSON.stringify({ type: 'join_room', roomId: 'no-room', nickname: 'Tester' }))
    await badRoomErr

    const joined = waitForMessage(ws, (m) => m.type === 'room_state')

    ws.send(JSON.stringify({ type: 'join_room', roomId: 'room-1', nickname: 'Tester' }))
    await joined

    ws.send(JSON.stringify({ type: 'attack', roomId: 'room-1', linesCleared: 1, garbageCount: 0 }))

    const unknownCmdErr = waitForMessage(ws, (m) => m.type === 'error_message')

    ws.send(JSON.stringify({ type: 'unknown_cmd', roomId: 'room-1' }))
    await unknownCmdErr

    ws.send(JSON.stringify({ type: 'leave_room', roomId: 'room-1' }))
    ws.close()
  })

  test('enforces WebSocket anti-cheat on game_over and ignores attack before match starts', async () => {
    const createRes = await fetch(`${baseUrl}/api/rooms`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'Проверка WS античита',
        host: 'FairHost',
        speedLevel: 2,
      }),
    })
    const { room } = (await createRes.json()) as { room: { id: string } }

    const ws1 = await openClient(wsUrl)
    const ws2 = await openClient(wsUrl)
    const joined = waitForMessage(
      ws1,
      (m) => m.type === 'room_state' && m.players.length === 2,
    )

    ws1.send(JSON.stringify({ type: 'join_room', roomId: room.id, nickname: 'FairHost' }))
    ws2.send(JSON.stringify({ type: 'join_room', roomId: room.id, nickname: 'WsCheater' }))
    await joined

    ws1.send(JSON.stringify({ type: 'attack', roomId: room.id, linesCleared: 4, garbageCount: 4 }))
    ws2.send(JSON.stringify({ type: 'game_over', roomId: room.id, score: 500, lines: 2, durationMs: 5000 }))

    const started = waitForMessage(ws1, (m) => m.type === 'match_started')

    ws2.send(JSON.stringify({ type: 'start_match', roomId: room.id }))
    await started

    const antiCheatErr = waitForMessage(ws2, (m) => m.type === 'error_message')
    const finished = waitForMessage(ws1, (m) => m.type === 'match_finished')

    ws2.send(
      JSON.stringify({
        type: 'game_over',
        roomId: room.id,
        score: 900000,
        lines: 1,
        durationMs: 3000,
      }),
    )
    const errMsg = await antiCheatErr

    await finished

    if (errMsg.type === 'error_message') {
      expect(errMsg.message).toContain('античит')
    }

    const lbRes = await fetch(`${baseUrl}/api/leaderboard`)
    const lbJson = (await lbRes.json()) as {
      entries: Array<{ nickname: string; bestScore: number }>
    }

    expect(lbJson.entries.some((entry) => entry.nickname === 'WsCheater')).toBe(false)

    ws1.close()
    ws2.close()
  })
})