import { TETROMINOES, createEmptyGrid } from '../data/mockData'

import type { GridCoord, Tetromino, TetrominoType } from '@tetris-battle/ui-library'

export const BOARD_ROWS = 20
export const BOARD_COLS = 10
export const GHOST_CELL_CODE = 8
export const GARBAGE_CELL_CODE = 9

export type RotationIndex = 0 | 1 | 2 | 3

export interface ActivePiece {
  type: TetrominoType
  rotation: RotationIndex
  row: number
  col: number
}

export interface PendingGarbageWave {
  count: number
  holeCol: number
}

export interface TetrisGameState {
  board: number[][]
  activePiece: ActivePiece | null
  nextPiece: TetrominoType
  holdPiece: TetrominoType | null
  canHold: boolean
  bag: TetrominoType[]
  rngState: number
  score: number
  lines: number
  level: number
  initialLevel: number
  combo: number
  backToBack: boolean
  pendingGarbage: PendingGarbageWave[]
  sentGarbageTotal: number
  lastAttackSent: number
  lastCancelledGarbage: number
  lastLinesCleared: number
  status: 'idle' | 'playing' | 'paused' | 'gameover'
  startedAt: number
}

const ALL_PIECE_TYPES: TetrominoType[] = ['I', 'O', 'T', 'S', 'Z', 'J', 'L']

const PIECE_COLOR_CODES: Record<TetrominoType, number> = {
  I: 1,
  O: 2,
  T: 3,
  S: 4,
  Z: 5,
  J: 6,
  L: 7,
}

const PIECE_SHAPES: Record<TetrominoType, Record<RotationIndex, GridCoord[]>> = {
  I: {
    0: [{ row: 1, col: 0 }, { row: 1, col: 1 }, { row: 1, col: 2 }, { row: 1, col: 3 }],
    1: [{ row: 0, col: 2 }, { row: 1, col: 2 }, { row: 2, col: 2 }, { row: 3, col: 2 }],
    2: [{ row: 2, col: 0 }, { row: 2, col: 1 }, { row: 2, col: 2 }, { row: 2, col: 3 }],
    3: [{ row: 0, col: 1 }, { row: 1, col: 1 }, { row: 2, col: 1 }, { row: 3, col: 1 }],
  },
  O: {
    0: [{ row: 0, col: 1 }, { row: 0, col: 2 }, { row: 1, col: 1 }, { row: 1, col: 2 }],
    1: [{ row: 0, col: 1 }, { row: 0, col: 2 }, { row: 1, col: 1 }, { row: 1, col: 2 }],
    2: [{ row: 0, col: 1 }, { row: 0, col: 2 }, { row: 1, col: 1 }, { row: 1, col: 2 }],
    3: [{ row: 0, col: 1 }, { row: 0, col: 2 }, { row: 1, col: 1 }, { row: 1, col: 2 }],
  },
  T: {
    0: [{ row: 0, col: 1 }, { row: 1, col: 0 }, { row: 1, col: 1 }, { row: 1, col: 2 }],
    1: [{ row: 0, col: 1 }, { row: 1, col: 1 }, { row: 1, col: 2 }, { row: 2, col: 1 }],
    2: [{ row: 1, col: 0 }, { row: 1, col: 1 }, { row: 1, col: 2 }, { row: 2, col: 1 }],
    3: [{ row: 0, col: 1 }, { row: 1, col: 0 }, { row: 1, col: 1 }, { row: 2, col: 1 }],
  },
  S: {
    0: [{ row: 0, col: 1 }, { row: 0, col: 2 }, { row: 1, col: 0 }, { row: 1, col: 1 }],
    1: [{ row: 0, col: 1 }, { row: 1, col: 1 }, { row: 1, col: 2 }, { row: 2, col: 2 }],
    2: [{ row: 1, col: 1 }, { row: 1, col: 2 }, { row: 2, col: 0 }, { row: 2, col: 1 }],
    3: [{ row: 0, col: 0 }, { row: 1, col: 0 }, { row: 1, col: 1 }, { row: 2, col: 1 }],
  },
  Z: {
    0: [{ row: 0, col: 0 }, { row: 0, col: 1 }, { row: 1, col: 1 }, { row: 1, col: 2 }],
    1: [{ row: 0, col: 2 }, { row: 1, col: 1 }, { row: 1, col: 2 }, { row: 2, col: 1 }],
    2: [{ row: 1, col: 0 }, { row: 1, col: 1 }, { row: 2, col: 1 }, { row: 2, col: 2 }],
    3: [{ row: 0, col: 1 }, { row: 1, col: 0 }, { row: 1, col: 1 }, { row: 2, col: 0 }],
  },
  J: {
    0: [{ row: 0, col: 0 }, { row: 1, col: 0 }, { row: 1, col: 1 }, { row: 1, col: 2 }],
    1: [{ row: 0, col: 1 }, { row: 0, col: 2 }, { row: 1, col: 1 }, { row: 2, col: 1 }],
    2: [{ row: 1, col: 0 }, { row: 1, col: 1 }, { row: 1, col: 2 }, { row: 2, col: 2 }],
    3: [{ row: 0, col: 1 }, { row: 1, col: 1 }, { row: 2, col: 0 }, { row: 2, col: 1 }],
  },
  L: {
    0: [{ row: 0, col: 2 }, { row: 1, col: 0 }, { row: 1, col: 1 }, { row: 1, col: 2 }],
    1: [{ row: 0, col: 1 }, { row: 1, col: 1 }, { row: 2, col: 1 }, { row: 2, col: 2 }],
    2: [{ row: 1, col: 0 }, { row: 1, col: 1 }, { row: 1, col: 2 }, { row: 2, col: 0 }],
    3: [{ row: 0, col: 0 }, { row: 0, col: 1 }, { row: 1, col: 1 }, { row: 2, col: 1 }],
  },
}

