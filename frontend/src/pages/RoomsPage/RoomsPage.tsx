import { useEffect, useState, type FormEvent, type JSX } from 'react'

import {
  Button,
  Card,
  EmptyState,
  PageHeader,
  StatusBadge,
} from '@tetris-battle/ui-library'
import { useNavigate } from 'react-router-dom'

import styles from './RoomsPage.module.css'
import { createRoom, fetchRooms } from '../../api/battleApi'
import { useAuth } from '../../auth/useAuth'
import { RoomCard } from '../../components/RoomCard/RoomCard'
import { MOCK_ROOMS } from '../../data/mockData'

import type { GameRoom } from '../../data/types'

type RoomFilter = 'all' | 'waiting' | 'playing' | 'finished'

const FILTER_LABELS: Record<RoomFilter, string> = {
  all: 'Все комнаты',
  waiting: 'Ожидают соперника',
  playing: 'Идёт матч',
  finished: 'Завершённые',
}

export const RoomsPage = (): JSX.Element => {
  const navigate = useNavigate()
  const { session } = useAuth()
  const [filter, setFilter] = useState<RoomFilter>('all')
  const [rooms, setRooms] = useState<GameRoom[]>(MOCK_ROOMS)
  const [source, setSource] = useState<'online' | 'local'>('local')
  const [roomName, setRoomName] = useState<string>('')
  const [hostNickname, setHostNickname] = useState<string>(
    session?.nickname ?? '',
  )
  const [speedLevel, setSpeedLevel] = useState<number>(2)
  const [formError, setFormError] = useState<string | null>(null)

  useEffect(() => {
    let active = true

    fetchRooms().then((result) => {
      if (active) {
        setRooms(result.rooms)
        setSource(result.source)
      }
    })

    return () => {
      active = false
    }
  }, [])

  const visibleRooms =
    filter === 'all'
      ? rooms
      : rooms.filter((room) => room.status === filter)

  const handleCreateRoom = async (e: FormEvent<HTMLFormElement>): Promise<void> => {
    e.preventDefault()
    const cleanName = roomName.trim()
    const cleanHost = (session?.nickname ?? hostNickname).trim()

    if (cleanName.length < 3 || cleanName.length > 40) {
      setFormError('Название комнаты должно содержать от 3 до 40 символов.')

      return
    }

    if (cleanHost.length < 2 || cleanHost.length > 20) {
      setFormError('Никнейм создателя должен содержать от 2 до 20 символов.')

      return
    }

    setFormError(null)
    const created = await createRoom({
      name: cleanName,
      host: cleanHost,
      speedLevel,
    })

    setRooms((prev) => [created, ...prev])
    setRoomName('')
    navigate(`/rooms/${created.id}`, { state: { nickname: cleanHost } })
  }

  return (
    <div className={styles.page}>
      <PageHeader
        title="Комнаты дуэлей"
        description="Лобби сетевых матчей со штрафными линиями. Создайте новую комнату или подключитесь к существующей арене /rooms/:roomId."
        actions={
          <StatusBadge
            status={source === 'online' ? 'online' : 'waiting'}
            label={source === 'online' ? 'Сервер комнат активен' : 'Локальный режим'}
          />
        }
      />

      <Card
        title="Создать комнату дуэли"
        subtitle="Оба участника комнаты получат единый seed генератора 7-bag по WebSocket"
      >
        <form className={styles.createForm} onSubmit={handleCreateRoom}>
          <label className={styles.field}>
            Название комнаты
            <input
              type="text"
              className={styles.input}
              placeholder="Например: Турнир группы 6310"
              value={roomName}
              onChange={(e) => setRoomName(e.target.value)}
            />
          </label>

          {!session && (
            <label className={styles.field}>
              Ваш никнейм
              <input
                type="text"
                className={styles.input}
                placeholder="2–20 символов"
                value={hostNickname}
                onChange={(e) => setHostNickname(e.target.value)}
              />
            </label>
          )}

          <label className={styles.field}>
            Стартовая скорость
            <select
              className={styles.input}
              value={speedLevel}
              onChange={(e) => setSpeedLevel(Number(e.target.value))}
            >
              {[1, 2, 3, 4, 5, 6, 7, 8].map((lvl) => (
                <option key={lvl} value={lvl}>
                  Уровень {lvl}
                </option>
              ))}
            </select>
          </label>

          <div className={styles.submitCell}>
            <Button type="submit" size="small">
              Создать и войти
            </Button>
          </div>
        </form>
        {formError && (
          <p className={styles.error} role="alert">
            {formError}
          </p>
        )}
      </Card>

      <div className={styles.filters} role="group" aria-label="Фильтр комнат">
        {(Object.keys(FILTER_LABELS) as RoomFilter[]).map((key) => (
          <Button
            key={key}
            size="small"
            variant={filter === key ? 'primary' : 'secondary'}
            onClick={() => setFilter(key)}
          >
            {FILTER_LABELS[key]}
          </Button>
        ))}
      </div>

      {visibleRooms.length > 0 ? (
        <div className={styles.grid}>
          {visibleRooms.map((room) => (
            <RoomCard key={room.id} room={room} />
          ))}
        </div>
      ) : (
        <EmptyState
          title="Подходящих комнат нет"
          description="Сбросьте фильтр, чтобы увидеть все доступные комнаты."
          action={
            <Button size="small" onClick={() => setFilter('all')}>
              Показать все
            </Button>
          }
        />
      )}
    </div>
  )
}