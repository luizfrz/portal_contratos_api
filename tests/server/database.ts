import { randomUUID } from 'node:crypto'
import { after, before } from 'node:test'
import pg from 'pg'
import { requireDatabaseUrl, withClient } from '../../server/database/connect.ts'
import { migrate } from '../../server/database/migrate.ts'
import { seed } from '../../server/database/seed.ts'

export const TODAY = '2026-12-26'

export function createTestDatabase(): () => pg.Client {
  const name = `portal_test_${randomUUID().replaceAll('-', '')}`
  const url = new URL(requireDatabaseUrl())
  url.pathname = `/${name}`
  let client: pg.Client

  before(async () => {
    await withClient(requireDatabaseUrl(), (admin) => admin.query(`CREATE DATABASE ${name}`))
    client = new pg.Client({ connectionString: url.href })
    await client.connect()
    await migrate(client)
    await seed(client, TODAY)
  })
  after(async () => {
    await client?.end()
    await withClient(requireDatabaseUrl(), (admin) => admin.query(`DROP DATABASE IF EXISTS ${name}`))
  })
  return () => client
}
