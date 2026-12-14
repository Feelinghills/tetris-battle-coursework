import { randomInt } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname } from 'node:path'

import type {
  GameMode,
  GameRoom,
  LeaderboardEntry,
  PersistedStoreData,
  PlayerProfile,
  RoomCreationPayload,
  ScoreSubmissionPayload,
} from './types.js'

const computeRankTitle = (bestScore: number): string => {
  if (bestScore >= 4500) {
    return 'Гроссмейстер Тетриса'
  }

  if (bestScore >= 3000) {
    return 'Мастер линий'
  }

  if (bestScore >= 2000) {
    return 'Стратег'
  }

  if (bestScore >= 1500) {
    return 'Претендент'
  }

  return 'Новичок'
}

const createDefaultData = (): PersistedStoreData => ({
  rooms: [
    {
      id: 'room-1',
      name: 'Классическая арена #1',
      host: 'TetrisMaster',
      guest: null,
      status: 'waiting',
      speedLevel: 2,
      createdAt: 'Только что',
      seed: 284917,
    },
    {
      id: 'room-2',
      name: 'Блиц-дуэль на скорость',
      host: 'Alex',
      guest: 'BlockBuilder',
      status: 'playing',
      speedLevel: 5,
      createdAt: '5 минут назад',
      seed: 918273,
    },
  ],
  leaderboard: [
    {
      rank: 1,
      playerId: 'player-1',
      nickname: 'TetrisMaster',
      bestScore: 4800,
      linesCleared: 52,
      wins: 19,
      mode: 'multiplayer',
      status: 'online',
    },
    {
      rank: 2,
      playerId: 'player-2',
      nickname: 'Alex',
      bestScore: 3650,
      linesCleared: 41,
      wins: 14,
      mode: 'multiplayer',
      status: 'online',
    },
    {
      rank: 3,
      playerId: 'player-3',
      nickname: 'BlockBuilder',
      bestScore: 2900,
      linesCleared: 33,
      wins: 11,
      mode: 'solo',
      status: 'online',
    },
  ],
  players: {
    'player-1': {
      id: 'player-1',
      nickname: 'TetrisMaster',
      rankTitle: 'Гроссмейстер Тетриса',
      status: 'online',
      bestScore: 4800,
      totalGames: 25,
      wins: 19,
      totalLines: 412,
      favoritePiece: 'I-образное (Прямое)',
      recentMatches: [],
    },
    'player-2': {
      id: 'player-2',
      nickname: 'Alex',
      rankTitle: 'Мастер линий',
      status: 'online',
      bestScore: 3650,
      totalGames: 22,
      wins: 14,
      totalLines: 318,
      favoritePiece: 'T-образное',
      recentMatches: [],
    },
    'player-3': {
      id: 'player-3',
      nickname: 'BlockBuilder',
      rankTitle: 'Стратег',
      status: 'online',
      bestScore: 2900,
      totalGames: 19,
      wins: 11,
      totalLines: 245,
      favoritePiece: 'O-образное (Квадрат)',
      recentMatches: [],
    },
  },
})

export interface StoreOptions {
  seedFilePath?: string
  runtimeFilePath?: string
  persistToDisk?: boolean
}

export class GameStore {
  private data: PersistedStoreData
  private readonly runtimeFilePath: string | null
  private readonly persistToDisk: boolean

  constructor(options: StoreOptions = {}) {
    this.persistToDisk = options.persistToDisk ?? false
    this.runtimeFilePath = options.runtimeFilePath ?? null

    if (this.runtimeFilePath && existsSync(this.runtimeFilePath)) {
      const raw = readFileSync(this.runtimeFilePath, 'utf-8')

      this.data = JSON.parse(raw) as PersistedStoreData
    } else if (options.seedFilePath && existsSync(options.seedFilePath)) {
      const raw = readFileSync(options.seedFilePath, 'utf-8')

      this.data = JSON.parse(raw) as PersistedStoreData
    } else {
      this.data = createDefaultData()
    }
  }

  private save(): void {
    if (!this.persistToDisk || !this.runtimeFilePath) {
      return
    }

    mkdirSync(dirname(this.runtimeFilePath), { recursive: true })
    writeFileSync(
      this.runtimeFilePath,
      JSON.stringify(this.data, null, 2),
      'utf-8',
    )
  }

