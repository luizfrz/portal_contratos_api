import { parseQuery } from '../../src/domain/search.ts'
import type { Supplier } from '../../src/domain/types.ts'
import type { Queryable } from '../database/connect.ts'
import { containsText } from './contract-filters.ts'
import { BY_NAME } from './order.ts'

const MAX_SUGGESTIONS = 20

export async function searchSuppliers(database: Queryable, query: string): Promise<Supplier[]> {
  const values: string[] = []
  const conditions = parseQuery(query).map(({ text, cnpjPart }) => {
    const inName = `search_text LIKE $${values.push(containsText(text))}`
    return cnpjPart === null ? inName : `(${inName} OR lower(cnpj) LIKE $${values.push(containsText(cnpjPart))})`
  })
  const where = conditions.join(' AND ') || 'true'
  const { rows } = await database.query<Supplier>(`SELECT id, name, cnpj FROM suppliers WHERE ${where} ${BY_NAME} LIMIT ${MAX_SUGGESTIONS}`, values)
  return rows
}

export async function findSupplier(database: Queryable, id: number): Promise<Supplier | undefined> {
  return (await database.query<Supplier>('SELECT id, name, cnpj FROM suppliers WHERE id = $1', [id])).rows[0]
}
