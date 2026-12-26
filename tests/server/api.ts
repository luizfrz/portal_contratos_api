import { after } from 'node:test'
import type { Pool } from 'pg'
import { buildApp } from '../../server/app.ts'
import { createPool } from '../../server/database/connect.ts'
import { createHttpPortal } from '../../src/services/http/index.ts'
import type { Send } from '../../src/services/http/request.ts'
import type { PortalService } from '../../src/services/types.ts'
import { createDatabase, createSeededDatabase, PASSWORD, TODAY } from './database.ts'

export const ORIGIN = 'http://portal.test'

export type Api = { address: string; pool: Pool; close: () => Promise<void> }
export type Visitor = { send: Send; portal: PortalService }

const ignoreConnectionsDroppedWithTheDatabase = () => {}

export async function startApi(template: string, { now = () => new Date(`${TODAY}T12:00:00Z`), port = 0, portalOrigin = ORIGIN, portalSecret = undefined as string | undefined, hasSignInLimit = true } = {}): Promise<Api> {
  const database = await createDatabase(template)
  const pool = createPool(database.url)
  pool.on('error', ignoreConnectionsDroppedWithTheDatabase)
  const app = await buildApp({ pool, now, portalOrigin, portalSecret, hasSignInLimit })
  const address = await app.listen({ host: '127.0.0.1', port })
  return {
    address,
    pool,
    async close() {
      await app.close()
      await pool.end()
      await database.drop()
    },
  }
}

export function visit({ address }: Pick<Api, 'address'>): Visitor {
  let cookie = ''
  const send: Send = async (path, options = {}) => {
    const headers = new Headers({ Origin: ORIGIN, ...(cookie && { Cookie: cookie }) })
    new Headers(options.headers).forEach((value, name) => headers.set(name, value))
    const response = await fetch(`${address}${path}`, { ...options, headers })
    for (const line of response.headers.getSetCookie()) cookie = line.split(';')[0]
    return response
  }
  return { send, portal: createHttpPortal(send) }
}

export async function enter(api: Api, profile: 'gestor' | 'fiscal'): Promise<Visitor> {
  const visitor = visit(api)
  await visitor.portal.signIn(`${profile}@serraclara.test`, PASSWORD, profile === 'gestor' ? 'manager' : 'inspector')
  return visitor
}

export function createTestApis(): { start: (options?: Parameters<typeof startApi>[1]) => Promise<Api> } {
  let template: ReturnType<typeof createSeededDatabase> | undefined
  const started: Api[] = []
  after(async () => {
    await Promise.all(started.map(({ close }) => close()))
    await (await template)?.drop()
  })
  return {
    async start(options) {
      template ??= createSeededDatabase(TODAY)
      const api = await startApi((await template).name, options)
      started.push(api)
      return api
    },
  }
}
