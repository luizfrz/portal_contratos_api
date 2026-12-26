import type { CurrentUser } from '../../src/domain/types.ts'
import type { Queryable } from '../database/connect.ts'

export const ATTEMPT_WINDOW_MINUTES = 15
const ATTEMPT_WINDOW = `interval '${ATTEMPT_WINDOW_MINUTES} minutes'`

export type NewSession = { tokenHash: Buffer; userId: number; hours: number }
export type Account = CurrentUser & { passwordHash: string }
type AttemptCounts = { byEmailAndIp: number; byEmail: number; byIp: number }

export async function findAccount(database: Queryable, email: string): Promise<Account | undefined> {
  const { rows } = await database.query<Account>(
    'SELECT id, name, email, role, password_hash AS "passwordHash", must_change_password AS "mustChangePassword" FROM users WHERE email = $1 AND deleted_at IS NULL',
    [email],
  )
  return rows[0]
}

export async function insertAttempt(database: Queryable, email: string, ip: string): Promise<number> {
  await database.query(`DELETE FROM sign_in_attempts WHERE attempted_at < now() - ${ATTEMPT_WINDOW}`)
  return (await database.query<{ id: number }>('INSERT INTO sign_in_attempts (email, ip) VALUES ($1, $2) RETURNING id', [email, ip])).rows[0].id
}

export async function countAttempts(database: Queryable, email: string, ip: string): Promise<AttemptCounts> {
  const { rows } = await database.query<AttemptCounts>(
    `SELECT count(*) FILTER (WHERE email = $1 AND ip = $2) AS "byEmailAndIp", count(*) FILTER (WHERE email = $1) AS "byEmail",
       count(*) FILTER (WHERE ip = $2) AS "byIp"
     FROM sign_in_attempts WHERE (email = $1 OR ip = $2) AND attempted_at >= now() - ${ATTEMPT_WINDOW}`,
    [email, ip],
  )
  return rows[0]
}

export const deleteAttempt = (database: Queryable, id: number) => database.query('DELETE FROM sign_in_attempts WHERE id = $1', [id])

export const forgetAttempts = (database: Queryable, email: string, ip: string) =>
  database.query('DELETE FROM sign_in_attempts WHERE email = $1 AND ip = $2', [email, ip])

export const forgetAttemptsByEmail = (database: Queryable, email: string) => database.query('DELETE FROM sign_in_attempts WHERE email = $1', [email])

export async function insertSession(database: Queryable, { tokenHash, userId, hours }: NewSession): Promise<void> {
  await database.query('DELETE FROM sessions WHERE expires_at < now()')
  await database.query(`INSERT INTO sessions (token_hash, user_id, expires_at) VALUES ($1, $2, now() + make_interval(hours => $3))`, [
    tokenHash, userId, hours,
  ])
}

export async function findSessionUser(database: Queryable, tokenHash: Buffer): Promise<CurrentUser | undefined> {
  const { rows } = await database.query<CurrentUser>(
    `SELECT u.id, u.name, u.email, u.role, u.must_change_password AS "mustChangePassword" FROM sessions s JOIN users u ON u.id = s.user_id
     WHERE s.token_hash = $1 AND s.expires_at > now() AND u.deleted_at IS NULL`,
    [tokenHash],
  )
  return rows[0]
}

export const deleteSession = (database: Queryable, tokenHash: Buffer) =>
  database.query('DELETE FROM sessions WHERE token_hash = $1', [tokenHash])

export const deleteOtherSessions = (database: Queryable, userId: number, tokenHash: Buffer) =>
  database.query('DELETE FROM sessions WHERE user_id = $1 AND token_hash <> $2', [userId, tokenHash])

export const deleteUserSessions = (database: Queryable, userId: number) => database.query('DELETE FROM sessions WHERE user_id = $1', [userId])
