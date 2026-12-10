# Архитектура курсового проекта «TetrisBattle»

Документ описывает архитектуру веб-приложения **TetrisBattle** (многопользовательский Тетрис со штрафными линиями и онлайн-таблицей лидеров, вариант 28): структуру проектов, используемые библиотеки с версиями, состав компонентов и модулей, сетевой протокол WebSocket/REST, структуру маршрутизации и способ подключения библиотеки общих компонентов.

---

## 1. Общее описание и структура репозитория

Курсовой проект состоит из **трёх самостоятельных TypeScript-проектов** с поддержкой ES-модулей (`"type": "module"`):

1. **`ui-library`** (`@tetris-battle/ui-library`) — переиспользуемая библиотека общих UI-компонентов (включая стакан `TetrisWell` с подсветкой проекции Ghost Piece и вертикальной шкалой входящих штрафов `pendingGarbage`, а также превью фигуры `NextTetromino`).
2. **`backend`** (`tetris-battle-backend`) — сервер реального времени на Node.js + WebSocket (`ws`) и HTTP REST API с JSON-персистентностью для управления комнатами дуэлей, синхронизации общего `seed` генератора 7-bag, маршрутизации штрафных («мусорных») линий и хранения онлайн-таблицы лидеров с античит-валидацией.
3. **`frontend`** (`tetris-battle-frontend`) — основное клиентское SPA-приложение на React + TypeScript + Vite с детерминированным движком Тетриса (SRS, 7-bag, Hold, Ghost Piece, Garbage Cancelling), WebSocket-синхронизацией и клиентской маршрутизацией.

```text
tetris-battle-coursework/
├── .gitignore
├── README.md                                  # Описание MVP, порядок запуска и скриншоты сценариев
├── architecture.md                            # Архитектурная спецификация (этот файл)
├── mvp.md                                     # Функциональные сценарии и критерии приёмки MVP
├── docs/
│   ├── diagrams/                              # Архитектурные диаграммы и схемы протокола
│   └── screenshots/                           # Скриншоты работы реализованного MVP
├── ui-library/                                # Проект 1: библиотека общих UI-компонентов
│   ├── eslint.config.js
│   ├── jest.config.ts
│   ├── package.json
│   ├── tsconfig.json
│   ├── vite.config.ts
│   └── src/
│       ├── index.ts
│       ├── types.ts
│       ├── setupTests.ts
│       ├── Button/
│       ├── Card/
│       ├── EmptyState/
│       ├── NextTetromino/
│       ├── PageHeader/
│       ├── StatCard/
│       ├── StatusBadge/
│       └── TetrisWell/                        # Поле 10x20, Ghost Piece (код 8), мусор (код 9), шкала штрафов
├── backend/                                   # Проект 2: Node.js REST + WebSocket сервер
│   ├── eslint.config.js
│   ├── jest.config.ts
│   ├── package.json
│   ├── tsconfig.json
│   ├── tsconfig.build.json
│   ├── data/
│   │   └── store.json                         # Начальное состояние комнат, рейтинга и профилей
│   └── src/
│       ├── index.ts                           # Точка входа HTTP + WebSocket сервера (порт 3001)
│       ├── app.ts                             # Маршрутизация REST API (/api/leaderboard, /api/scores, /api/rooms)
│       ├── wsHub.ts                           # WebSocket-хаб (/ws): комнаты, seed 7-bag, атаки штрафами, дисконнекты
│       ├── store.ts                           # Хранилище в памяти с JSON-персистентностью на диск
│       ├── validation.ts                      # Валидация входных данных и серверная античит-проверка рекордов
│       ├── types.ts                           # Контракты REST и WebSocket-сообщений
│       └── server.test.ts                     # Модульные и интеграционные тесты REST + WebSocket дуэлей
└── frontend/                                  # Проект 3: клиентское веб-приложение
    ├── eslint.config.js
    ├── index.html
    ├── jest.config.ts
    ├── package.json
    ├── tsconfig.json
    ├── tsconfig.app.json
    ├── tsconfig.node.json
    ├── vite.config.ts                         # Dev-прокси /api -> :3001 и /ws -> ws://localhost:3001
    └── src/
        ├── main.tsx
        ├── App.tsx
        ├── App.test.tsx                       # Сквозные интеграционные тесты сценариев MVP
        ├── game/
        │   ├── tetrisEngine.ts                # Детерминированное ядро: Mulberry32, 7-bag, SRS, мусорные линии
        │   └── tetrisEngine.test.ts           # Юнит-тесты физики, SRS wall kicks и гашения штрафов
        ├── api/
        │   └── battleApi.ts                   # Клиент REST/WebSocket с автономным localStorage-резервом
        ├── auth/                              # Контекст клиентской сессии игрока (sessionStorage)
        ├── router/                            # Маршрутизация приложения (AppRoutes.tsx)
        ├── data/                              # Типы и справочные константы тетрамино и правил
        ├── components/                        # AppLayout, Navbar, RequireAuth, RoomCard, LeaderboardTable
        └── pages/                             # HomePage, SoloGamePage, RoomsPage, RoomBattlePage, LeaderboardPage и др.
```

