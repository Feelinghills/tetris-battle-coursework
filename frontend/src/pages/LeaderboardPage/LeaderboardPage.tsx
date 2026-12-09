import { useEffect, useState, type JSX } from 'react'

import {
  Button,
  Card,
  PageHeader,
  StatusBadge,
} from '@tetris-battle/ui-library'
import { useNavigate } from 'react-router-dom'

import styles from './LeaderboardPage.module.css'
import { fetchLeaderboard } from '../../api/battleApi'
import { LeaderboardTable } from '../../components/LeaderboardTable/LeaderboardTable'
import { MOCK_LEADERBOARD } from '../../data/mockData'

import type { GameMode, LeaderboardEntry } from '../../data/types'

type ModeFilter = 'all' | GameMode

const FILTER_TITLES: Record<ModeFilter, string> = {
  all: 'Все режимы',
  solo: 'Соло',
  multiplayer: 'Мультиплеер',
}

export const LeaderboardPage = (): JSX.Element => {
  const navigate = useNavigate()
  const [modeFilter, setModeFilter] = useState<ModeFilter>('all')
  const [entries, setEntries] = useState<LeaderboardEntry[]>(MOCK_LEADERBOARD)
  const [source, setSource] = useState<'online' | 'local'>('local')

  useEffect(() => {
    let active = true

    fetchLeaderboard(modeFilter).then((result) => {
      if (active) {
        setEntries(result.entries)
        setSource(result.source)
      }
    })

    return () => {
      active = false
    }
  }, [modeFilter])

  return (
    <div className={styles.page}>
      <PageHeader
        title="Таблица лидеров"
        description="Онлайн-рейтинг игроков TetrisBattle по лучшему счёту в одиночном режиме и сетевых дуэлях. Нажмите на никнейм игрока, чтобы открыть его профиль (/players/:playerId)."
        actions={
          <>
            <StatusBadge
              status={source === 'online' ? 'online' : 'waiting'}
              label={
                source === 'online' ? 'Онлайн REST API' : 'Локальный кэш'
              }
            />
            <Button size="small" onClick={() => navigate('/play/solo')}>
              Побей рекорд в соло
            </Button>
          </>
        }
      />

      <div className={styles.filters} role="group" aria-label="Фильтр рейтинга по режиму">
        {(['all', 'solo', 'multiplayer'] as ModeFilter[]).map((key) => (
          <Button
            key={key}
            size="small"
            variant={modeFilter === key ? 'primary' : 'secondary'}
            onClick={() => setModeFilter(key)}
          >
            {FILTER_TITLES[key]}
          </Button>
        ))}
      </div>

      <Card
        title="Общий рейтинг"
        subtitle="Результаты валидируются на сервере и автоматически ранжируются по убыванию рекорда"
      >
        <LeaderboardTable entries={entries} />
      </Card>
    </div>
  )
}