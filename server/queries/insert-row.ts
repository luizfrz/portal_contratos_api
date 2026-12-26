import type { ClientBase } from 'pg'

// Tabela e colunas vêm sempre do código, nunca do pedido.
export async function insertRow(client: ClientBase, table: string, row: Record<string, unknown>): Promise<number> {
  const columns = Object.keys(row)
  const placeholders = columns.map((_, index) => `$${index + 1}`)
  const { rows } = await client.query(`INSERT INTO ${table} (${columns}) VALUES (${placeholders}) RETURNING *`, Object.values(row))
  return rows[0].id
}