---

## 2. Назначение проектов и серверный протокол

### 2.1. `ui-library` (`@tetris-battle/ui-library`)

- **Назначение:** предоставление унифицированных и изолированных по стилям UI-компонентов для всех экранов TetrisBattle.
- **Сборка:** компилируется в ES-модуль (`dist/index.js`), общий файл стилей (`dist/index.css`) и декларации типов TypeScript (`dist/index.d.ts`) командой `tsc && vite build`.
- **Изоляция:** `react` и `react-dom` объявлены в `peerDependencies` и `rollupOptions.external`.

### 2.2. `backend` (`tetris-battle-backend`)

- **Назначение:** легковесный сервер реального времени на встроенном модуле `node:http` и библиотеке `ws` без тяжёлых внешних СУБД (данные хранятся в памяти и синхронизируются в JSON-файл `data/store.runtime.json`).
- **REST API:**
  - `GET /api/health` — статус готовности сервера;
  - `GET /api/leaderboard?mode=all|solo|multiplayer` — отсортированная онлайн-таблица лидеров с фильтрацией по режиму;
  - `POST /api/scores` — запись результата завершённой партии с серверной античит-валидацией темпа очистки линий и соотношения `score / linesCleared / durationMs`;
  - `GET /api/players/:playerId` — профиль игрока и журнал его последних матчей;
  - `GET /api/rooms`, `GET /api/rooms/:roomId`, `POST /api/rooms` — список комнат и создание новой комнаты дуэли.
- **WebSocket-протокол (`/ws`):**
  - Клиентские пакеты: `join_room`, `start_match`, `board_update`, `attack` (передача количества штрафных мусорных линий), `game_over`, `leave_room`;
  - Серверные пакеты: `room_state`, `match_started` (единый 32-битный `seed` для идентичной очереди 7-bag у обоих игроков), `opponent_board`, `incoming_garbage` (`count`, `holeCol`), `match_finished` (`top_out` или `opponent_disconnected`), `error_message`.

### 2.3. `frontend` (`tetris-battle-frontend`)

- **Назначение:** клиентское SPA-приложение с игровым циклом на `requestAnimationFrame`, локальным расчётом движения активной фигуры без задержки ввода (zero input lag) и событийной синхронизацией фиксации фигур и штрафных линий с сервером. При недоступности сервера автоматически задействует локальное хранилище `localStorage` и встроенного спарринг-бота.

---

## 3. Используемые библиотеки и версии

### 3.1. Runtime-зависимости

| Библиотека | Версия | Проект | Назначение |
|---|---|---|---|
| `react` | `^19.3.0` | `frontend` (`peer` в `ui-library`) | Построение пользовательского интерфейса |
| `react-dom` | `^19.3.0` | `frontend` (`peer` в `ui-library`) | Рендеринг React-компонентов в DOM |
| `react-router-dom` | `^7.18.6` | `frontend` | Клиентская маршрутизация, вложенные и защищённые маршруты |
| `@tetris-battle/ui-library` | `file:../ui-library` | `frontend` | Локальная библиотека общих UI-компонентов |
| `ws` | `^8.18.0` | `backend` | Реализация сервера протокола WebSocket (RFC 6455) |

