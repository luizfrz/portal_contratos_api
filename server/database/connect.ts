import pg from 'pg'

export type Queryable = Pick<pg.ClientBase | pg.Pool, 'query'>

const { DATE, INT8, NUMERIC } = pg.types.builtins

function parseNumber(text: string): number {
  const number = Number(text)
  if (Number.isInteger(number) && !Number.isSafeInteger(number)) throw new RangeError('Number from the database is not safe')
  return number
}

pg.types.setTypeParser(INT8, parseNumber)
pg.types.setTypeParser(NUMERIC, parseNumber)
pg.types.setTypeParser(DATE, (text) => text)

export function requireEnv(name: string): string {
  const value = process.env[name]
  if (!value) throw new Error(`Defina ${name}. Veja o .env.example.`)
  return value
}

// O Neon mostra por padrão a conexão compartilhada, que não garante os limites de tempo definidos abaixo.
export const toDirectUrl = (url: string) => url.replace(/-pooler(?=\.[^/@]*neon\.tech)/, '')

export const createPool = (url: string) =>
  new pg.Pool({
    connectionString: toDirectUrl(url),
    // shortcut: cada instância da Vercel abre o próprio grupo; reveja se o banco aceitar menos de 100 conexões.
    max: 10,
    connectionTimeoutMillis: 5_000,
    statement_timeout: 10_000,
    idle_in_transaction_session_timeout: 15_000,
  })

export async function withClient<Result>(url: string, run: (client: pg.Client) => Promise<Result>): Promise<Result> {
  const client = new pg.Client({ connectionString: toDirectUrl(url) })
  await client.connect()
  try {
    return await run(client)
  } finally {
    await client.end()
  }
}

export async function inTransaction<Result>(client: pg.ClientBase, run: () => Promise<Result>): Promise<Result> {
  await client.query('BEGIN')
  try {
    const result = await run()
    await client.query('COMMIT')
    return result
  } catch (error) {
    // Uma conexão perdida também recusa o ROLLBACK, e o erro original é o que interessa.
    await client.query('ROLLBACK').catch(() => {})
    throw error
  }
}

export async function transact<Result>(pool: pg.Pool, run: (client: pg.PoolClient) => Promise<Result>): Promise<Result> {
  const client = await pool.connect()
  try {
    return await inTransaction(client, () => run(client))
  } finally {
    client.release()
  }
}
