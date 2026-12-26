import { readdir, readFile } from 'node:fs/promises'
import type { ClientBase } from 'pg'
import { inTransaction } from './connect.ts'

const DIRECTORY = new URL('../migrations/', import.meta.url)
const MIGRATION_LOCK = 20_261_226

export async function migrate(client: ClientBase): Promise<string[]> {
  const files = (await readdir(DIRECTORY)).filter((name) => name.endsWith('.sql')).toSorted()
  return inTransaction(client, async () => {
    await client.query('SELECT pg_advisory_xact_lock($1)', [MIGRATION_LOCK])
    await client.query('CREATE TABLE IF NOT EXISTS schema_migrations (name text PRIMARY KEY, applied_at timestamptz NOT NULL DEFAULT now())')
    const { rows } = await client.query<{ name: string }>('SELECT name FROM schema_migrations')
    const applied = new Set(rows.map(({ name }) => name))
    const pending = files.filter((name) => !applied.has(name))
    for (const name of pending) {
      await client.query(await readFile(new URL(name, DIRECTORY), 'utf8'))
      await client.query('INSERT INTO schema_migrations (name) VALUES ($1)', [name])
    }
    return pending
  })
}
