import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type FormEvent,
  type JSX,
} from 'react'

import {
  Button,
  Card,
  NextTetromino,
  PageHeader,
  StatCard,
  StatusBadge,
  TetrisWell,
} from '@tetris-battle/ui-library'
import { useNavigate } from 'react-router-dom'

import styles from './SoloGamePage.module.css'
import { submitScore } from '../../api/battleApi'
import { useAuth } from '../../auth/useAuth'
import {
  buildRenderGrid,
  createInitialGameState,
  getTetrominoByType,
  getTickIntervalMs,
  hardDrop,
  holdCurrentPiece,
  moveHorizontal,
  rotatePiece,
  softDrop,
  startGame,
  tickGravity,
  togglePause,
  type TetrisGameState,
} from '../../game/tetrisEngine'

export const SoloGamePage = (): JSX.Element => {
  const navigate = useNavigate()
  const { session } = useAuth()
  const [game, setGame] = useState<TetrisGameState>(() =>
    createInitialGameState(282026, 1),
  )
  const [nickname, setNickname] = useState<string>(session?.nickname ?? '')
  const [saveError, setSaveError] = useState<string | null>(null)
  const [savedRank, setSavedRank] = useState<number | null>(null)
  const lastFrameRef = useRef<number>(0)
  const accumulatorRef = useRef<number>(0)

  const preferredSpeed = session?.preferredSpeed ?? 'normal'
  const showGhostPiece = session?.showGhostPiece ?? true

  const handleStartNewGame = useCallback((): void => {
    lastFrameRef.current = 0
    accumulatorRef.current = 0
    setSaveError(null)
    setSavedRank(null)
    setGame(startGame(Date.now(), 1, Date.now()))
  }, [])

  const handleFinishEarly = useCallback((): void => {
    setGame((prev) =>
      prev.status === 'playing' || prev.status === 'paused'
        ? { ...prev, status: 'gameover', activePiece: null }
        : prev,
    )
  }, [])

  useEffect(() => {
    if (game.status !== 'playing') {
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
        setGame((prev) => tickGravity(prev))
      }

      frameId = window.requestAnimationFrame(loop)
    }

    frameId = window.requestAnimationFrame(loop)

    return () => {
      window.cancelAnimationFrame(frameId)
    }
  }, [game.status, game.level, preferredSpeed])

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent): void => {
      const target = event.target as HTMLElement | null

      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT')
      ) {
        return
      }

      if (event.key === 'p' || event.key === 'P' || event.key === 'з' || event.key === 'З') {
        event.preventDefault()
        setGame((prev) => togglePause(prev))

        return
      }

      if (game.status !== 'playing') {
        return
      }

      if (event.key === 'ArrowLeft') {
        event.preventDefault()
        setGame((prev) => moveHorizontal(prev, -1))
      } else if (event.key === 'ArrowRight') {
        event.preventDefault()
        setGame((prev) => moveHorizontal(prev, 1))
      } else if (event.key === 'ArrowUp') {
        event.preventDefault()
        setGame((prev) => rotatePiece(prev, 1))
      } else if (event.key === 'ArrowDown') {
        event.preventDefault()
        setGame((prev) => softDrop(prev))
      } else if (event.key === ' ') {
        event.preventDefault()
        setGame((prev) => hardDrop(prev))
      } else if (
        event.key === 'c' ||
        event.key === 'C' ||
        event.key === 'с' ||
        event.key === 'С' ||
        event.key === 'Shift'
      ) {
        event.preventDefault()
        setGame((prev) => holdCurrentPiece(prev))
      }
    }

    window.addEventListener('keydown', onKeyDown)

    return () => {
      window.removeEventListener('keydown', onKeyDown)
    }
  }, [game.status])

  const handleSaveScore = async (e: FormEvent<HTMLFormElement>): Promise<void> => {
    e.preventDefault()

    if (game.score <= 0) {
      setSaveError(
        'Рекорд с нулевым счётом не сохраняется. Начните новую партию и наберите очки.',
      )

      return
    }

    const effectiveName = (session?.nickname ?? nickname).trim()

    if (effectiveName.length < 2 || effectiveName.length > 20) {
      setSaveError('Имя игрока должно содержать от 2 до 20 символов.')

      return
    }

    setSaveError(null)

    try {
      const durationMs =
        game.startedAt > 0 ? Math.max(2000, Date.now() - game.startedAt) : 5000
      const result = await submitScore({
        nickname: effectiveName,
        score: game.score,
        linesCleared: game.lines,
        durationMs,
        mode: 'solo',
        favoritePiece: getTetrominoByType(game.nextPiece).name,
      })

      setSavedRank(result.entry.rank)
    } catch (err) {
      setSaveError(
        err instanceof Error ? err.message : 'Не удалось сохранить рекорд.',
      )
    }
  }

  const renderGrid = buildRenderGrid(game, showGhostPiece)
  const nextTetromino = getTetrominoByType(game.nextPiece)
  const holdTetromino = game.holdPiece
    ? getTetrominoByType(game.holdPiece)
    : null

  const badgeVariant =
    game.status === 'playing'
      ? 'playing'
      : game.status === 'gameover'
        ? 'finished'
        : 'waiting'
  const badgeLabel =
    game.status === 'playing'
      ? 'Идёт партия'
      : game.status === 'paused'
        ? 'Пауза'
        : game.status === 'gameover'
          ? 'Игра окончена'
          : 'Готов к старту'

  return (
    <div className={styles.page}>
      <PageHeader
        title="Одиночная игра"
        description="Классический стакан 10x20 с генератором 7-bag, системой вращения SRS, проекцией Ghost Piece и сохранением результата в онлайн-таблицу лидеров."
        actions={
          <>
            <StatusBadge status={badgeVariant} label={badgeLabel} />
            <Button size="small" onClick={handleStartNewGame}>
              {game.status === 'idle' ? 'Начать игру' : 'Новая игра'}
            </Button>
            {(game.status === 'playing' || game.status === 'paused') && (
              <>
                <Button
                  size="small"
                  variant="secondary"
                  onClick={() => setGame((prev) => togglePause(prev))}
                >
                  {game.status === 'paused' ? 'Продолжить' : 'Пауза'}
                </Button>
                <Button
                  size="small"
                  variant="danger"
                  onClick={handleFinishEarly}
                >
                  Завершить партию
                </Button>
              </>
            )}
          </>
        }
      />

      <div className={styles.arena}>
        <Card
          title="Игровое поле"
          subtitle={`Режим скорости: ${preferredSpeed === 'fast' ? 'Ускоренный' : 'Классический'} • Ghost Piece: ${showGhostPiece ? 'Вкл' : 'Выкл'}`}
        >
          <TetrisWell
            grid={renderGrid}
            rows={20}
            cols={10}
            title="Стакан игрока"
          />
        </Card>

        <div className={styles.sidebar}>
          <div className={styles.metrics}>
            <StatCard label="Счёт" value={game.score} />
            <StatCard label="Линии" value={game.lines} />
            <StatCard label="Уровень" value={game.level} />
            <StatCard
              label="Комбо"
              value={game.combo > 0 ? `x${game.combo}` : 0}
            />
          </div>

          {game.status === 'gameover' && (
            <Card
              title="Партия завершена — сохранение рекорда"
              subtitle={`Итоговый счёт: ${game.score} • Очищено линий: ${game.lines}`}
            >
              {savedRank !== null ? (
                <div className={styles.savedBox}>
                  <p className={styles.savedText}>
                    Рекорд успешно сохранён! Ваша позиция в рейтинге: #{savedRank}.
                  </p>
                  <div className={styles.controls}>
                    <Button
                      size="small"
                      onClick={() => navigate('/leaderboard')}
                    >
                      Перейти к таблице лидеров
                    </Button>
                    <Button
                      size="small"
                      variant="secondary"
                      onClick={handleStartNewGame}
                    >
                      Сыграть ещё раз
                    </Button>
                  </div>
                </div>
              ) : (
                <form className={styles.saveForm} onSubmit={handleSaveScore}>
                  {!session && (
                    <label className={styles.field}>
                      Имя для таблицы лидеров
                      <input
                        type="text"
                        className={styles.input}
                        aria-label="Имя для таблицы лидеров"
                        placeholder="Введите никнейм (2–20 символов)"
                        value={nickname}
                        onChange={(e) => setNickname(e.target.value)}
                      />
                    </label>
                  )}
                  {saveError && (
                    <p className={styles.error} role="alert">
                      {saveError}
                    </p>
                  )}
                  <div className={styles.controls}>
                    <Button type="submit" size="small">
                      Сохранить рекорд
                    </Button>
                    <Button
                      type="button"
                      size="small"
                      variant="secondary"
                      onClick={handleStartNewGame}
                    >
                      Сбросить и начать заново
                    </Button>
                  </div>
                </form>
              )}
            </Card>
          )}

          <div className={styles.previewsRow}>
            <Card title="Очередь фигур">
              <NextTetromino
                tetromino={nextTetromino}
                title="Следующая фигура"
              />
            </Card>

            <Card title="Карман (Hold)">
              {holdTetromino ? (
                <NextTetromino
                  tetromino={holdTetromino}
                  title="Удержанная фигура"
                />
              ) : (
                <p className={styles.note}>
                  Нажмите C / Shift или кнопку «Карман», чтобы отложить активную
                  фигуру.
                </p>
              )}
            </Card>
          </div>

          <Card
            title="Панель управления"
            subtitle="Поддерживается клавиатура и экранные кнопки"
          >
            <div className={styles.controls}>
              <Button
                size="small"
                variant="secondary"
                disabled={game.status !== 'playing'}
                onClick={() => setGame((prev) => moveHorizontal(prev, -1))}
              >
                ← Влево
              </Button>
              <Button
                size="small"
                variant="secondary"
                disabled={game.status !== 'playing'}
                onClick={() => setGame((prev) => rotatePiece(prev, 1))}
              >
                Поворот ↻
              </Button>
              <Button
                size="small"
                variant="secondary"
                disabled={game.status !== 'playing'}
                onClick={() => setGame((prev) => moveHorizontal(prev, 1))}
              >
                Вправо →
              </Button>
              <Button
                size="small"
                variant="secondary"
                disabled={game.status !== 'playing'}
                onClick={() => setGame((prev) => softDrop(prev))}
              >
                ↓ Ускорить
              </Button>
              <Button
                size="small"
                disabled={game.status !== 'playing'}
                onClick={() => setGame((prev) => hardDrop(prev))}
              >
                Сброс (Пробел)
              </Button>
              <Button
                size="small"
                variant="secondary"
                disabled={game.status !== 'playing' || !game.canHold}
                onClick={() => setGame((prev) => holdCurrentPiece(prev))}
              >
                Карман (C)
              </Button>
            </div>
            <p className={styles.note}>
              Клавиши: ← / → — сдвиг, ↑ — поворот SRS, ↓ — мягкий сброс (+1
              очко), Пробел — мгновенный сброс (+2 очка/ряд), C / Shift —
              карман, P — пауза.
            </p>
          </Card>
        </div>
      </div>
    </div>
  )
}