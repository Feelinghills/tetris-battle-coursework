export type GameMode = 'solo' | 'multiplayer'

export type RoomStatus = 'waiting' | 'playing' | 'finished'

export type PlayerPresence = 'online' | 'offline'

export interface GameRoom {
  id: string
  name: string
  host: string
  guest: string | null
  status: RoomStatus
  speedLevel: number
  createdAt: string
  seed: number
  winner?: string | null
}

export interface LeaderboardEntry {
  rank: number
  playerId: string
  nickname: string
  bestScore: number
  linesCleared: number
  wins: number
  mode: GameMode
  status: PlayerPresence
}

export interface MatchHistoryItem {
  id: string
  opponent: string
  result: 'Победа' | 'Поражение' | 'Соло'
  score: number
  lines: number
  playedAt: string
}

export interface PlayerProfile {
  id: string
  nickname: string
  rankTitle: string
  status: PlayerPresence
  bestScore: number
  totalGames: number
  wins: number
  totalLines: number
  favoritePiece: string
  recentMatches: MatchHistoryItem[]
}

export interface ScoreSubmissionPayload {
  nickname: string
  score: number
  linesCleared: number
  durationMs: number
  mode: GameMode
  won?: boolean
  opponent?: string
  favoritePiece?: string
}

export interface RoomCreationPayload {
  name: string
  host: string
  speedLevel: number
}

export interface PersistedStoreData {
  rooms: GameRoom[]
  leaderboard: LeaderboardEntry[]
  players: Record<string, PlayerProfile>
}

export type WsClientMessage =
  | {
      type: 'join_room'
      roomId: string
      nickname: string
    }
  | {
      type: 'start_match'
      roomId: string
    }
  | {
      type: 'board_update'
      roomId: string
      grid: number[][]
      score: number
      lines: number
      nextPieceType: string
      pendingGarbage: number
    }
  | {
      type: 'attack'
      roomId: string
      linesCleared: number
      garbageCount: number
    }
  | {
      type: 'game_over'
      roomId: string
      score: number
      lines: number
      durationMs: number
    }
  | {
      type: 'leave_room'
      roomId: string
    }

export type WsServerMessage =
  | {
      type: 'room_state'
      room: GameRoom
      players: string[]
    }
  | {
      type: 'match_started'
      roomId: string
      seed: number
      speedLevel: number
      startedAt: number
    }
  | {
      type: 'opponent_board'
      nickname: string
      grid: number[][]
      score: number
      lines: number
      nextPieceType: string
      pendingGarbage: number
    }
  | {
      type: 'incoming_garbage'
      from: string
      count: number
      holeCol: number
    }
  | {
      type: 'match_finished'
      roomId: string
      winner: string
      loser: string | null
      reason: 'top_out' | 'opponent_disconnected'
    }
  | {
      type: 'error_message'
      message: string
    }