const SRS_WALL_KICKS: GridCoord[] = [
  { row: 0, col: 0 },
  { row: 0, col: -1 },
  { row: 0, col: 1 },
  { row: -1, col: 0 },
  { row: 0, col: -2 },
  { row: 0, col: 2 },
  { row: 1, col: 0 },
]

export const stepMulberry32 = (
  seed: number,
): { value: number; nextSeed: number } => {
  const nextSeed = (seed + 0x6d2b79f5) | 0
  let t = Math.imul(nextSeed ^ (nextSeed >>> 15), 1 | nextSeed)

  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t

  const value = ((t ^ (t >>> 14)) >>> 0) / 4294967296

  return { value, nextSeed }
}

export const generateSevenBag = (
  seed: number,
): { bag: TetrominoType[]; nextSeed: number } => {
  const bag = [...ALL_PIECE_TYPES]
  let currentSeed = seed

  for (let i = bag.length - 1; i > 0; i -= 1) {
    const step = stepMulberry32(currentSeed)

    currentSeed = step.nextSeed

    const swapIndex = Math.floor(step.value * (i + 1))
    const temp = bag[i]

    bag[i] = bag[swapIndex]
    bag[swapIndex] = temp
  }

  return { bag, nextSeed: currentSeed }
}

const drawFromQueue = (
  bag: TetrominoType[],
  rngState: number,
): { piece: TetrominoType; nextBag: TetrominoType[]; nextRng: number } => {
  if (bag.length > 0) {
    const [piece, ...rest] = bag

    if (rest.length > 0) {
      return { piece, nextBag: rest, nextRng: rngState }
    }

    const refilled = generateSevenBag(rngState)

    return { piece, nextBag: refilled.bag, nextRng: refilled.nextSeed }
  }

  const generated = generateSevenBag(rngState)
  const [piece, ...rest] = generated.bag

  return { piece, nextBag: rest, nextRng: generated.nextSeed }
}

export const getTetrominoByType = (type: TetrominoType): Tetromino =>
  TETROMINOES.find((item) => item.type === type) ?? TETROMINOES[0]

export const getPieceCells = (piece: ActivePiece): GridCoord[] =>
  PIECE_SHAPES[piece.type][piece.rotation].map((offset) => ({
    row: piece.row + offset.row,
    col: piece.col + offset.col,
  }))

