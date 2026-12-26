import { createHash, randomBytes } from 'node:crypto'
import type { Role, User } from '../../src/domain/types.ts'
import { createRoleError, createSessionError, createSignInError } from '../../src/services/guards.ts'
import { ServiceError } from '../../src/services/types.ts'
import {
  ATTEMPT_WINDOW_MINUTES, countAttempts, deleteAttempt, deleteSession, findAccount, findSessionUser, forgetAttempts, insertAttempt, insertSession,
} from '../queries/sessions.ts'
import { isPasswordRight } from '../security/password.ts'
import type { Context } from './context.ts'

export const SESSION_HOURS = 8
const TOKEN_BYTES = 32
// O limite por IP é folgado porque a prefeitura inteira pode sair por um único endereço.
const MAX_ATTEMPTS = { byEmailAndIp: 5, byEmail: 50, byIp: 100 }

export type Credentials = { email: string; password: string; role: Role }

const hashToken = (token: string) => createHash('sha256').update(token).digest()

async function registerAttempt({ pool }: Context, email: string, ip: string): Promise<void> {
  const id = await insertAttempt(pool, email, ip)
  const counts = await countAttempts(pool, email, ip)
  const isBlocked = (Object.keys(MAX_ATTEMPTS) as (keyof typeof MAX_ATTEMPTS)[]).some((key) => counts[key] > MAX_ATTEMPTS[key])
  if (!isBlocked) return
  await deleteAttempt(pool, id)
  throw new ServiceError('validation', `Muitas tentativas seguidas. Espere ${ATTEMPT_WINDOW_MINUTES} minutos e tente de novo.`)
}

export async function signIn(context: Context, credentials: Credentials, ip: string): Promise<{ user: User; token: string }> {
  const email = credentials.email.trim().toLowerCase()
  await registerAttempt(context, email, ip)
  const account = await findAccount(context.pool, email)
  const isRight = await isPasswordRight(credentials.password, account?.passwordHash)
  if (!account || !isRight || account.role !== credentials.role) throw createSignInError()
  const token = randomBytes(TOKEN_BYTES).toString('base64url')
  await insertSession(context.pool, { tokenHash: hashToken(token), userId: account.id, hours: SESSION_HOURS })
  await forgetAttempts(context.pool, email, ip)
  return { user: { id: account.id, name: account.name, email: account.email, role: account.role }, token }
}

export async function findCurrentUser({ pool }: Context, token: string | undefined): Promise<User | null> {
  return (token && (await findSessionUser(pool, hashToken(token)))) || null
}

export async function requireUser(context: Context, token: string | undefined, role?: Role): Promise<User> {
  const user = await findCurrentUser(context, token)
  if (!user) throw createSessionError()
  if (role && user.role !== role) throw createRoleError()
  return user
}

export async function signOut({ pool }: Context, token: string | undefined): Promise<void> {
  if (token) await deleteSession(pool, hashToken(token))
}
