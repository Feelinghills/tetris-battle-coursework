import {
  MOCK_LEADERBOARD,
  MOCK_PLAYERS,
  MOCK_ROOMS,
} from '../data/mockData'

import type {
  GameMode,
  GameRoom,
  LeaderboardEntry,
  PlayerProfile,
  RoomCreationInput,
  ScoreSubmissionInput,
} from '../data/types'

const LOCAL_LEADERBOARD_KEY = 'tetris_battle_leaderboard_v1'
const LOCAL_PLAYERS_KEY = 'tetris_battle_players_v1'
const LOCAL_ROOMS_KEY = 'tetris_battle_rooms_v1'

const readLocalLeaderboard = (): LeaderboardEntry[] => {
  try {
    const raw = window.localStorage.getItem(LOCAL_LEADERBOARD_KEY)

    if (!raw) {
      return MOCK_LEADERBOARD.map((item, idx) => ({
        ...item,
        mode: item.mode ?? (idx % 2 === 0 ? 'multiplayer' : 'solo'),
      }))
    }

    const parsed: unknown = JSON.parse(raw)

    return Array.isArray(parsed) ? (parsed as LeaderboardEntry[]) : [...MOCK_LEADERBOARD]
  } catch {
    return [...MOCK_LEADERBOARD]
  }
}

const writeLocalLeaderboard = (entries: LeaderboardEntry[]): void => {
  window.localStorage.setItem(LOCAL_LEADERBOARD_KEY, JSON.stringify(entries))
}

const readLocalPlayers = (): Record<string, PlayerProfile> => {
  try {
    const raw = window.localStorage.getItem(LOCAL_PLAYERS_KEY)

    if (!raw) {
      return { ...MOCK_PLAYERS }
    }

    const parsed: unknown = JSON.parse(raw)

    if (typeof parsed === 'object' && parsed !== null) {
      return { ...MOCK_PLAYERS, ...(parsed as Record<string, PlayerProfile>) }
    }

    return { ...MOCK_PLAYERS }
  } catch {
    return { ...MOCK_PLAYERS }
  }
}

const writeLocalPlayers = (players: Record<string, PlayerProfile>): void => {
  window.localStorage.setItem(LOCAL_PLAYERS_KEY, JSON.stringify(players))
}

const readLocalRooms = (): GameRoom[] => {
  try {
    const raw = window.localStorage.getItem(LOCAL_ROOMS_KEY)

    if (!raw) {
      return [...MOCK_ROOMS]
    }

    const parsed: unknown = JSON.parse(raw)

    return Array.isArray(parsed) ? (parsed as GameRoom[]) : [...MOCK_ROOMS]
  } catch {
    return [...MOCK_ROOMS]
  }
}

const writeLocalRooms = (rooms: GameRoom[]): void => {
  window.localStorage.setItem(LOCAL_ROOMS_KEY, JSON.stringify(rooms))
}

const filterAndRankLeaderboard = (
  entries: LeaderboardEntry[],
  mode: 'all' | GameMode,
): LeaderboardEntry[] => {
  const filtered =
    mode === 'all'
      ? [...entries]
      : entries.filter((entry) => (entry.mode ?? 'solo') === mode)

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

const saveLocalScore = (input: ScoreSubmissionInput): LeaderboardEntry => {
  const entries = readLocalLeaderboard()
  const players = readLocalPlayers()
  const normalized = input.nickname.trim().toLowerCase()
  const existing = entries.find(
    (item) => item.nickname.toLowerCase() === normalized,
  )
  const playerId = existing?.playerId ?? `player-${entries.length + 1}`
  const wonDelta = input.won ? 1 : 0

  if (existing) {
    if (input.score >= existing.bestScore) {
      existing.bestScore = input.score
      existing.linesCleared = Math.max(existing.linesCleared, input.linesCleared)
      existing.mode = input.mode
    }

    existing.wins += wonDelta
    existing.status = 'online'
  } else {
    entries.push({
      rank: entries.length + 1,
      playerId,
      nickname: input.nickname.trim(),
      bestScore: input.score,
      linesCleared: input.linesCleared,
      wins: wonDelta,
      mode: input.mode,
      status: 'online',
    })
  }

  const ranked = filterAndRankLeaderboard(entries, 'all')

  writeLocalLeaderboard(ranked)

  const matchRecord = {
    id: `m-${Date.now()}`,
    opponent:
      input.mode === 'solo'
        ? 'Одиночная игра'
        : (input.opponent ?? 'Соперник онлайн'),
    result:
      input.mode === 'solo'
        ? ('Соло' as const)
        : input.won
          ? ('Победа' as const)
          : ('Поражение' as const),
    score: input.score,
    lines: input.linesCleared,
    playedAt: 'Только что',
  }

  const existingProfile = players[playerId]

  if (existingProfile) {
    players[playerId] = {
      ...existingProfile,
      bestScore: Math.max(existingProfile.bestScore, input.score),
      totalGames: existingProfile.totalGames + 1,
      wins: existingProfile.wins + wonDelta,
      totalLines: existingProfile.totalLines + input.linesCleared,
      status: 'online',
      recentMatches: [matchRecord, ...existingProfile.recentMatches.slice(0, 8)],
    }
  } else {
    players[playerId] = {
      id: playerId,
      nickname: input.nickname.trim(),
      rankTitle: input.score >= 3000 ? 'Мастер линий' : 'Претендент',
      status: 'online',
      bestScore: input.score,
      totalGames: 1,
      wins: wonDelta,
      totalLines: input.linesCleared,
      favoritePiece: input.favoritePiece ?? 'T-образное',
      recentMatches: [matchRecord],
    }
  }

  writeLocalPlayers(players)

  return (
    ranked.find((item) => item.playerId === playerId) ?? ranked[0]
  )
}

const canUseNetwork = (): boolean => typeof window.fetch === 'function'

class ValidationApiError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'ValidationApiError'
  }
}

