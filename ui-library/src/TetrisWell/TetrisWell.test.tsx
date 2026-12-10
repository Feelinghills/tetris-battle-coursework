import { render, screen, within } from '@testing-library/react'

import { TetrisWell } from './TetrisWell'

const SAMPLE_GRID: number[][] = [
  [0, 1, 8],
  [2, 9, 99],
]

describe('TetrisWell', () => {
  test('renders default 20x10 grid and column numbers 1..9, 0', () => {
    render(<TetrisWell grid={[]} />)

    expect(
      screen.getByRole('heading', { name: 'Стакан тетриса (10x20)' }),
    ).toBeInTheDocument()
    expect(screen.getByText('Занято клеток: 0')).toBeInTheDocument()
    expect(screen.getAllByRole('gridcell')).toHaveLength(200)

    const colBar = screen.getByLabelText('Номера столбцов')

    expect(within(colBar).getByLabelText('Столбец 1')).toHaveTextContent('1')
    expect(within(colBar).getByLabelText('Столбец 10')).toHaveTextContent('0')
  })

  test('renders custom dimensions, ghost cells, garbage cells and pendingGarbage meter', () => {
    render(
      <TetrisWell
        grid={SAMPLE_GRID}
        rows={2}
        cols={3}
        title="Игровое поле"
        pendingGarbage={1}
      />,
    )

    expect(
      screen.getByRole('heading', { name: 'Игровое поле (3x2)' }),
    ).toBeInTheDocument()
    expect(screen.getByText('Занято клеток: 4')).toBeInTheDocument()
    expect(screen.getAllByRole('gridcell')).toHaveLength(6)

    expect(screen.getByRole('gridcell', { name: 'Ячейка 0,1' })).toHaveStyle({
      backgroundColor: '#06b6d4',
    })
    expect(screen.getByRole('gridcell', { name: 'Ячейка 0,2' })).toHaveAttribute(
      'data-value',
      '8',
    )
    expect(screen.getByRole('gridcell', { name: 'Ячейка 1,0' })).toHaveStyle({
      backgroundColor: '#eab308',
    })
    expect(screen.getByRole('gridcell', { name: 'Ячейка 1,1' })).toHaveStyle({
      backgroundColor: '#64748b',
    })
    expect(screen.getByRole('gridcell', { name: 'Ячейка 1,2' })).toHaveStyle({
      backgroundColor: '#64748b',
    })
    expect(
      screen.getByRole('meter', { name: 'Шкала входящих штрафов' }),
    ).toHaveAttribute('aria-valuenow', '1')
  })

  test('applies custom colorMap and handles zero rows edge case', () => {
    const { rerender } = render(
      <TetrisWell
        grid={[[1]]}
        rows={1}
        cols={1}
        colorMap={{ 1: '#123456' }}
      />,
    )

    expect(screen.getByRole('gridcell', { name: 'Ячейка 0,0' })).toHaveStyle({
      backgroundColor: '#123456',
    })

    rerender(
      <TetrisWell
        grid={[]}
        rows={0}
        cols={1}
        pendingGarbage={3}
      />,
    )

    expect(
      screen.getByRole('meter', { name: 'Шкала входящих штрафов' }),
    ).toHaveAttribute('aria-valuenow', '0')
  })
})