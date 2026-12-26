import { attachDatabasePool } from '@vercel/functions'
import { buildApp } from '../app.ts'
import { createPool, requireEnv } from '../database/connect.ts'

const pool = createPool(requireEnv('DATABASE_URL'))
// Sem efeito fora da Vercel, que congela a função e deixaria as conexões paradas abertas.
attachDatabasePool(pool)
const app = await buildApp({
  pool,
  portalOrigin: new URL(requireEnv('PORTAL_ORIGIN')).origin,
  // A Vercel sobrescreve o cabeçalho com o endereço de quem chamou, então ele não pode ser forjado lá.
  trustProxy: process.env.VERCEL ? true : 'loopback',
  portalSecret: process.env.PORTAL_SECRET,
  hasSignInLimit: process.env.SIGN_IN_LIMIT !== 'off',
  now: () => new Date(),
  logger: true,
})
pool.on('error', (error) => app.log.error({ code: 'code' in error && error.code, stack: error.stack }, 'idle connection failed'))
app.addHook('onClose', () => pool.end())

for (const signal of ['SIGINT', 'SIGTERM'] as const) process.once(signal, () => app.close())
// Sem `await`: a Vercel só responde depois de carregar este arquivo, e esperar aqui trava a função.
void app.listen({ host: process.env.HOST ?? '127.0.0.1', port: Number(process.env.PORT ?? 3333) })
