import { randomUUID } from 'node:crypto'
import { after, before } from 'node:test'
import pg from 'pg'
import { requireEnv, withClient } from '../../server/database/connect.ts'
import { migrate } from '../../server/database/migrate.ts'
import { seed } from '../../server/database/seed.ts'

export const TODAY = '2026-12-26'
export const PASSWORD = 'any password'

const asAdmin = (sql: string) => withClient(requireEnv('DATABASE_URL'), (admin) => admin.query(sql))

function addressOf(name: string): string {
  const url = new URL(requireEnv('DATABASE_URL'))
  url.pathname = `/${name}`
  return url.href
}

export async function createDatabase(template?: string): Promise<{ name: string; url: string; drop: () => Promise<unknown> }> {
  const name = `portal_test_${randomUUID().replaceAll('-', '')}`
  await asAdmin(`CREATE DATABASE ${name} ${template ? `TEMPLATE ${template}` : ''}`)
  return { name, url: addressOf(name), drop: () => asAdmin(`DROP DATABASE IF EXISTS ${name} WITH (FORCE)`) }
}

export async function createSeededDatabase(today: string) {
  const database = await createDatabase()
  await withClient(database.url, async (client) => {
    await migrate(client)
    await seed(client, today, PASSWORD)
  })
  return database
}

export function createTestDatabase(): { client: pg.Client } {
  const context = {} as { client: pg.Client }
  let database: Awaited<ReturnType<typeof createDatabase>>
  before(async () => {
    database = await createSeededDatabase(TODAY)
    context.client = new pg.Client({ connectionString: database.url })
    await context.client.connect()
  })
  after(async () => {
    await context.client?.end()
    await database?.drop()
  })
  return context
}