export const canPlacePiece = (
  board: number[][],
  piece: ActivePiece,
): boolean => {
  const cells = getPieceCells(piece)

  return cells.every(({ row, col }) => {
    if (col < 0 || col >= BOARD_COLS || row >= BOARD_ROWS) {
      return false
    }

    if (row < 0) {
      return true
    }

    return (board[row]?.[col] ?? 0) === 0
  })
}

const createSpawnPiece = (type: TetrominoType): ActivePiece => ({
  type,
  rotation: 0,
  row: 0,
  col: 3,
})

export const calculateLineScore = (
  linesCleared: number,
  level: number,
  isBackToBack: boolean,
): number => {
  const baseTable: Record<number, number> = {
    1: 100,
    2: 300,
    3: 500,
    4: 800,
  }
  const base = (baseTable[linesCleared] ?? 0) * level

  if (linesCleared === 4 && isBackToBack) {
    return Math.round(base * 1.5)
  }

  return base
}

export const calculateGarbageAttack = (
  linesCleared: number,
  combo: number,
  isBackToBack: boolean,
): number => {
  if (linesCleared <= 0) {
    return 0
  }

  const baseGarbage: Record<number, number> = {
    1: 0,
    2: 1,
    3: 2,
    4: 4,
  }
  let total = baseGarbage[linesCleared] ?? 0

  if (linesCleared === 4 && isBackToBack) {
    total += 1
  }

  if (combo >= 1) {
    total += Math.min(4, Math.floor((combo + 1) / 2))
  }

  return total
}

export const cancelIncomingGarbage = (
  pending: PendingGarbageWave[],
  attackPower: number,
): {
  remainingGarbage: PendingGarbageWave[]
  netAttack: number
  cancelled: number
} => {
  let remainingAttack = attackPower
  let cancelled = 0
  const remainingGarbage: PendingGarbageWave[] = []

  for (const wave of pending) {
    if (remainingAttack <= 0) {
      remainingGarbage.push({ ...wave })
    } else if (remainingAttack >= wave.count) {
      remainingAttack -= wave.count
      cancelled += wave.count
    } else {
      cancelled += remainingAttack
      remainingGarbage.push({
        count: wave.count - remainingAttack,
        holeCol: wave.holeCol,
      })
      remainingAttack = 0
    }
  }

  return {
    remainingGarbage,
    netAttack: remainingAttack,
    cancelled,
  }
}

export const injectGarbageRows = (
  board: number[][],
  pending: PendingGarbageWave[],
  maxRows = 8,
): {
  nextBoard: number[][]
  leftoverGarbage: PendingGarbageWave[]
  overflowed: boolean
} => {
  if (pending.length === 0) {
    return { nextBoard: board, leftoverGarbage: [], overflowed: false }
  }

  const addedRows: number[][] = []
  const leftoverGarbage: PendingGarbageWave[] = []
  let budget = maxRows

  for (const wave of pending) {
    if (budget <= 0) {
      leftoverGarbage.push({ ...wave })
    } else {
      const toInject = Math.min(budget, wave.count)
      const safeHole = ((wave.holeCol % BOARD_COLS) + BOARD_COLS) % BOARD_COLS

      for (let i = 0; i < toInject; i += 1) {
        const garbageRow = Array.from({ length: BOARD_COLS }, (_, colIdx) =>
          colIdx === safeHole ? 0 : GARBAGE_CELL_CODE,
        )

        addedRows.push(garbageRow)
      }

      budget -= toInject

      if (wave.count > toInject) {
        leftoverGarbage.push({
          count: wave.count - toInject,
          holeCol: wave.holeCol,
        })
      }
    }
  }

  const overflowed = board
    .slice(0, addedRows.length)
    .some((row) => row.some((cell) => cell > 0))
  const shifted = [...board.slice(addedRows.length), ...addedRows]

  return {
    nextBoard: shifted,
    leftoverGarbage,
    overflowed,
  }
}

