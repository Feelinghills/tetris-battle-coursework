import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type JSX,
} from 'react'

import {
  Button,
  Card,
  EmptyState,
  NextTetromino,
  PageHeader,
  StatCard,
  StatusBadge,
  TetrisWell,
} from '@tetris-battle/ui-library'
import { useLocation, useNavigate, useParams } from 'react-router-dom'

import styles from './RoomBattlePage.module.css'
import {
  fetchRoomById,
  getWebSocketUrl,
  submitScore,
} from '../../api/battleApi'
import { useAuth } from '../../auth/useAuth'
import {
  MOCK_ROOMS,
  createDemoGrid,
  createEmptyGrid,
} from '../../data/mockData'
import {
  BOARD_COLS,
  BOARD_ROWS,
  buildRenderGrid,
  createInitialGameState,
  enqueueIncomingGarbage,
  getPendingGarbageCount,
  getTetrominoByType,
  getTickIntervalMs,
  hardDrop,
  holdCurrentPiece,
  injectGarbageRows,
  moveHorizontal,
  rotatePiece,
  softDrop,
  startGame,
  tickGravity,
  type TetrisGameState,
} from '../../game/tetrisEngine'

import type { GameRoom, WsServerEvent } from '../../data/types'
import type { TetrominoType } from '@tetris-battle/ui-library'

interface OpponentSnapshot {
  nickname: string
  grid: number[][]
  score: number
  lines: number
  nextPieceType: TetrominoType
  pendingGarbage: number
}

const VALID_TYPES: TetrominoType[] = ['I', 'O', 'T', 'S', 'Z', 'J', 'L']

const normalizePieceType = (raw: string): TetrominoType =>
  VALID_TYPES.includes(raw as TetrominoType) ? (raw as TetrominoType) : 'T'

const createDefaultTabNickname = (): string =>
  `Игрок_${Math.floor(100 + Math.random() * 899)}`

