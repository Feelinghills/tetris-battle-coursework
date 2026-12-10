import { useEffect, useState, type JSX } from 'react'

import {
  Button,
  Card,
  EmptyState,
  PageHeader,
  StatCard,
  StatusBadge,
} from '@tetris-battle/ui-library'
import { useNavigate, useParams } from 'react-router-dom'

import styles from './PlayerProfilePage.module.css'
import { fetchPlayerProfile } from '../../api/battleApi'
import { MOCK_PLAYERS } from '../../data/mockData'

import type { PlayerProfile } from '../../data/types'

export const PlayerProfilePage = (): JSX.Element => {
  const { playerId } = useParams<{ playerId: string }>()
  const navigate = useNavigate()
  const [profile, setProfile] = useState<PlayerProfile | null>(() =>
    playerId ? (MOCK_PLAYERS[playerId] ?? null) : null,
  )
  const [loadedId, setLoadedId] = useState<string | undefined>(() =>
    playerId && MOCK_PLAYERS[playerId] ? playerId : undefined,
  )

  useEffect(() => {
    let active = true

    if (!playerId) {
      return () => {
        active = false
      }
    }

    fetchPlayerProfile(playerId).then((fetched) => {
      if (active) {
        setProfile(fetched)
        setLoadedId(playerId)
      }
    })

    return () => {
      active = false
    }
  }, [playerId])

  const isLoading = Boolean(playerId) && loadedId !== playerId
  const effectiveProfile =
    loadedId === playerId
      ? profile
      : playerId
        ? (MOCK_PLAYERS[playerId] ?? null)
        : null

  if (isLoading && !effectiveProfile) {
    return (
      <div className={styles.page}>
        <PageHeader
          title="Загрузка профиля..."
          description={`Получение статистики игрока ${playerId ?? ''}`}
        />
      </div>
    )
  }

  if (!effectiveProfile) {
    return (
      <div className={styles.page}>
        <PageHeader
          title="Профиль не найден"
          description={`Идентификатор игрока: ${playerId ?? 'не указан'}`}
        />
        <EmptyState
          title="Игрок не найден"
          description="Проверьте ссылку или выберите игрока из таблицы лидеров."
          action={
            <Button onClick={() => navigate('/leaderboard')}>
              Перейти к таблице лидеров
            </Button>
          }
        />
      </div>
    )
  }

  return (
    <div className={styles.page}>
      <PageHeader
        title={`Профиль игрока: ${effectiveProfile.nickname}`}
        description={`${effectiveProfile.rankTitle} • Любимая фигура: ${effectiveProfile.favoritePiece}`}
        actions={
          <>
            <StatusBadge status={effectiveProfile.status} />
            <Button
              size="small"
              variant="secondary"
              onClick={() => navigate('/leaderboard')}
            >
              К рейтингу
            </Button>
          </>
        }
      />

      <section className={styles.statsGrid} aria-label="Статистика игрока">
        <StatCard label="Лучший счёт" value={effectiveProfile.bestScore} />
        <StatCard
          label="Побед"
          value={effectiveProfile.wins}
          hint={`из ${effectiveProfile.totalGames} игр`}
        />
        <StatCard label="Всего линий" value={effectiveProfile.totalLines} />
      </section>

      <Card
        title="История последних матчей"
        subtitle="Журнал завершённых одиночных партий и сетевых дуэлей"
      >
        <ul className={styles.historyList}>
          {effectiveProfile.recentMatches.map((match) => (
            <li key={match.id} className={styles.historyItem}>
              <div>
                <strong>{match.result}</strong> — против: {match.opponent}
              </div>
              <div className={styles.meta}>
                <span>Счёт: {match.score}</span>
                <span>Линии: {match.lines}</span>
                <span>{match.playedAt}</span>
              </div>
            </li>
          ))}
        </ul>
      </Card>
    </div>
  )
}