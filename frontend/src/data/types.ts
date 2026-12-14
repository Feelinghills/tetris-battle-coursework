import type { StatusVariant } from '@tetris-battle/ui-library'

export type GameMode = 'solo' | 'multiplayer'

export interface PlayerSession {
  nickname: string
  preferredSpeed: 'normal' | 'fast'
  showGhostPiece: boolean
}

export interface GameRoom {
  id: string
  name: string
  host: string
  guest: string | null
  status: Extract<StatusVariant, 'waiting' | 'playing' | 'finished'>
  speedLevel: number
  createdAt: string
  seed?: number
  winner?: string | null
}

export interface LeaderboardEntry {
  rank: number
  playerId: string
  nickname: string
  bestScore: number
  linesCleared: number
  wins: number
  mode?: GameMode
  status: Extract<StatusVariant, 'online' | 'offline'>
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
  status: Extract<StatusVariant, 'online' | 'offline'>
  bestScore: number
  totalGames: number
  wins: number
  totalLines: number
  favoritePiece: string
  recentMatches: MatchHistoryItem[]
}

export interface ScoringRule {
  lines: number
  name: string
  points: number
  description: string
}

export interface GarbageRule {
  action: string
  garbageLines: string
  description: string
}

export interface ScoreSubmissionInput {
  nickname: string
  score: number
  linesCleared: number
  durationMs: number
  mode: GameMode
  won?: boolean
  opponent?: string
  favoritePiece?: string
}

export interface RoomCreationInput {
  name: string
  host: string
  speedLevel: number
}

export type WsServerEvent =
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