  public getLeaderboard(filterMode: 'all' | GameMode = 'all'): LeaderboardEntry[] {
    const filtered =
      filterMode === 'all'
        ? [...this.data.leaderboard]
        : this.data.leaderboard.filter((entry) => entry.mode === filterMode)

    filtered.sort((a, b) => {
      if (b.bestScore !== a.bestScore) {
        return b.bestScore - a.bestScore
      }

      return b.linesCleared - a.linesCleared
    })

    return filtered.map((entry, idx) => ({
      ...entry,
      rank: idx + 1,
    }))
  }

  public getPlayerProfile(playerId: string): PlayerProfile | null {
    return this.data.players[playerId] ?? null
  }

  public recordScore(payload: ScoreSubmissionPayload): LeaderboardEntry {
    const normalized = payload.nickname.toLowerCase()
    const existingEntry = this.data.leaderboard.find(
      (item) => item.nickname.toLowerCase() === normalized,
    )
    const playerId =
      existingEntry?.playerId ?? `player-${this.data.leaderboard.length + 1}`

    const wonIncrement = payload.won ? 1 : 0
    let targetEntry: LeaderboardEntry

    if (existingEntry) {
      if (payload.score >= existingEntry.bestScore) {
        existingEntry.bestScore = payload.score
        existingEntry.linesCleared = Math.max(
          existingEntry.linesCleared,
          payload.linesCleared,
        )
        existingEntry.mode = payload.mode
      }

      existingEntry.wins += wonIncrement
      existingEntry.status = 'online'
      targetEntry = existingEntry
    } else {
      targetEntry = {
        rank: this.data.leaderboard.length + 1,
        playerId,
        nickname: payload.nickname,
        bestScore: payload.score,
        linesCleared: payload.linesCleared,
        wins: wonIncrement,
        mode: payload.mode,
        status: 'online',
      }
      this.data.leaderboard.push(targetEntry)
    }

    const existingProfile = this.data.players[playerId]
    const matchItem = {
      id: `m-${Date.now()}-${randomInt(100, 999)}`,
      opponent:
        payload.mode === 'solo'
          ? 'Одиночная игра'
          : (payload.opponent ?? 'Соперник онлайн'),
      result:
        payload.mode === 'solo'
          ? ('Соло' as const)
          : payload.won
            ? ('Победа' as const)
            : ('Поражение' as const),
      score: payload.score,
      lines: payload.linesCleared,
      playedAt: 'Только что',
    }

    if (existingProfile) {
      existingProfile.bestScore = Math.max(
        existingProfile.bestScore,
        payload.score,
      )
      existingProfile.totalGames += 1
      existingProfile.wins += wonIncrement
      existingProfile.totalLines += payload.linesCleared
      existingProfile.status = 'online'
      existingProfile.rankTitle = computeRankTitle(existingProfile.bestScore)

      if (payload.favoritePiece) {
        existingProfile.favoritePiece = payload.favoritePiece
      }

      existingProfile.recentMatches = [
        matchItem,
        ...existingProfile.recentMatches.slice(0, 9),
      ]
    } else {
      this.data.players[playerId] = {
        id: playerId,
        nickname: payload.nickname,
        rankTitle: computeRankTitle(payload.score),
        status: 'online',
        bestScore: payload.score,
        totalGames: 1,
        wins: wonIncrement,
        totalLines: payload.linesCleared,
        favoritePiece: payload.favoritePiece ?? 'T-образное',
        recentMatches: [matchItem],
      }
    }

    this.data.leaderboard = this.getLeaderboard('all')
    this.save()

    return (
      this.data.leaderboard.find((item) => item.playerId === playerId) ??
      targetEntry
    )
  }

  public listRooms(): GameRoom[] {
    return [...this.data.rooms]
  }

  public getRoom(roomId: string): GameRoom | null {
    return this.data.rooms.find((room) => room.id === roomId) ?? null
  }

  public createRoom(input: RoomCreationPayload): GameRoom {
    const room: GameRoom = {
      id: `room-${Date.now()}-${randomInt(10, 99)}`,
      name: input.name,
      host: input.host,
      guest: null,
      status: 'waiting',
      speedLevel: input.speedLevel,
      createdAt: 'Только что',
      seed: randomInt(100000, 2147483647),
      winner: null,
    }

    this.data.rooms.unshift(room)
    this.save()

    return room
  }

  public updateRoom(
    roomId: string,
    patch: Partial<Omit<GameRoom, 'id'>>,
  ): GameRoom | null {
    const room = this.getRoom(roomId)

    if (!room) {
      return null
    }

    Object.assign(room, patch)
    this.save()

    return room
  }
}