export const getPendingGarbageCount = (state: TetrisGameState): number =>
  state.pendingGarbage.reduce((sum, wave) => sum + wave.count, 0)

export const createInitialGameState = (
  seed = 282026,
  initialLevel = 1,
): TetrisGameState => {
  const initialBag = generateSevenBag(seed)
  const firstDraw = drawFromQueue(initialBag.bag, initialBag.nextSeed)
  const secondDraw = drawFromQueue(firstDraw.nextBag, firstDraw.nextRng)

  return {
    board: createEmptyGrid(BOARD_ROWS, BOARD_COLS),
    activePiece: null,
    nextPiece: secondDraw.piece,
    holdPiece: null,
    canHold: true,
    bag: secondDraw.nextBag,
    rngState: secondDraw.nextRng,
    score: 0,
    lines: 0,
    level: Math.max(1, initialLevel),
    initialLevel: Math.max(1, initialLevel),
    combo: -1,
    backToBack: false,
    pendingGarbage: [],
    sentGarbageTotal: 0,
    lastAttackSent: 0,
    lastCancelledGarbage: 0,
    lastLinesCleared: 0,
    status: 'idle',
    startedAt: 0,
  }
}

export const startGame = (
  seed = Date.now(),
  initialLevel = 1,
  nowMs = Date.now(),
): TetrisGameState => {
  const initialBag = generateSevenBag(seed)
  const firstDraw = drawFromQueue(initialBag.bag, initialBag.nextSeed)
  const secondDraw = drawFromQueue(firstDraw.nextBag, firstDraw.nextRng)
  const emptyBoard = createEmptyGrid(BOARD_ROWS, BOARD_COLS)
  const firstActive = createSpawnPiece(firstDraw.piece)

  return {
    board: emptyBoard,
    activePiece: firstActive,
    nextPiece: secondDraw.piece,
    holdPiece: null,
    canHold: true,
    bag: secondDraw.nextBag,
    rngState: secondDraw.nextRng,
    score: 0,
    lines: 0,
    level: Math.max(1, initialLevel),
    initialLevel: Math.max(1, initialLevel),
    combo: -1,
    backToBack: false,
    pendingGarbage: [],
    sentGarbageTotal: 0,
    lastAttackSent: 0,
    lastCancelledGarbage: 0,
    lastLinesCleared: 0,
    status: 'playing',
    startedAt: nowMs,
  }
}

const lockActivePiece = (
  state: TetrisGameState,
  bonusPoints = 0,
): TetrisGameState => {
  if (!state.activePiece) {
    return state
  }

  const nextBoard = state.board.map((row) => [...row])
  const colorCode = PIECE_COLOR_CODES[state.activePiece.type]

  for (const { row, col } of getPieceCells(state.activePiece)) {
    if (row >= 0 && row < BOARD_ROWS && col >= 0 && col < BOARD_COLS) {
      nextBoard[row][col] = colorCode
    }
  }

  const remainingRows = nextBoard.filter((row) =>
    row.some((cell) => cell === 0),
  )
  const linesCleared = BOARD_ROWS - remainingRows.length
  const emptyTop = Array.from({ length: linesCleared }, () =>
    Array.from({ length: BOARD_COLS }, () => 0),
  )
  let workingBoard = [...emptyTop, ...remainingRows]

  const nextCombo = linesCleared > 0 ? state.combo + 1 : -1
  const isB2B = linesCleared === 4 && state.backToBack
  const nextBackToBack =
    linesCleared === 4 ? true : linesCleared > 0 ? false : state.backToBack

  const lineScore =
    linesCleared > 0
      ? calculateLineScore(linesCleared, state.level, isB2B)
      : 0
  const rawAttack = calculateGarbageAttack(linesCleared, nextCombo, isB2B)

  let nextPending = state.pendingGarbage
  let netAttack = 0
  let cancelled = 0
  let garbageOverflow = false

  if (linesCleared > 0) {
    const cancelRes = cancelIncomingGarbage(state.pendingGarbage, rawAttack)

    nextPending = cancelRes.remainingGarbage
    netAttack = cancelRes.netAttack
    cancelled = cancelRes.cancelled
  } else if (state.pendingGarbage.length > 0) {
    const injected = injectGarbageRows(workingBoard, state.pendingGarbage)

    workingBoard = injected.nextBoard
    nextPending = injected.leftoverGarbage
    garbageOverflow = injected.overflowed
  }

  const totalLines = state.lines + linesCleared
  const nextLevel = Math.max(
    state.initialLevel,
    state.initialLevel + Math.floor(totalLines / 10),
  )
  const draw = drawFromQueue(state.bag, state.rngState)
  const spawned = createSpawnPiece(state.nextPiece)
  const canSpawn = !garbageOverflow && canPlacePiece(workingBoard, spawned)

  return {
    ...state,
    board: workingBoard,
    activePiece: canSpawn ? spawned : null,
    nextPiece: draw.piece,
    bag: draw.nextBag,
    rngState: draw.nextRng,
    canHold: true,
    score: state.score + lineScore + bonusPoints,
    lines: totalLines,
    level: nextLevel,
    combo: nextCombo,
    backToBack: nextBackToBack,
    pendingGarbage: nextPending,
    sentGarbageTotal: state.sentGarbageTotal + netAttack,
    lastAttackSent: netAttack,
    lastCancelledGarbage: cancelled,
    lastLinesCleared: linesCleared,
    status: canSpawn ? 'playing' : 'gameover',
  }
}

