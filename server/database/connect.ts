import pg from 'pg'

const { DATE, INT8, NUMERIC } = pg.types.builtins

function parseNumber(text: string): number {
  const number = Number(text)
  if (Number.isInteger(number) && !Number.isSafeInteger(number)) throw new RangeError('Number from the database is not safe')
  return number
}

pg.types.setTypeParser(INT8, parseNumber)
pg.types.setTypeParser(NUMERIC, parseNumber)
pg.types.setTypeParser(DATE, (text) => text)

export function requireDatabaseUrl(): string {
  const url = process.env.DATABASE_URL
  if (!url) throw new Error('Defina DATABASE_URL. Veja o .env.example.')
  return url
}

export async function withClient<Result>(url: string, run: (client: pg.Client) => Promise<Result>): Promise<Result> {
  const client = new pg.Client({ connectionString: url })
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
    await client.query('ROLLBACK')
    throw error
  }
}
