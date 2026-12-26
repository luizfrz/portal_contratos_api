import { buildApp } from '../app.ts'
import { createPool, requireEnv } from '../database/connect.ts'

const pool = createPool(requireEnv('DATABASE_URL'))
const app = await buildApp({ pool, portalOrigin: requireEnv('PORTAL_ORIGIN'), now: () => new Date(), logger: true })
pool.on('error', (error) => app.log.error({ code: 'code' in error && error.code, stack: error.stack }, 'idle connection failed'))
app.addHook('onClose', () => pool.end())

for (const signal of ['SIGINT', 'SIGTERM'] as const) process.once(signal, () => app.close())
await app.listen({ host: process.env.HOST ?? '127.0.0.1', port: Number(process.env.PORT ?? 3333) })