### 3.2. Инструменты сборки, типизации, линтинга и тестирования (`devDependencies`)

| Библиотека | Версия | Проект | Назначение |
|---|---|---|---|
| `typescript` | `~5.9.3` | все три | Статическая типизация (`strict: true`, без `any`) |
| `vite` | `^7.1.11` | `ui-library`, `frontend` | Сборщик, dev-сервер и проксирование `/api` и `/ws` |
| `@vitejs/plugin-react` | `^5.0.4` | `ui-library`, `frontend` | Поддержка React Fast Refresh и JSX в Vite |
| `vite-plugin-dts` | `^5.1.2` | `ui-library` | Генерация деклараций `.d.ts` для библиотеки |
| `tsx` | `^4.20.6` | `backend` | Запуск TypeScript ESM-сервера в режиме разработки (`tsx watch`) |
| `eslint` | `^9.36.0` | все три | Статический анализ и контроль стиля кода |
| `@eslint/js` | `^9.36.0` | все три | Базовые рекомендованные правила ESLint |
| `typescript-eslint` | `^8.45.0` | все три | Правила ESLint для TypeScript |
| `eslint-plugin-import` | `^2.32.0` | все три | Контроль порядка и группировки ES-импортов |
| `eslint-plugin-react` | `^7.37.5` | `ui-library`, `frontend` | Правила ESLint для React |
| `eslint-plugin-react-hooks` | `^7.1.1` | `ui-library`, `frontend` | Контроль правил использования React-хуков |
| `eslint-plugin-react-refresh` | `^0.5.7` | `ui-library`, `frontend` | Контроль совместимости с Vite Fast Refresh |
| `globals` | `^17.13.0` | все три | Определения глобальных переменных браузера и Node.js |
| `jest` | `^30.2.0` | все три | Тестовый раннер и расчёт покрытия кода |
| `jest-environment-jsdom` | `^30.2.0` | `ui-library`, `frontend` | Эмуляция браузерного DOM в тестах |
| `ts-jest` | `^29.4.5` | все три | Транспиляция TypeScript в Jest |
| `@testing-library/react` | `^16.3.0` | `ui-library`, `frontend` | Тестирование React-компонентов |
| `@testing-library/jest-dom` | `~6.9.1` | `ui-library`, `frontend` | DOM-матчеры для Jest |
| `@testing-library/user-event` | `^14.6.1` | `ui-library`, `frontend` | Эмуляция пользовательских действий |
| `identity-obj-proxy` | `^3.0.0` | `ui-library`, `frontend` | Подмена CSS Modules в Jest |
| `@types/jest` | `^30.0.0` | все три | Типы TypeScript для Jest |
| `@types/node` | `^26.6.4` | все три | Типы Node.js |
| `@types/ws` | `^8.18.0` | `backend` | Типы TypeScript для WebSocket-сервера `ws` |
| `@types/react` | `^19.3.0` | `ui-library`, `frontend` | Типы TypeScript для React |
| `@types/react-dom` | `^19.3.0` | `ui-library`, `frontend` | Типы TypeScript для ReactDOM |

---

## 4. Список разрабатываемых модулей и компонентов

### 4.1. Компоненты библиотеки `ui-library`

| Компонент | Файл | Назначение |
|---|---|---|
| `Button` | `src/Button/Button.tsx` | Кнопка с вариантами (`primary`, `secondary`, `danger`) и размерами (`small`, `medium`, `large`) |
| `Card` | `src/Card/Card.tsx` | Универсальный контейнер-карточка с заголовком, подзаголовком и слотом действий |
| `NextTetromino` | `src/NextTetromino/NextTetromino.tsx` | Отображение следующей и удержанной (Hold) фигуры по объекту `Tetromino` |
| `TetrisWell` | `src/TetrisWell/TetrisWell.tsx` | Стакан Тетриса (`rows` × `cols`) с поддержкой проекции Ghost Piece (код `8`), мусорных блоков (код `9`) и вертикальной шкалы входящих штрафов (`pendingGarbage`) |
| `StatCard` | `src/StatCard/StatCard.tsx` | Карточка числовой метрики (счёт, линии, уровень, комбо, буфер штрафа) |
| `StatusBadge` | `src/StatusBadge/StatusBadge.tsx` | Индикатор статуса комнаты, соединения или игрока |
| `PageHeader` | `src/PageHeader/PageHeader.tsx` | Заголовок экрана с описанием и панелью быстрых действий |
| `EmptyState` | `src/EmptyState/EmptyState.tsx` | Унифицированная заглушка для пустых выборок и страниц 404 |