export const moveHorizontal = (
  state: TetrisGameState,
  deltaCol: -1 | 1,
): TetrisGameState => {
  if (state.status !== 'playing' || !state.activePiece) {
    return state
  }

  const candidate: ActivePiece = {
    ...state.activePiece,
    col: state.activePiece.col + deltaCol,
  }

  if (!canPlacePiece(state.board, candidate)) {
    return state
  }

  return {
    ...state,
    activePiece: candidate,
    lastAttackSent: 0,
    lastCancelledGarbage: 0,
    lastLinesCleared: 0,
  }
}

export const rotatePiece = (
  state: TetrisGameState,
  direction: 1 | -1 = 1,
): TetrisGameState => {
  if (state.status !== 'playing' || !state.activePiece) {
    return state
  }

  const nextRotation = (((state.activePiece.rotation + direction) % 4) +
    4) %
    4 as RotationIndex

  for (const kick of SRS_WALL_KICKS) {
    const candidate: ActivePiece = {
      ...state.activePiece,
      rotation: nextRotation,
      row: state.activePiece.row + kick.row,
      col: state.activePiece.col + kick.col,
    }

    if (canPlacePiece(state.board, candidate)) {
      return {
        ...state,
        activePiece: candidate,
        lastAttackSent: 0,
        lastCancelledGarbage: 0,
        lastLinesCleared: 0,
      }
    }
  }

  return state
}

export const tickGravity = (state: TetrisGameState): TetrisGameState => {
  if (state.status !== 'playing' || !state.activePiece) {
    return state
  }

  const candidate: ActivePiece = {
    ...state.activePiece,
    row: state.activePiece.row + 1,
  }

  if (canPlacePiece(state.board, candidate)) {
    return {
      ...state,
      activePiece: candidate,
      lastAttackSent: 0,
      lastCancelledGarbage: 0,
      lastLinesCleared: 0,
    }
  }

  return lockActivePiece(state, 0)
}

export const softDrop = (state: TetrisGameState): TetrisGameState => {
  if (state.status !== 'playing' || !state.activePiece) {
    return state
  }

  const candidate: ActivePiece = {
    ...state.activePiece,
    row: state.activePiece.row + 1,
  }

  if (canPlacePiece(state.board, candidate)) {
    return {
      ...state,
      activePiece: candidate,
      score: state.score + 1,
      lastAttackSent: 0,
      lastCancelledGarbage: 0,
      lastLinesCleared: 0,
    }
  }

  return lockActivePiece(state, 0)
}

