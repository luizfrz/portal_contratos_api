import { parseQuery } from '../../src/domain/search.ts'
import type { Inspector, Supplier, User } from '../../src/domain/types.ts'
import type { Queryable } from '../database/connect.ts'
import { containsText } from './contract-filters.ts'

const MAX_SUGGESTIONS = 20
const BY_NAME = 'ORDER BY name COLLATE "pt-BR-x-icu", id'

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

export async function listInspectors(database: Queryable): Promise<Inspector[]> {
  return (await database.query<Inspector>(`SELECT id, name FROM users WHERE role = 'inspector' ${BY_NAME}`)).rows
}

export async function findInspector(database: Queryable, id: number): Promise<Inspector | undefined> {
  const { rows } = await database.query<Inspector>(`SELECT id, name FROM users WHERE id = $1 AND role = 'inspector'`, [id])
  return rows[0]
}

export async function listUsers(database: Queryable): Promise<User[]> {
  return (await database.query<User>(`SELECT id, name, email, role FROM users ${BY_NAME}`)).rows
}

export async function isEmailTaken(database: Queryable, email: string): Promise<boolean> {
  return (await database.query('SELECT FROM users WHERE email = $1', [email])).rowCount !== 0
}

export async function insertUser(database: Queryable, user: Omit<User, 'id'>, passwordHash: string): Promise<User> {
  const { rows } = await database.query<User>(
    'INSERT INTO users (name, email, role, password_hash) VALUES ($1, $2, $3, $4) RETURNING id, name, email, role',
    [user.name, user.email, user.role, passwordHash],
  )
  return rows[0]
}