export const fetchLeaderboard = async (
  mode: 'all' | GameMode = 'all',
): Promise<{ entries: LeaderboardEntry[]; source: 'online' | 'local' }> => {
  if (canUseNetwork()) {
    try {
      const response = await window.fetch(`/api/leaderboard?mode=${mode}`)

      if (response.ok) {
        const data = (await response.json()) as { entries: LeaderboardEntry[] }

        if (mode === 'all') {
          writeLocalLeaderboard(data.entries)
        }

        return { entries: data.entries, source: 'online' }
      }
    } catch {
      // Fallback to localStorage when backend is offline or in jsdom
    }
  }

  return {
    entries: filterAndRankLeaderboard(readLocalLeaderboard(), mode),
    source: 'local',
  }
}

export const submitScore = async (
  input: ScoreSubmissionInput,
): Promise<{ entry: LeaderboardEntry; source: 'online' | 'local' }> => {
  const safeDuration = Math.max(1500, input.durationMs)

  if (canUseNetwork()) {
    try {
      const response = await window.fetch('/api/scores', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...input, durationMs: safeDuration }),
      })

      if (response.ok) {
        const data = (await response.json()) as {
          entry: LeaderboardEntry
          leaderboard: LeaderboardEntry[]
        }

        writeLocalLeaderboard(data.leaderboard)

        return { entry: data.entry, source: 'online' }
      }

      if (response.status === 400) {
        const errData = (await response.json()) as { error?: string }

        throw new ValidationApiError(
          errData.error ?? 'Ошибка валидации результата.',
        )
      }
    } catch (err) {
      if (err instanceof ValidationApiError) {
        throw err
      }
    }
  }

  return {
    entry: saveLocalScore({ ...input, durationMs: safeDuration }),
    source: 'local',
  }
}

export const fetchPlayerProfile = async (
  playerId: string,
): Promise<PlayerProfile | null> => {
  if (canUseNetwork()) {
    try {
      const response = await window.fetch(
        `/api/players/${encodeURIComponent(playerId)}`,
      )

      if (response.ok) {
        const data = (await response.json()) as { profile: PlayerProfile }

        return data.profile
      }

      if (response.status === 404) {
        const local = readLocalPlayers()[playerId]

        return local ?? null
      }
    } catch {
      // Fallback below
    }
  }

  return readLocalPlayers()[playerId] ?? null
}

export const fetchRooms = async (): Promise<{
  rooms: GameRoom[]
  source: 'online' | 'local'
}> => {
  if (canUseNetwork()) {
    try {
      const response = await window.fetch('/api/rooms')

      if (response.ok) {
        const data = (await response.json()) as { rooms: GameRoom[] }

        writeLocalRooms(data.rooms)

        return { rooms: data.rooms, source: 'online' }
      }
    } catch {
      // Fallback below
    }
  }

  return { rooms: readLocalRooms(), source: 'local' }
}

export const fetchRoomById = async (
  roomId: string,
): Promise<GameRoom | null> => {
  if (canUseNetwork()) {
    try {
      const response = await window.fetch(
        `/api/rooms/${encodeURIComponent(roomId)}`,
      )

      if (response.ok) {
        const data = (await response.json()) as { room: GameRoom }

        return data.room
      }

      if (response.status === 404) {
        return readLocalRooms().find((item) => item.id === roomId) ?? null
      }
    } catch {
      // Fallback below
    }
  }

  return readLocalRooms().find((item) => item.id === roomId) ?? null
}

export const createRoom = async (
  input: RoomCreationInput,
): Promise<GameRoom> => {
  if (canUseNetwork()) {
    try {
      const response = await window.fetch('/api/rooms', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(input),
      })

      if (response.ok) {
        const data = (await response.json()) as { room: GameRoom }
        const existing = readLocalRooms()

        writeLocalRooms([data.room, ...existing])

        return data.room
      }
    } catch {
      // Fallback below
    }
  }

  const fallbackRoom: GameRoom = {
    id: `room-${Date.now()}`,
    name: input.name.trim(),
    host: input.host.trim(),
    guest: null,
    status: 'waiting',
    speedLevel: input.speedLevel,
    createdAt: 'Только что',
    seed: Math.floor(100000 + Math.random() * 900000),
  }
  const rooms = readLocalRooms()

  writeLocalRooms([fallbackRoom, ...rooms])

  return fallbackRoom
}

export const getWebSocketUrl = (): string => {
  const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:'

  return `${protocol}//${window.location.host}/ws`
}