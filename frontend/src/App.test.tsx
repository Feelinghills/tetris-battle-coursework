import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'

import { submitScore } from './api/battleApi'
import App from './App'
import { AuthProvider } from './auth/AuthProvider'
import { AppRoutes } from './router/AppRoutes'

const renderAtRoute = (initialRoute: string): void => {
  render(
    <AuthProvider>
      <MemoryRouter initialEntries={[initialRoute]}>
        <AppRoutes />
      </MemoryRouter>
    </AuthProvider>,
  )
}

describe('TetrisBattle MVP routing, solo engine, rooms and leaderboard', () => {
  beforeEach(() => {
    window.sessionStorage.clear()
    window.localStorage.clear()
  })

  test('renders HomePage with ui-library preview components and garbage meter', () => {
    renderAtRoute('/')

    expect(
      screen.getByRole('heading', {
        name: 'TetrisBattle — Арена многопользовательского Тетриса',
      }),
    ).toBeInTheDocument()
    expect(
      screen.getByRole('heading', { name: 'Демо-стакан (10x12)' }),
    ).toBeInTheDocument()
    expect(
      screen.getByRole('meter', { name: 'Шкала входящих штрафов' }),
    ).toHaveAttribute('aria-valuenow', '3')
    expect(
      screen.getByRole('heading', { name: 'Следующая фигура' }),
    ).toBeInTheDocument()
  })

  test('completes main MVP solo use case: start, drop pieces, pause, finish and save record to leaderboard', async () => {
    const user = userEvent.setup()

    renderAtRoute('/play/solo')

    expect(
      screen.getByRole('heading', { name: 'Одиночная игра' }),
    ).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Начать игру' }))
    expect(screen.getByText('Идёт партия')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Поворот ↻' }))
    await user.click(screen.getByRole('button', { name: '← Влево' }))
    await user.click(screen.getByRole('button', { name: 'Вправо →' }))
    await user.click(screen.getByRole('button', { name: 'Карман (C)' }))
    await user.click(screen.getByRole('button', { name: 'Сброс (Пробел)' }))

    await user.click(screen.getByRole('button', { name: 'Пауза' }))
    expect(screen.getByText('Пауза')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Продолжить' }))

    await user.click(screen.getByRole('button', { name: 'Завершить партию' }))
    expect(
      screen.getByRole('heading', {
        name: 'Партия завершена — сохранение рекорда',
      }),
    ).toBeInTheDocument()

    await user.type(
      screen.getByLabelText('Имя для таблицы лидеров'),
      'A',
    )
    await user.click(screen.getByRole('button', { name: 'Сохранить рекорд' }))
    expect(screen.getByRole('alert')).toHaveTextContent(
      'Имя игрока должно содержать от 2 до 20 символов.',
    )

    await user.clear(screen.getByLabelText('Имя для таблицы лидеров'))
    await user.type(
      screen.getByLabelText('Имя для таблицы лидеров'),
      'Champion28',
    )
    await user.click(screen.getByRole('button', { name: 'Сохранить рекорд' }))

    expect(
      await screen.findByText(/Рекорд успешно сохранён!/),
    ).toBeInTheDocument()

    await user.click(
      screen.getByRole('button', { name: 'Перейти к таблице лидеров' }),
    )
    expect(
      screen.getByRole('heading', { name: 'Таблица лидеров' }),
    ).toBeInTheDocument()
    expect(
      await screen.findByRole('link', { name: 'Champion28' }),
    ).toBeInTheDocument()
  })

  test('creates a multiplayer room, runs duel and simulates incoming garbage lines', async () => {
    const user = userEvent.setup()

    renderAtRoute('/rooms')

    expect(
      screen.getByRole('heading', { name: 'Комнаты дуэлей' }),
    ).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Идёт матч' }))
    expect(
      screen.getByRole('heading', { name: 'Блиц-дуэль на скорость' }),
    ).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Все комнаты' }))

    await user.type(
      screen.getByPlaceholderText('Например: Турнир группы 6310'),
      'Арена со штрафами 28',
    )
    await user.type(
      screen.getByPlaceholderText('2–20 символов'),
      'DuelHost',
    )
    await user.click(screen.getByRole('button', { name: 'Создать и войти' }))

    expect(
      await screen.findByRole('heading', {
        name: 'Комната: Арена со штрафами 28',
      }),
    ).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Начать дуэль' }))
    await user.click(screen.getByRole('button', { name: '+2 штрафа (тест)' }))

    const meters = screen.getAllByRole('meter', {
      name: 'Шкала входящих штрафов',
    })

    expect(meters[0]).toHaveAttribute('aria-valuenow', '2')

    await user.click(screen.getByRole('button', { name: 'Сброс' }))
    expect(meters[0]).toHaveAttribute('aria-valuenow', '0')
  })

  test('renders App root with BrowserRouter', () => {
    render(<App />)

    expect(
      screen.getByRole('heading', {
        name: 'TetrisBattle — Арена многопользовательского Тетриса',
      }),
    ).toBeInTheDocument()
  })

  test('renders EmptyState for unknown roomId and unknown playerId', async () => {
    renderAtRoute('/rooms/missing-room')
    expect(
      await screen.findByRole('heading', {
        name: 'Такой комнаты не существует',
      }),
    ).toBeInTheDocument()

    renderAtRoute('/players/unknown-player')
    expect(
      await screen.findByRole('heading', { name: 'Игрок не найден' }),
    ).toBeInTheDocument()
  })

  test('opens LeaderboardPage, filters by mode and navigates to PlayerProfilePage', async () => {
    const user = userEvent.setup()

    renderAtRoute('/leaderboard')

    expect(
      screen.getByRole('heading', { name: 'Таблица лидеров' }),
    ).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Мультиплеер' }))
    await user.click(screen.getByRole('button', { name: 'Все режимы' }))

    await user.click(await screen.findByRole('link', { name: 'TetrisMaster' }))
    expect(
      await screen.findByRole('heading', {
        name: 'Профиль игрока: TetrisMaster',
      }),
    ).toBeInTheDocument()
  })

  test('renders RulesPage with 7 classic tetrominoes and garbage line rules', () => {
    renderAtRoute('/rules')

    expect(
      screen.getByRole('heading', { name: 'Правила TetrisBattle' }),
    ).toBeInTheDocument()
    expect(screen.getAllByText('Tetris (4 линии)').length).toBeGreaterThan(0)
    expect(
      screen.getByText('Гашение атак (Garbage Cancelling)'),
    ).toBeInTheDocument()
    expect(
      screen.getByRole('heading', { name: 'Фигура I' }),
    ).toBeInTheDocument()
  })

  test('redirects /profile to /login when unauthenticated and returns after login', async () => {
    const user = userEvent.setup()

    renderAtRoute('/profile')

    expect(
      screen.getByRole('heading', { name: 'Вход игрока' }),
    ).toBeInTheDocument()

    const mainArea = screen.getByRole('main')

    await user.type(within(mainArea).getByLabelText('Никнейм игрока'), 'A')
    await user.click(within(mainArea).getByRole('button', { name: 'Войти' }))
    expect(screen.getByRole('alert')).toHaveTextContent(
      'Никнейм должен содержать от 2 до 20 символов.',
    )

    await user.clear(within(mainArea).getByLabelText('Никнейм игрока'))
    await user.type(
      within(mainArea).getByLabelText('Никнейм игрока'),
      'Student28',
    )
    await user.click(within(mainArea).getByRole('button', { name: 'Войти' }))

    expect(
      screen.getByRole('heading', { name: 'Личный кабинет и настройки' }),
    ).toBeInTheDocument()
    expect(screen.getByText('Игрок: Student28')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Ускоренный' }))
    expect(screen.getByText('Текущий режим: Ускоренный')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Выключить' }))
    expect(screen.getByText('Статус: Выключена')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Завершить сессию' }))
    expect(
      screen.getByRole('heading', { name: 'Вход игрока' }),
    ).toBeInTheDocument()
  })

  test('renders NotFoundPage for unknown routes', () => {
    renderAtRoute('/non-existent-route')

    expect(
      screen.getByRole('heading', { name: '404 — Страница не найдена' }),
    ).toBeInTheDocument()
  })

  test('propagates HTTP 400 validation errors from submitScore instead of falling back to localStorage', async () => {
    const originalFetch = window.fetch

    window.fetch = jest.fn().mockResolvedValue({
      ok: false,
      status: 400,
      json: async () => ({ error: 'Никнейм должен содержать от 2 до 20 символов.' }),
    }) as unknown as typeof window.fetch

    try {
      await expect(
        submitScore({
          nickname: 'A',
          score: 500,
          linesCleared: 2,
          durationMs: 4000,
          mode: 'solo',
        }),
      ).rejects.toThrow('Никнейм должен содержать от 2 до 20 символов.')
    } finally {
      window.fetch = originalFetch
    }
  })
})