export const computeDropTargetRow = (
  board: number[][],
  piece: ActivePiece,
): number => {
  let targetRow = piece.row

  while (
    canPlacePiece(board, {
      ...piece,
      row: targetRow + 1,
    })
  ) {
    targetRow += 1
  }

  return targetRow
}

export const hardDrop = (state: TetrisGameState): TetrisGameState => {
  if (state.status !== 'playing' || !state.activePiece) {
    return state
  }

  const targetRow = computeDropTargetRow(state.board, state.activePiece)
  const dropDistance = Math.max(0, targetRow - state.activePiece.row)
  const droppedState: TetrisGameState = {
    ...state,
    activePiece: {
      ...state.activePiece,
      row: targetRow,
    },
  }

  return lockActivePiece(droppedState, dropDistance * 2)
}

export const holdCurrentPiece = (state: TetrisGameState): TetrisGameState => {
  if (state.status !== 'playing' || !state.activePiece || !state.canHold) {
    return state
  }

  const currentType = state.activePiece.type

  if (state.holdPiece === null) {
    const draw = drawFromQueue(state.bag, state.rngState)
    const spawned = createSpawnPiece(state.nextPiece)

    return {
      ...state,
      activePiece: canPlacePiece(state.board, spawned) ? spawned : null,
      nextPiece: draw.piece,
      bag: draw.nextBag,
      rngState: draw.nextRng,
      holdPiece: currentType,
      canHold: false,
      lastAttackSent: 0,
      lastCancelledGarbage: 0,
      lastLinesCleared: 0,
      status: canPlacePiece(state.board, spawned) ? 'playing' : 'gameover',
    }
  }

  const swapped = createSpawnPiece(state.holdPiece)

  return {
    ...state,
    activePiece: canPlacePiece(state.board, swapped) ? swapped : null,
    holdPiece: currentType,
    canHold: false,
    lastAttackSent: 0,
    lastCancelledGarbage: 0,
    lastLinesCleared: 0,
    status: canPlacePiece(state.board, swapped) ? 'playing' : 'gameover',
  }
}

export const enqueueIncomingGarbage = (
  state: TetrisGameState,
  count: number,
  holeCol: number,
): TetrisGameState => {
  if (count <= 0 || state.status === 'gameover') {
    return state
  }

  return {
    ...state,
    pendingGarbage: [
      ...state.pendingGarbage,
      { count: Math.floor(count), holeCol },
    ],
  }
}

export const togglePause = (state: TetrisGameState): TetrisGameState => {
  if (state.status === 'playing') {
    return { ...state, status: 'paused' }
  }

  if (state.status === 'paused') {
    return { ...state, status: 'playing' }
  }

  return state
}

export const getTickIntervalMs = (
  level: number,
  preferredSpeed: 'normal' | 'fast' = 'normal',
): number => {
  const baseMs = Math.max(110, 820 - (Math.max(1, level) - 1) * 65)

  return preferredSpeed === 'fast'
    ? Math.max(85, Math.round(baseMs * 0.68))
    : baseMs
}

export const buildRenderGrid = (
  state: TetrisGameState,
  showGhostPiece = true,
): number[][] => {
  const grid = state.board.map((row) => [...row])

  if (!state.activePiece) {
    return grid
  }

  if (showGhostPiece && state.status === 'playing') {
    const ghostRow = computeDropTargetRow(state.board, state.activePiece)

    if (ghostRow > state.activePiece.row) {
      const ghostPiece: ActivePiece = {
        ...state.activePiece,
        row: ghostRow,
      }

      for (const { row, col } of getPieceCells(ghostPiece)) {
        if (
          row >= 0 &&
          row < BOARD_ROWS &&
          col >= 0 &&
          col < BOARD_COLS &&
          grid[row][col] === 0
        ) {
          grid[row][col] = GHOST_CELL_CODE
        }
      }
    }
  }

  const activeColor = PIECE_COLOR_CODES[state.activePiece.type]

  for (const { row, col } of getPieceCells(state.activePiece)) {
    if (row >= 0 && row < BOARD_ROWS && col >= 0 && col < BOARD_COLS) {
      grid[row][col] = activeColor
    }
  }

  return grid
}