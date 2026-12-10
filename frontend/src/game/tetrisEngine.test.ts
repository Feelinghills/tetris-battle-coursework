import {
  BOARD_COLS,
  BOARD_ROWS,
  GARBAGE_CELL_CODE,
  GHOST_CELL_CODE,
  buildRenderGrid,
  calculateGarbageAttack,
  calculateLineScore,
  cancelIncomingGarbage,
  createInitialGameState,
  enqueueIncomingGarbage,
  generateSevenBag,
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
  togglePause,
} from './tetrisEngine'
import { createEmptyGrid } from '../data/mockData'

describe('tetrisEngine core mechanics and multiplayer garbage system', () => {
  test('generates deterministic 7-bag permutations for identical seeds', () => {
    const first = generateSevenBag(123456)
    const second = generateSevenBag(123456)
    const different = generateSevenBag(999999)

    expect(first.bag).toEqual(second.bag)
    expect(new Set(first.bag).size).toBe(7)
    expect(first.bag).not.toEqual(different.bag)
    expect(getTetrominoByType('I').type).toBe('I')
  })

  test('starts game, moves horizontally, rotates with SRS wall kicks and toggles pause', () => {
    let state = createInitialGameState(42, 1)

    expect(state.status).toBe('idle')
    expect(moveHorizontal(state, -1)).toBe(state)
    expect(togglePause(state)).toBe(state)

    state = startGame(42, 1, 1000)
    expect(state.status).toBe('playing')
    expect(state.activePiece).not.toBeNull()

    for (let i = 0; i < 10; i += 1) {
      state = moveHorizontal(state, -1)
    }

    expect(state.activePiece?.col).toBeGreaterThanOrEqual(0)
    state = rotatePiece(state, 1)
    expect(state.activePiece?.rotation).toBe(1)

    for (let i = 0; i < 12; i += 1) {
      state = moveHorizontal(state, 1)
    }

    state = rotatePiece(state, -1)
    expect(state.activePiece?.rotation).toBe(0)

    const paused = togglePause(state)

    expect(paused.status).toBe('paused')
    expect(tickGravity(paused)).toBe(paused)
    expect(togglePause(paused).status).toBe('playing')
  })

  test('renders active piece and Ghost Piece projection in buildRenderGrid', () => {
    const state = startGame(777, 2, 1000)
    const gridWithGhost = buildRenderGrid(state, true)
    const gridWithoutGhost = buildRenderGrid(state, false)

    const hasGhost = gridWithGhost.some((row) =>
      row.some((cell) => cell === GHOST_CELL_CODE),
    )
    const hasNoGhost = gridWithoutGhost.every((row) =>
      row.every((cell) => cell !== GHOST_CELL_CODE),
    )

    expect(hasGhost).toBe(true)
    expect(hasNoGhost).toBe(true)
    expect(getTickIntervalMs(2, 'fast')).toBeLessThan(
      getTickIntervalMs(2, 'normal'),
    )
  })

  test('calculates line scores, garbage attacks and cancels incoming garbage waves', () => {
    expect(calculateLineScore(1, 2, false)).toBe(200)
    expect(calculateLineScore(4, 1, false)).toBe(800)
    expect(calculateLineScore(4, 1, true)).toBe(1200)

    expect(calculateGarbageAttack(0, 0, false)).toBe(0)
    expect(calculateGarbageAttack(1, 0, false)).toBe(0)
    expect(calculateGarbageAttack(2, 0, false)).toBe(1)
    expect(calculateGarbageAttack(3, 0, false)).toBe(2)
    expect(calculateGarbageAttack(4, 0, false)).toBe(4)
    expect(calculateGarbageAttack(4, 2, true)).toBe(6)

    const cancelResult = cancelIncomingGarbage(
      [
        { count: 2, holeCol: 3 },
        { count: 3, holeCol: 7 },
      ],
      4,
    )

    expect(cancelResult.cancelled).toBe(4)
    expect(cancelResult.netAttack).toBe(0)
    expect(cancelResult.remainingGarbage).toEqual([{ count: 1, holeCol: 7 }])

    const counterAttack = cancelIncomingGarbage([{ count: 2, holeCol: 1 }], 5)

    expect(counterAttack.cancelled).toBe(2)
    expect(counterAttack.netAttack).toBe(3)
    expect(counterAttack.remainingGarbage).toHaveLength(0)
  })

  test('clears 4 lines (Tetris), cancels pending garbage and sends excess attack', () => {
    let state = startGame(500, 1, 1000)
    const customBoard = createEmptyGrid(BOARD_ROWS, BOARD_COLS)

    for (let r = BOARD_ROWS - 4; r < BOARD_ROWS; r += 1) {
      for (let c = 0; c < BOARD_COLS - 1; c += 1) {
        customBoard[r][c] = 2
      }
    }

    state = {
      ...state,
      board: customBoard,
      activePiece: {
        type: 'I',
        rotation: 1,
        row: 0,
        col: 7,
      },
    }
    state = enqueueIncomingGarbage(state, 2, 4)
    expect(getPendingGarbageCount(state)).toBe(2)

    state = hardDrop(state)

    expect(state.lastLinesCleared).toBe(4)
    expect(state.lastCancelledGarbage).toBe(2)
    expect(state.lastAttackSent).toBe(2)
    expect(state.sentGarbageTotal).toBe(2)
    expect(getPendingGarbageCount(state)).toBe(0)
    expect(state.backToBack).toBe(true)
  })

  test('injects pending garbage rows with hole when locking without clearing a line', () => {
    let state = startGame(888, 1, 1000)

    state = enqueueIncomingGarbage(state, 3, 5)
    state = softDrop(state)
    state = hardDrop(state)

    expect(state.lastLinesCleared).toBe(0)
    expect(getPendingGarbageCount(state)).toBe(0)

    const bottomRow = state.board[BOARD_ROWS - 1]

    expect(bottomRow[5]).toBe(0)
    expect(
      bottomRow.filter((cell) => cell === GARBAGE_CELL_CODE),
    ).toHaveLength(BOARD_COLS - 1)

    const capped = injectGarbageRows(
      createEmptyGrid(BOARD_ROWS, BOARD_COLS),
      [{ count: 10, holeCol: 2 }],
      8,
    )

    expect(capped.leftoverGarbage).toEqual([{ count: 2, holeCol: 2 }])
  })

  test('supports hold piece swap once per drop and detects top-out gameover', () => {
    let state = startGame(321, 1, 1000)
    const firstType = state.activePiece?.type

    state = holdCurrentPiece(state)
    expect(state.holdPiece).toBe(firstType)
    expect(state.canHold).toBe(false)

    const blockedHold = holdCurrentPiece(state)

    expect(blockedHold).toBe(state)

    state = hardDrop(state)
    expect(state.canHold).toBe(true)

    state = holdCurrentPiece(state)
    expect(state.activePiece?.type).toBe(firstType)

    const blockedBoard = Array.from({ length: BOARD_ROWS }, () =>
      Array.from({ length: BOARD_COLS }, (_, colIdx) => (colIdx === 9 ? 0 : 1)),
    )

    state = {
      ...state,
      board: blockedBoard,
      activePiece: {
        type: 'O',
        rotation: 0,
        row: 18,
        col: 4,
      },
    }
    expect(rotatePiece(state, 1)).toBe(state)
    state = tickGravity(state)
    expect(state.status).toBe('gameover')
    expect(enqueueIncomingGarbage(state, 2, 1)).toBe(state)
    expect(softDrop(state)).toBe(state)
    expect(hardDrop(state)).toBe(state)
    expect(rotatePiece(state, 1)).toBe(state)
    expect(injectGarbageRows(blockedBoard, [])).toEqual({
      nextBoard: blockedBoard,
      leftoverGarbage: [],
      overflowed: false,
    })
    expect(buildRenderGrid(state, true)).toHaveLength(BOARD_ROWS)
  })

  test('triggers gameover when incoming garbage pushes occupied top cells out of bounds', () => {
    const highBoard = createEmptyGrid(BOARD_ROWS, BOARD_COLS)

    highBoard[0][0] = 2

    let state = startGame(404, 1, 1000)

    state = {
      ...state,
      board: highBoard,
      activePiece: {
        type: 'O',
        rotation: 0,
        row: 18,
        col: 7,
      },
    }
    state = enqueueIncomingGarbage(state, 2, 5)
    state = hardDrop(state)

    expect(state.status).toBe('gameover')
    expect(state.activePiece).toBeNull()
  })

  test('draws through multiple 7-bags seamlessly over 16 consecutive drops', () => {
    let state = startGame(13579, 1, 1000)

    for (let i = 0; i < 16; i += 1) {
      if (state.status === 'playing') {
        state = {
          ...state,
          board: createEmptyGrid(BOARD_ROWS, BOARD_COLS),
        }
        state = hardDrop(state)
      }
    }

    expect(state.status).toBe('playing')
    expect(state.score).toBeGreaterThan(0)
  })
})