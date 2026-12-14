import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

import { createAppServer } from './app.js'

const currentDir = dirname(fileURLToPath(import.meta.url))
const seedFilePath = resolve(currentDir, '../data/store.json')
const runtimeFilePath = resolve(currentDir, '../data/store.runtime.json')
const port = Number(process.env.PORT ?? 3001)

const { server } = createAppServer({
  seedFilePath,
  runtimeFilePath,
  persistToDisk: true,
})

server.listen(port, () => {
  process.stdout.write(
    `TetrisBattle server listening on http://localhost:${port} (WS: ws://localhost:${port}/ws)\n`,
  )
})