### 4.2. Игровые и сетевые модули `frontend` и `backend`

| Модуль | Файл | Назначение |
|---|---|---|
| `tetrisEngine` | `frontend/src/game/tetrisEngine.ts` | PRNG `Mulberry32`, генератор 7-bag, вращение SRS с wall kicks, Hold, Ghost Piece, подсчёт очков, расчёт мусорных линий и гашение входящих атак (`cancelIncomingGarbage`) |
| `battleApi` | `frontend/src/api/battleApi.ts` | REST/WebSocket-клиент для взаимодействия с `backend` и резервного кэширования в `localStorage` |
| `wsHub` | `backend/src/wsHub.ts` | Управление комнатами в реальном времени, рассылка общего `seed`, маршрутизация пакетов `attack` / `incoming_garbage` и техническая победа при дисконнекте |
| `validation` | `backend/src/validation.ts` | Валидация никнеймов, параметров комнат и античит-проверка присылаемых рекордов |
| `store` | `backend/src/store.ts` | Репозиторий таблицы лидеров, профилей игроков и комнат с сохранением в JSON |

---

## 5. Структура роутинга

| Маршрут | Вложенность | Страница | Параметры | Доступ | Описание |
|---|---|---|---|---|---|
| `/` | `AppLayout` (`index`) | `HomePage` | — | Публичный | Главная страница, сводка онлайн-метрик и превью компонентов |
| `/play/solo` | `AppLayout` → `play/solo` | `SoloGamePage` | — | Публичный | Полноценная одиночная игра 10×20 с сохранением рекорда в онлайн-таблицу |
| `/rooms` | `AppLayout` → `rooms` | `RoomsPage` | — | Публичный | Создание новой комнаты дуэли и фильтрация активных комнат |
| `/rooms/:roomId` | `AppLayout` → `rooms/:roomId` | `RoomBattlePage` | `roomId` | Публичный | Мультиплеерная дуэль по WebSocket со штрафными мусорными линиями и спарринг-ботом |
| `/leaderboard` | `AppLayout` → `leaderboard` | `LeaderboardPage` | — | Публичный | Онлайн-таблица лидеров с фильтрацией (`Все режимы` / `Соло` / `Мультиплеер`) |
| `/players/:playerId` | `AppLayout` → `players/:playerId` | `PlayerProfilePage` | `playerId` | Публичный | Профиль игрока и обновляемая история его матчей |
| `/rules` | `AppLayout` → `rules` | `RulesPage` | — | Публичный | Правила очков, таблица штрафов мультиплеера и каталог 7 тетрамино |
| `/login` | `AppLayout` → `login` | `LoginPage` | — | Публичный | Вход в игровую сессию по никнейму |
| `/profile` | `AppLayout` → `RequireAuth` → `profile` | `ProfileSettingsPage` | — | **Защищённый** | Личный кабинет: выбор скорости падения и подсветки Ghost Piece |
| `*` | `AppLayout` → `*` | `NotFoundPage` | — | Публичный | Страница 404 |

---

## 6. Интеграция пакетов

1. **`frontend` → `ui-library`:** подключена как локальная пакетная зависимость `"@tetris-battle/ui-library": "file:../ui-library"`; скрипты `predev` и `prebuild` автоматически пересобирают библиотеку.
2. **`frontend` → `backend`:** в режиме разработки `vite.config.ts` проксирует запросы `/api` на `http://localhost:3001`, а WebSocket-соединения `/ws` — на `ws://localhost:3001/ws`.
