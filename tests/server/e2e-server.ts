import { createServer } from 'node:http'
import { dateInBrasilia } from '../../src/domain/dates.ts'
import { startApi } from './api.ts'
import { createSeededDatabase } from './database.ts'

const API_PORT = 3334
const CONTROL_PORT = 3335
const PORTAL_ORIGIN = 'http://localhost:3210'

const template = await createSeededDatabase(dateInBrasilia(new Date()))
const start = () => startApi(template.name, { now: () => new Date(), port: API_PORT, portalOrigin: PORTAL_ORIGIN })
let api = await start()

const actions: Record<string, (() => Promise<unknown>) | undefined> = {
  '/health': async () => {},
  '/reset': async () => {
    await api.close()
    api = await start()
  },
  '/raise-versions': () => api.pool.query('UPDATE contracts SET version = version + 1'),
  '/end-sessions': () => api.pool.query('DELETE FROM sessions'),
}

const control = createServer(async (request, response) => {
  const run = actions[request.url ?? '']
  await run?.()
  response.writeHead(run ? 204 : 404).end()
}).listen(CONTROL_PORT, '127.0.0.1')

async function stop() {
  control.close()
  await api.close()
  await template.drop()
  process.exit()
}
for (const signal of ['SIGINT', 'SIGTERM'] as const) process.once(signal, stop)