export const RoomBattlePage = (): JSX.Element => {
  const { roomId } = useParams<{ roomId: string }>()
  const navigate = useNavigate()
  const location = useLocation()
  const { session } = useAuth()
  const navNickname = (
    location.state as { nickname?: string } | null
  )?.nickname

  const [room, setRoom] = useState<GameRoom | null>(() =>
    roomId ? (MOCK_ROOMS.find((item) => item.id === roomId) ?? null) : null,
  )
  const [loadedRoomId, setLoadedRoomId] = useState<string | undefined>(() =>
    roomId && MOCK_ROOMS.some((item) => item.id === roomId) ? roomId : undefined,
  )
  const [playerName] = useState<string>(
    () => session?.nickname ?? navNickname ?? createDefaultTabNickname(),
  )
  const [wsConnected, setWsConnected] = useState<boolean>(false)
  const [roomPlayers, setRoomPlayers] = useState<string[]>([])
  const [botEnabled, setBotEnabled] = useState<boolean>(false)
  const [matchWinner, setMatchWinner] = useState<string | null>(null)
  const [combatLog, setCombatLog] = useState<string[]>([
    'Комната инициализирована: очистка 2–4 линий отправляет мусорные ряды сопернику.',
  ])

  const [game, setGame] = useState<TetrisGameState>(() =>
    createInitialGameState(room?.seed ?? 284917, room?.speedLevel ?? 2),
  )
  const [opponent, setOpponent] = useState<OpponentSnapshot>(() => ({
    nickname: room?.guest ?? 'Соперник',
    grid: createDemoGrid(BOARD_ROWS, BOARD_COLS, 'opponent'),
    score: 0,
    lines: 0,
    nextPieceType: 'Z',
    pendingGarbage: 0,
  }))

  const wsRef = useRef<WebSocket | null>(null)
  const lastFrameRef = useRef<number>(0)
  const accumulatorRef = useRef<number>(0)
  const prevGameRef = useRef<TetrisGameState>(game)
  const opponentRef = useRef<OpponentSnapshot>(opponent)

  useEffect(() => {
    opponentRef.current = opponent
  }, [opponent])

  const preferredSpeed = session?.preferredSpeed ?? 'normal'
  const showGhostPiece = session?.showGhostPiece ?? true

  const appendLog = useCallback((entry: string): void => {
    setCombatLog((prev) => [entry, ...prev.slice(0, 6)])
  }, [])

  useEffect(() => {
    let active = true

    if (!roomId) {
      return () => {
        active = false
      }
    }

    fetchRoomById(roomId).then((fetched) => {
      if (active) {
        setRoom(fetched)
        setLoadedRoomId(roomId)
      }
    })

    return () => {
      active = false
    }
  }, [roomId])

  const sendWsMessage = useCallback((payload: Record<string, unknown>): void => {
    const socket = wsRef.current

    if (socket && socket.readyState === WebSocket.OPEN) {
      socket.send(JSON.stringify(payload))
    }
  }, [])

  useEffect(() => {
    if (!roomId || typeof WebSocket === 'undefined') {
      return undefined
    }

    let socket: WebSocket

    try {
      socket = new WebSocket(getWebSocketUrl())
    } catch {
      return undefined
    }

    wsRef.current = socket

    socket.onopen = () => {
      setWsConnected(true)
      socket.send(
        JSON.stringify({
          type: 'join_room',
          roomId,
          nickname: playerName,
        }),
      )
    }

    socket.onmessage = (event: MessageEvent<string>) => {
      try {
        const msg = JSON.parse(event.data) as WsServerEvent

        if (msg.type === 'room_state') {
          setRoom(msg.room)
          setRoomPlayers(msg.players)
        } else if (msg.type === 'match_started') {
          lastFrameRef.current = 0
          accumulatorRef.current = 0
          setMatchWinner(null)
          const startedState = startGame(msg.seed, msg.speedLevel, Date.now())

          setGame(startedState)
          setOpponent((prev) => ({
            ...prev,
            grid: createEmptyGrid(BOARD_ROWS, BOARD_COLS),
            score: 0,
            lines: 0,
            pendingGarbage: 0,
          }))
          appendLog(
            `Матч начался! Общий seed очереди 7-bag: #${msg.seed} (скорость ${msg.speedLevel}).`,
          )
        } else if (msg.type === 'opponent_board') {
          setOpponent({
            nickname: msg.nickname,
            grid: msg.grid,
            score: msg.score,
            lines: msg.lines,
            nextPieceType: normalizePieceType(msg.nextPieceType),
            pendingGarbage: msg.pendingGarbage,
          })
        } else if (msg.type === 'incoming_garbage') {
          setGame((prev) =>
            enqueueIncomingGarbage(prev, msg.count, msg.holeCol),
          )
          appendLog(
            `Входящий штраф от ${msg.from}: +${msg.count} мусорн. лин. (отверстие в столбце ${msg.holeCol + 1}).`,
          )
        } else if (msg.type === 'match_finished') {
          setMatchWinner(msg.winner)
          setGame((prev) =>
            prev.status === 'playing'
              ? { ...prev, status: 'gameover', activePiece: null }
              : prev,
          )
          const reasonLabel =
            msg.reason === 'opponent_disconnected'
              ? 'отключение соперника'
              : 'переполнение стакана'

          appendLog(`Дуэль завершена (${reasonLabel}). Победитель: ${msg.winner}!`)
        }
      } catch {
        // Ignore malformed messages
      }
    }

    socket.onclose = () => {
      setWsConnected(false)
    }

    socket.onerror = () => {
      setWsConnected(false)
    }

    return () => {
      wsRef.current = null
      socket.close()
    }
  }, [roomId, playerName, appendLog])

  const processPostStepEffects = useCallback(
    (prev: TetrisGameState, next: TetrisGameState): void => {
      if (!roomId || prev === next) {
        return
      }

      const boardChanged =
        prev.board !== next.board ||
        prev.score !== next.score ||
        prev.pendingGarbage !== next.pendingGarbage

      if (next.lastCancelledGarbage > 0) {
        appendLog(
          `Контратака (Garbage Cancelling): погашено ${next.lastCancelledGarbage} лин. входящего штрафа!`,
        )
      }

      if (next.lastAttackSent > 0) {
        appendLog(
          `Атака (${next.lastLinesCleared} лин.): отправлено +${next.lastAttackSent} мусорн. лин. сопернику!`,
        )

        if (botEnabled) {
          const hole = (next.score + next.lines) % BOARD_COLS
          const injected = injectGarbageRows(opponentRef.current.grid, [
            { count: next.lastAttackSent, holeCol: hole },
          ])
          const topOccupied =
            injected.overflowed ||
            (injected.nextBoard[0]?.some((c) => c > 0) ?? false)

          setOpponent((opp) => ({
            ...opp,
            grid: injected.nextBoard,
            pendingGarbage: 0,
          }))

          if (topOccupied) {
            setMatchWinner(playerName)
            appendLog(
              `Стакан спарринг-бота переполнен вашими штрафами! Победитель: ${playerName}!`,
            )
            void submitScore({
              nickname: playerName,
              score: Math.max(200, next.score),
              linesCleared: next.lines,
              durationMs: Math.max(3000, Date.now() - next.startedAt),
              mode: 'multiplayer',
              won: true,
              opponent: 'Bot_Stacker',
            })
          }
        } else {
          sendWsMessage({
            type: 'attack',
            roomId,
            linesCleared: next.lastLinesCleared,
            garbageCount: next.lastAttackSent,
          })
        }
      }

      if (boardChanged && next.status === 'playing' && !botEnabled) {
        sendWsMessage({
          type: 'board_update',
          roomId,
          grid: buildRenderGrid(next, false),
          score: next.score,
          lines: next.lines,
          nextPieceType: next.nextPiece,
          pendingGarbage: getPendingGarbageCount(next),
        })
      }

      if (prev.status === 'playing' && next.status === 'gameover') {
        const durationMs =
          next.startedAt > 0 ? Math.max(2500, Date.now() - next.startedAt) : 5000

        if (wsConnected && !botEnabled) {
          sendWsMessage({
            type: 'game_over',
            roomId,
            score: next.score,
            lines: next.lines,
            durationMs,
          })
        } else {
          const botName = botEnabled ? 'Bot_Stacker' : (room?.host ?? 'Соперник')

          setMatchWinner(botName)
          appendLog(`Ваш стакан переполнен. Победа за ${botName}.`)

          if (next.score > 0) {
            void submitScore({
              nickname: playerName,
              score: next.score,
              linesCleared: next.lines,
              durationMs,
              mode: 'multiplayer',
              won: false,
              opponent: botName,
            })
          }
        }
      }
    },
    [roomId, appendLog, sendWsMessage, botEnabled, playerName, wsConnected, room?.host],
  )

  useEffect(() => {
    const prev = prevGameRef.current

    if (prev !== game) {
      prevGameRef.current = game
      processPostStepEffects(prev, game)
    }
  }, [game, processPostStepEffects])

  const applyAction = useCallback(
    (updater: (state: TetrisGameState) => TetrisGameState): void => {
      setGame((prev) => updater(prev))
    },
    [],
  )

  const handleStartDuel = useCallback((): void => {
    if (!roomId || !room) {
      return
    }

    if (wsConnected && !botEnabled) {
      sendWsMessage({ type: 'start_match', roomId })
    } else {
      const localSeed = room.seed ?? 284917

      lastFrameRef.current = 0
      accumulatorRef.current = 0
      setMatchWinner(null)
      setGame(startGame(localSeed, room.speedLevel, Date.now()))
      setOpponent({
        nickname: botEnabled ? 'Bot_Stacker' : (room.guest ?? 'Соперник'),
        grid: createDemoGrid(BOARD_ROWS, BOARD_COLS, 'opponent'),
        score: 0,
        lines: 0,
        nextPieceType: 'I',
        pendingGarbage: 0,
      })
      appendLog(
        `Локальная дуэль со штрафами запущена (seed #${localSeed}, скорость ${room.speedLevel}).`,
      )
    }
  }, [roomId, room, wsConnected, botEnabled, sendWsMessage, appendLog])

  const handleSimulateIncomingGarbage = useCallback((): void => {
    const holeCol = (game.lines + game.score + 3) % BOARD_COLS

    setGame((prev) => enqueueIncomingGarbage(prev, 2, holeCol))
    appendLog(
      `Тестовая атака соперника: +2 мусорные линии добавлены в вашу шкалу штрафов (отверстие ${holeCol + 1}).`,
    )
  }, [game.lines, game.score, appendLog])

  useEffect(() => {
    if (game.status !== 'playing' || matchWinner !== null) {
      return undefined
    }

    const tickMs = getTickIntervalMs(game.level, preferredSpeed)
    let frameId = 0

    const loop = (timestamp: number): void => {
      if (lastFrameRef.current === 0) {
        lastFrameRef.current = timestamp
      }

      const delta = timestamp - lastFrameRef.current

      lastFrameRef.current = timestamp
      accumulatorRef.current += delta

      if (accumulatorRef.current >= tickMs) {
        accumulatorRef.current %= tickMs
        applyAction(tickGravity)
      }

      frameId = window.requestAnimationFrame(loop)
    }

    frameId = window.requestAnimationFrame(loop)

    return () => {
      window.cancelAnimationFrame(frameId)
    }
  }, [game.status, game.level, preferredSpeed, matchWinner, applyAction])

  useEffect(() => {
    if (!botEnabled || game.status !== 'playing' || matchWinner !== null) {
      return undefined
    }

    const intervalId = window.setInterval(() => {
      const cleared = ((Date.now() >> 9) % 3) + 1
      const attack = cleared === 3 ? 2 : cleared === 2 ? 1 : 0
      const holeCol = Math.floor(Math.random() * BOARD_COLS)

      setOpponent((prev) => ({
        ...prev,
        nickname: 'Bot_Stacker',
        score: prev.score + cleared * 200,
        lines: prev.lines + cleared,
        nextPieceType: VALID_TYPES[(prev.lines + cleared) % VALID_TYPES.length],
      }))

      if (attack > 0) {
        setGame((prev) => enqueueIncomingGarbage(prev, attack, holeCol))
        appendLog(
          `Bot_Stacker очистил ${cleared} лин. и отправил вам +${attack} мусорн. лин.!`,
        )
      }
    }, 4500)

    return () => {
      window.clearInterval(intervalId)
    }
  }, [botEnabled, game.status, matchWinner, appendLog])

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent): void => {
      if (game.status !== 'playing' || matchWinner !== null) {
        return
      }

      if (event.key === 'ArrowLeft') {
        event.preventDefault()
        applyAction((s) => moveHorizontal(s, -1))
      } else if (event.key === 'ArrowRight') {
        event.preventDefault()
        applyAction((s) => moveHorizontal(s, 1))
      } else if (event.key === 'ArrowUp') {
        event.preventDefault()
        applyAction((s) => rotatePiece(s, 1))
      } else if (event.key === 'ArrowDown') {
        event.preventDefault()
        applyAction(softDrop)
      } else if (event.key === ' ') {
        event.preventDefault()
        applyAction(hardDrop)
      } else if (
        event.key === 'c' ||
        event.key === 'C' ||
        event.key === 'с' ||
        event.key === 'С' ||
        event.key === 'Shift'
      ) {
        event.preventDefault()
        applyAction(holdCurrentPiece)
      }
    }

    window.addEventListener('keydown', onKeyDown)

    return () => {
      window.removeEventListener('keydown', onKeyDown)
    }
  }, [game.status, matchWinner, applyAction])

  const isLoadingRoom = Boolean(roomId) && loadedRoomId !== roomId
  const effectiveRoom =
    loadedRoomId === roomId
      ? room
      : roomId
        ? (MOCK_ROOMS.find((item) => item.id === roomId) ?? null)
        : null

  if (isLoadingRoom && !effectiveRoom) {
    return (
      <div className={styles.page}>
        <PageHeader
          title="Загрузка комнаты..."
          description={`Подключение к арене ${roomId ?? ''}`}
        />
      </div>
    )
  }

  if (!effectiveRoom) {
    return (
      <div className={styles.page}>
        <PageHeader
          title="Комната не найдена"
          description={`Идентификатор комнаты: ${roomId ?? 'не указан'}`}
        />
        <EmptyState
          title="Такой комнаты не существует"
          description="Возможно, матч уже был удалён или указан неверный идентификатор комнаты."
          action={
            <Button onClick={() => navigate('/rooms')}>
              Вернуться к списку комнат
            </Button>
          }
        />
      </div>
    )
  }

  const pendingCount = getPendingGarbageCount(game)
  const playerGrid =
    game.status === 'idle'
      ? createDemoGrid(BOARD_ROWS, BOARD_COLS, 'primary')
      : buildRenderGrid(game, showGhostPiece)
  const otherConnectedPlayer = roomPlayers.find((name) => name !== playerName)
  const opponentTitle = botEnabled
    ? 'Bot_Stacker (спарринг-бот)'
    : (otherConnectedPlayer ??
      (effectiveRoom.host !== playerName
        ? effectiveRoom.host
        : effectiveRoom.guest) ??
      opponent.nickname)

  return (
    <div className={styles.page}>
      <PageHeader
        title={`Комната: ${effectiveRoom.name}`}
        description={`ID: ${effectiveRoom.id} • Скорость: уровень ${effectiveRoom.speedLevel} • Seed 7-bag: #${effectiveRoom.seed ?? 284917} • Вы: ${playerName}`}
        actions={
          <>
            <StatusBadge
              status={wsConnected ? 'online' : 'waiting'}
              label={wsConnected ? 'WebSocket Онлайн' : 'Автономный режим'}
            />
            <StatusBadge
              status={
                game.status === 'playing'
                  ? 'playing'
                  : matchWinner !== null
                    ? 'finished'
                    : effectiveRoom.status
              }
            />
            <Button size="small" onClick={handleStartDuel}>
              {game.status === 'playing' ? 'Перезапустить дуэль' : 'Начать дуэль'}
            </Button>
            <Button
              size="small"
              variant={botEnabled ? 'primary' : 'secondary'}
              onClick={() => setBotEnabled((prev) => !prev)}
            >
              {botEnabled ? 'Бот: Вкл' : 'Спарринг-бот'}
            </Button>
            <Button
              size="small"
              variant="secondary"
              onClick={() => navigate('/rooms')}
            >
              Все комнаты
            </Button>
          </>
        }
      />

      {matchWinner && (
        <div className={styles.winnerBanner} role="status">
          <strong>Матч завершён! Победитель дуэли: {matchWinner}</strong>
          <div className={styles.bannerActions}>
            <Button size="small" onClick={handleStartDuel}>
              Реванш
            </Button>
            <Button
              size="small"
              variant="secondary"
              onClick={() => navigate('/leaderboard')}
            >
              Таблица лидеров
            </Button>
          </div>
        </div>
      )}

      <div className={styles.duelGrid}>
        <Card
          title={`Ваш стакан: ${playerName}`}
          subtitle={`Входящий штраф в буфере: ${pendingCount} лин. • Отправлено штрафов: ${game.sentGarbageTotal} лин.`}
        >
          <div className={styles.statsStrip}>
            <StatCard label="Счёт" value={game.score} />
            <StatCard label="Линии" value={game.lines} />
            <StatCard label="Штраф в буфере" value={pendingCount} />
          </div>

          <div className={styles.boardRow}>
            <TetrisWell
              grid={playerGrid}
              rows={BOARD_ROWS}
              cols={BOARD_COLS}
              title={playerName}
              pendingGarbage={pendingCount}
            />

            <div className={styles.sideColumn}>
              <NextTetromino
                tetromino={getTetrominoByType(game.nextPiece)}
                title="Следующая фигура"
              />

              <div className={styles.quickControls}>
                <Button
                  size="small"
                  variant="secondary"
                  disabled={game.status !== 'playing'}
                  onClick={() => applyAction((s) => moveHorizontal(s, -1))}
                >
                  ←
                </Button>
                <Button
                  size="small"
                  variant="secondary"
                  disabled={game.status !== 'playing'}
                  onClick={() => applyAction((s) => rotatePiece(s, 1))}
                >
                  ↻
                </Button>
                <Button
                  size="small"
                  variant="secondary"
                  disabled={game.status !== 'playing'}
                  onClick={() => applyAction((s) => moveHorizontal(s, 1))}
                >
                  →
                </Button>
                <Button
                  size="small"
                  disabled={game.status !== 'playing'}
                  onClick={() => applyAction(hardDrop)}
                >
                  Сброс
                </Button>
                {(botEnabled || !wsConnected) && (
                  <Button
                    size="small"
                    variant="danger"
                    disabled={game.status !== 'playing'}
                    onClick={handleSimulateIncomingGarbage}
                  >
                    +2 штрафа (тест)
                  </Button>
                )}
              </div>
            </div>
          </div>
        </Card>

        <Card
          title={`Поле соперника: ${opponentTitle}`}
          subtitle="Синхронизация фиксации фигур и шкалы мусорных линий по WebSocket"
        >
          <div className={styles.statsStrip}>
            <StatCard label="Счёт соперника" value={opponent.score} />
            <StatCard label="Линии" value={opponent.lines} />
            <StatCard label="Буфер штрафа" value={opponent.pendingGarbage} />
          </div>

          <div className={styles.boardRow}>
            <TetrisWell
              grid={opponent.grid}
              rows={BOARD_ROWS}
              cols={BOARD_COLS}
              title={opponentTitle}
              pendingGarbage={opponent.pendingGarbage}
            />
            <NextTetromino
              tetromino={getTetrominoByType(opponent.nextPieceType)}
              title="Фигура соперника"
            />
          </div>
        </Card>
      </div>

      <Card
        title="Журнал сетевых событий и штрафных линий"
        subtitle="Фиксация отправки мусорных линий, контратак (Garbage Cancelling) и статуса соединения"
      >
        <ul className={styles.logList} aria-label="Журнал дуэли">
          {combatLog.map((entry, idx) => (
            <li key={`${idx}-${entry}`} className={styles.logItem}>
              {entry}
            </li>
          ))}
        </ul>
      </Card>
    </div>
  )
}