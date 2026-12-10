import { useEffect, useState, type JSX } from 'react'

import {
  Button,
  Card,
  NextTetromino,
  PageHeader,
  StatCard,
  TetrisWell,
} from '@tetris-battle/ui-library'
import { useNavigate } from 'react-router-dom'

import styles from './HomePage.module.css'
import { fetchLeaderboard, fetchRooms } from '../../api/battleApi'
import {
  MOCK_LEADERBOARD,
  MOCK_ROOMS,
  TETROMINOES,
  createDemoGrid,
} from '../../data/mockData'

import type { GameRoom, LeaderboardEntry } from '../../data/types'

export const HomePage = (): JSX.Element => {
  const navigate = useNavigate()
  const [rooms, setRooms] = useState<GameRoom[]>(MOCK_ROOMS)
  const [leaders, setLeaders] = useState<LeaderboardEntry[]>(MOCK_LEADERBOARD)

  useEffect(() => {
    let active = true

    fetchRooms().then((res) => {
      if (active && res.source === 'online') {
        setRooms(res.rooms)
      }
    })
    fetchLeaderboard('all').then((res) => {
      if (active && res.source === 'online') {
        setLeaders(res.entries)
      }
    })

    return () => {
      active = false
    }
  }, [])

  const activeRoomsCount = rooms.filter(
    (room) => room.status !== 'finished',
  ).length
  const onlinePlayersCount = leaders.filter(
    (player) => player.status === 'online',
  ).length
  const topScore = leaders[0]?.bestScore ?? 0

  return (
    <div className={styles.page}>
      <PageHeader
        title="TetrisBattle — Арена многопользовательского Тетриса"
        description="Веб-приложение реального времени: одиночный режим, сетевые WebSocket-дуэли со штрафными мусорными линиями и онлайн-таблица лидеров."
        actions={
          <>
            <Button onClick={() => navigate('/play/solo')}>
              Играть соло
            </Button>
            <Button variant="secondary" onClick={() => navigate('/rooms')}>
              Открыть комнаты
            </Button>
          </>
        }
      />

      <section className={styles.statsGrid} aria-label="Ключевые показатели">
        <StatCard
          label="Активные комнаты"
          value={activeRoomsCount}
          hint="Синхронный старт по общему seed 7-bag"
        />
        <StatCard
          label="Игроков онлайн"
          value={onlinePlayersCount}
          hint="Участники рейтинга в сети"
        />
        <StatCard
          label="Рекорд арены"
          value={topScore}
          hint={`Лидер: ${leaders[0]?.nickname ?? '—'}`}
        />
      </section>

      <section className={styles.showcase}>
        <Card
          title="Режимы игры"
          subtitle="Полнофункциональный MVP одиночного и соревновательного Тетриса"
        >
          <div className={styles.modes}>
            <div className={styles.modeItem}>
              <h4>Одиночный режим (/play/solo)</h4>
              <p>
                Стакан 10x20, детерминированный генератор 7-bag, система
                вращения SRS, карман удержания (Hold), проекция Ghost Piece и
                сохранение рекорда в онлайн-рейтинг.
              </p>
              <Button size="small" onClick={() => navigate('/play/solo')}>
                Перейти к соло-игре
              </Button>
            </div>

            <div className={styles.modeItem}>
              <h4>Комнаты дуэлей со штрафами (/rooms)</h4>
              <p>
                Создание и выбор сетевых комнат по WebSocket: отправка
                «мусорных» линий сопернику за Double/Triple/Tetris и сериями
                Combo с механикой гашения входящих атак.
              </p>
              <Button
                size="small"
                variant="secondary"
                onClick={() => navigate('/rooms')}
              >
                Смотреть комнаты
              </Button>
            </div>

            <div className={styles.modeItem}>
              <h4>Онлайн-таблица лидеров (/leaderboard)</h4>
              <p>
                Рейтинг лучших игроков с фильтрацией по режимам (Соло /
                Мультиплеер), серверной античит-проверкой и карточками профилей.
              </p>
              <Button
                size="small"
                variant="secondary"
                onClick={() => navigate('/leaderboard')}
              >
                Открыть рейтинг
              </Button>
            </div>
          </div>
        </Card>

        <Card
          title="Превью компонентов @tetris-battle/ui-library"
          subtitle="Стакан TetrisWell со шкалой входящих штрафов и превью NextTetromino"
        >
          <div className={styles.previewArea}>
            <TetrisWell
              grid={createDemoGrid(12, 10, 'primary')}
              rows={12}
              cols={10}
              title="Демо-стакан"
              pendingGarbage={3}
            />
            <NextTetromino
              tetromino={TETROMINOES[2]}
              title="Следующая фигура"
            />
          </div>
        </Card>
      </section>
    </div>
  )
}