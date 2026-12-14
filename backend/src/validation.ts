import type {
  GameMode,
  RoomCreationPayload,
  ScoreSubmissionPayload,
} from './types.js'

export interface ValidationResult<T> {
  ok: boolean
  data?: T
  error?: string
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null

export const validateNickname = (value: unknown): ValidationResult<string> => {
  if (typeof value !== 'string') {
    return { ok: false, error: 'Никнейм должен быть строкой.' }
  }

  const trimmed = value.trim()

  if (trimmed.length < 2 || trimmed.length > 20) {
    return {
      ok: false,
      error: 'Никнейм должен содержать от 2 до 20 символов.',
    }
  }

  return { ok: true, data: trimmed }
}

export const validateRoomCreation = (
  payload: unknown,
): ValidationResult<RoomCreationPayload> => {
  if (!isRecord(payload)) {
    return { ok: false, error: 'Некорректное тело запроса комнаты.' }
  }

  const hostCheck = validateNickname(payload.host)

  if (!hostCheck.ok || !hostCheck.data) {
    return { ok: false, error: hostCheck.error }
  }

  if (typeof payload.name !== 'string') {
    return { ok: false, error: 'Название комнаты должно быть строкой.' }
  }

  const name = payload.name.trim()

  if (name.length < 3 || name.length > 40) {
    return {
      ok: false,
      error: 'Название комнаты должно содержать от 3 до 40 символов.',
    }
  }

  const speedLevel = Number(payload.speedLevel)

  if (!Number.isInteger(speedLevel) || speedLevel < 1 || speedLevel > 10) {
    return {
      ok: false,
      error: 'Уровень скорости должен быть целым числом от 1 до 10.',
    }
  }

  return {
    ok: true,
    data: {
      name,
      host: hostCheck.data,
      speedLevel,
    },
  }
}

export const validateScoreSubmission = (
  payload: unknown,
): ValidationResult<ScoreSubmissionPayload> => {
  if (!isRecord(payload)) {
    return { ok: false, error: 'Некорректный формат данных результата.' }
  }

  const nickCheck = validateNickname(payload.nickname)

  if (!nickCheck.ok || !nickCheck.data) {
    return { ok: false, error: nickCheck.error }
  }

  const score = Number(payload.score)
  const linesCleared = Number(payload.linesCleared)
  const durationMs = Number(payload.durationMs)
  const mode = payload.mode

  if (mode !== 'solo' && mode !== 'multiplayer') {
    return { ok: false, error: 'Режим игры должен быть solo или multiplayer.' }
  }

  if (!Number.isInteger(score) || score <= 0 || score > 999999) {
    return {
      ok: false,
      error: 'Счёт должен быть положительным целым числом (1..999999).',
    }
  }

  if (!Number.isInteger(linesCleared) || linesCleared < 0 || linesCleared > 2000) {
    return {
      ok: false,
      error: 'Количество очищенных линий некорректно.',
    }
  }

  if (!Number.isFinite(durationMs) || durationMs < 1000) {
    return {
      ok: false,
      error: 'Длительность партии слишком мала (минимум 1 секунда).',
    }
  }

  const durationSec = durationMs / 1000
  const maxRealisticLines = Math.ceil(durationSec * 4) + 4

  if (linesCleared > maxRealisticLines) {
    return {
      ok: false,
      error: 'Отклонено античит-проверкой: превышен допустимый темп очистки линий.',
    }
  }

  const maxRealisticScore =
    Math.max(400, (linesCleared + 4) * 1600) + Math.ceil(durationSec * 120)

  if (score > maxRealisticScore) {
    return {
      ok: false,
      error: 'Отклонено античит-проверкой: счёт не соответствует числу линий и времени партии.',
    }
  }

  return {
    ok: true,
    data: {
      nickname: nickCheck.data,
      score,
      linesCleared,
      durationMs: Math.round(durationMs),
      mode: mode as GameMode,
      won: payload.won === true,
      opponent: typeof payload.opponent === 'string' ? payload.opponent : undefined,
      favoritePiece:
        typeof payload.favoritePiece === 'string'
          ? payload.favoritePiece
          : undefined,
    },
  }
}