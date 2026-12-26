import type { ClientBase } from 'pg'
import type { Inspector, User, UserChanges } from '../../src/domain/types.ts'
import type { Queryable } from '../database/connect.ts'
import { BY_NAME } from './order.ts'

export type NewAccount = UserChanges & { passwordHash: string; mustChangePassword: boolean }

const IS_INSPECTOR = `role = 'inspector' AND deleted_at IS NULL`

export async function listInspectors(database: Queryable): Promise<Inspector[]> {
  return (await database.query<Inspector>(`SELECT id, name FROM users WHERE ${IS_INSPECTOR} ${BY_NAME}`)).rows
}

export async function lockInspector(client: ClientBase, id: number): Promise<Inspector | undefined> {
  return (await client.query<Inspector>(`SELECT id, name FROM users WHERE id = $1 AND ${IS_INSPECTOR} FOR SHARE`, [id])).rows[0]
}

export async function listUsers(database: Queryable): Promise<User[]> {
  return (await database.query<User>(`SELECT id, name, email, role FROM users WHERE deleted_at IS NULL ${BY_NAME}`)).rows
}

export async function lockUsers(client: ClientBase, ids: number[]): Promise<User[]> {
  const { rows } = await client.query<User>(
    'SELECT id, name, email, role FROM users WHERE id = ANY($1) AND deleted_at IS NULL ORDER BY id FOR NO KEY UPDATE',
    [ids],
  )
  return rows
}

export async function isEmailTaken(database: Queryable, email: string, ownId = 0): Promise<boolean> {
  return (await database.query('SELECT FROM users WHERE email = $1 AND id <> $2 AND deleted_at IS NULL', [email, ownId])).rowCount !== 0
}

export async function hasOpenContracts(database: Queryable, inspectorId: number): Promise<boolean> {
  return (await database.query('SELECT FROM contracts WHERE inspector_id = $1 AND closed_at IS NULL LIMIT 1', [inspectorId])).rowCount !== 0
}

export async function insertUser(database: Queryable, account: NewAccount): Promise<User> {
  const { rows } = await database.query<User>(
    'INSERT INTO users (name, email, role, password_hash, must_change_password) VALUES ($1, $2, $3, $4, $5) RETURNING id, name, email, role',
    [account.name, account.email, account.role, account.passwordHash, account.mustChangePassword],
  )
  return rows[0]
}

export const updateUser = (database: Queryable, { id, name, email, role }: User) =>
  database.query('UPDATE users SET name = $2, email = $3, role = $4 WHERE id = $1', [id, name, email, role])

type NewPassword = Pick<NewAccount, 'passwordHash' | 'mustChangePassword'>

export const replacePassword = (database: Queryable, id: number, { passwordHash, mustChangePassword }: NewPassword) =>
  database.query('UPDATE users SET password_hash = $2, must_change_password = $3 WHERE id = $1', [id, passwordHash, mustChangePassword])

export const markUserAsDeleted = (database: Queryable, id: number) => database.query('UPDATE users SET deleted_at = now() WHERE id = $1', [id])
