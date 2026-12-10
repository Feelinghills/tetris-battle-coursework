import type { JSX } from 'react'

import { Card, NextTetromino, PageHeader } from '@tetris-battle/ui-library'

import styles from './RulesPage.module.css'
import { GARBAGE_RULES, SCORING_RULES, TETROMINOES } from '../../data/mockData'

export const RulesPage = (): JSX.Element => {
  return (
    <div className={styles.page}>
      <PageHeader
        title="Правила TetrisBattle"
        description="Механика классического Тетриса (Tetris Guideline, SRS, 7-bag), начисление очков и система штрафных мусорных линий в мультиплеере."
      />

      <Card
        title="Начисление очков"
        subtitle="Бонус зависит от числа строк, очищенных одним ходом, и множителя текущего уровня"
      >
        <div className={styles.rulesGrid}>
          {SCORING_RULES.map((rule) => (
            <div key={rule.lines} className={styles.ruleBox}>
              <div className={styles.ruleHeader}>
                <strong>{rule.name}</strong>
                <span className={styles.points}>+{rule.points} × ур.</span>
              </div>
              <p className={styles.ruleDesc}>{rule.description}</p>
            </div>
          ))}
        </div>
      </Card>

      <Card
        title="Механика мультиплеера: штрафные («мусорные») линии"
        subtitle="Правила атаки и контратаки (Garbage Cancelling) в сетевых дуэлях"
      >
        <div className={styles.rulesGrid}>
          {GARBAGE_RULES.map((rule) => (
            <div key={rule.action} className={styles.ruleBox}>
              <div className={styles.ruleHeader}>
                <strong>{rule.action}</strong>
                <span className={styles.penalty}>{rule.garbageLines}</span>
              </div>
              <p className={styles.ruleDesc}>{rule.description}</p>
            </div>
          ))}
        </div>
      </Card>

      <Card
        title="Классический набор фигур (7 тетрамино)"
        subtitle="Все фигуры генерируются алгоритмом 7-bag и отображаются компонентом NextTetromino"
      >
        <div className={styles.piecesGrid}>
          {TETROMINOES.map((piece) => (
            <NextTetromino
              key={piece.id}
              tetromino={piece}
              title={`Фигура ${piece.type}`}
            />
          ))}
        </div>
      </Card>
    </div>
  )
}