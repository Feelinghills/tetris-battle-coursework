import type { JSX } from 'react'

import styles from './TetrisWell.module.css'

import type { ColorPalette } from '../types'

const GHOST_VALUE = 8

const DEFAULT_COLORS: ColorPalette = {
  1: '#06b6d4',
  2: '#eab308',
  3: '#a855f7',
  4: '#22c55e',
  5: '#ef4444',
  6: '#3b82f6',
  7: '#f97316',
  9: '#64748b',
}

export interface TetrisWellProps {
  grid: number[][]
  rows?: number
  cols?: number
  colorMap?: ColorPalette
  title?: string
  pendingGarbage?: number
}

export const TetrisWell = ({
  grid,
  rows = 20,
  cols = 10,
  colorMap = DEFAULT_COLORS,
  title = 'Стакан тетриса',
  pendingGarbage,
}: TetrisWellProps): JSX.Element => {
  const cells = Array.from({ length: rows * cols }, (_, index) => {
    const row = Math.floor(index / cols)
    const col = index % cols
    const value = grid[row]?.[col] ?? 0
    const isGhost = value === GHOST_VALUE
    const isFilled = value > 0 && !isGhost
    const color = isFilled ? (colorMap[value] ?? '#64748b') : undefined

    return { row, col, value, isFilled, isGhost, color }
  })

  const colLabels = Array.from({ length: cols }, (_, index) =>
    String((index + 1) % 10),
  )
  const filledCount = cells.filter((c) => c.isFilled).length
  const clampedGarbage =
    pendingGarbage !== undefined
      ? Math.min(rows, Math.max(0, pendingGarbage))
      : 0
  const garbageHeightPercent =
    rows > 0 ? Math.round((clampedGarbage / rows) * 100) : 0

  return (
    <div className={styles.wrapper}>
      <div className={styles.header}>
        <h4 className={styles.title}>
          {title} ({cols}x{rows})
        </h4>
        <span className={styles.counter}>Занято клеток: {filledCount}</span>
      </div>

      <div className={styles.wellArea}>
        {pendingGarbage !== undefined && (
          <div
            className={styles.garbageMeter}
            role="meter"
            aria-label="Шкала входящих штрафов"
            aria-valuemin={0}
            aria-valuemax={rows}
            aria-valuenow={clampedGarbage}
            title={`Входящий штраф: ${pendingGarbage} лин.`}
          >
            <div
              className={styles.garbageFill}
              style={{ height: `${garbageHeightPercent}%` }}
            />
          </div>
        )}

        <div
          className={styles.grid}
          role="grid"
          aria-label={`Поле ${cols}x${rows}`}
          style={{
            gridTemplateColumns: `repeat(${cols}, 20px)`,
          }}
        >
          {cells.map(({ row, col, value, isFilled, isGhost, color }) => {
            const cellClass = isFilled
              ? `${styles.cell} ${styles.filled}`
              : isGhost
                ? `${styles.cell} ${styles.ghost}`
                : styles.cell

            return (
              <div
                key={`${row}-${col}`}
                role="gridcell"
                aria-label={`Ячейка ${row},${col}`}
                data-value={value}
                className={cellClass}
                style={color ? { backgroundColor: color } : undefined}
              />
            )
          })}
        </div>
      </div>

      <div
        className={styles.colNumbers}
        aria-label="Номера столбцов"
        style={{
          gridTemplateColumns: `repeat(${cols}, 20px)`,
        }}
      >
        {colLabels.map((label, colIndex) => (
          <span
            key={colIndex}
            className={styles.colLabel}
            aria-label={`Столбец ${colIndex + 1}`}
          >
            {label}
          </span>
        ))}
      </div>
    </div>
  )
}