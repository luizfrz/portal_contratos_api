import { createHash, randomBytes } from 'node:crypto'
import { findPasswordChangeErrors, type FieldErrors } from '../../src/domain/schemas.ts'
import type { CurrentUser, PasswordChange, Role, User } from '../../src/domain/types.ts'
import {
  createFieldsError, createProvisionalPasswordError, createRoleError, createSessionError, createSignInError, rejectInvalidFields, WRONG_CURRENT_PASSWORD, WRONG_PASSWORD,
} from '../../src/services/guards.ts'
import { ServiceError } from '../../src/services/types.ts'
import { transact } from '../database/connect.ts'
import {
  ATTEMPT_WINDOW_MINUTES, countAttempts, deleteAttempt, deleteOtherSessions, deleteSession, findAccount, findSessionUser, forgetAttempts, insertAttempt, insertSession,
} from '../queries/sessions.ts'
import { replacePassword } from '../queries/users.ts'
import { hashPassword, isPasswordRight } from '../security/password.ts'
import type { Context } from './context.ts'

export const SESSION_HOURS = 8
const TOKEN_BYTES = 32
// O limite por IP é folgado porque a prefeitura inteira pode sair por um único endereço.
const MAX_ATTEMPTS = { byEmailAndIp: 5, byEmail: 50, byIp: 100 }

export type Credentials = { email: string; password: string; role: Role }
type Confirmation = { password: string; ip: string; wrong?: FieldErrors }

const hashToken = (token: string) => createHash('sha256').update(token).digest()

async function registerAttempt({ pool, hasSignInLimit = true }: Context, email: string, ip: string): Promise<void> {
  if (!hasSignInLimit) return
  const id = await insertAttempt(pool, email, ip)
  const counts = await countAttempts(pool, email, ip)
  const isBlocked = (Object.keys(MAX_ATTEMPTS) as (keyof typeof MAX_ATTEMPTS)[]).some((key) => counts[key] > MAX_ATTEMPTS[key])
  if (!isBlocked) return
  await deleteAttempt(pool, id)
  throw new ServiceError('validation', `Muitas tentativas seguidas. Espere ${ATTEMPT_WINDOW_MINUTES} minutos e tente de novo.`)
}

export async function signIn(context: Context, credentials: Credentials, ip: string): Promise<{ user: CurrentUser; token: string }> {
  const email = credentials.email.trim().toLowerCase()
  await registerAttempt(context, email, ip)
  const account = await findAccount(context.pool, email)
  const isRight = await isPasswordRight(credentials.password, account?.passwordHash)
  if (!account || !isRight || account.role !== credentials.role) throw createSignInError()
  const token = randomBytes(TOKEN_BYTES).toString('base64url')
  await insertSession(context.pool, { tokenHash: hashToken(token), userId: account.id, hours: SESSION_HOURS })
  await forgetAttempts(context.pool, email, ip)
  const { id, name, role, mustChangePassword } = account
  return { user: { id, name, email, role, mustChangePassword }, token }
}

// Conta como tentativa de entrada, para uma sessão esquecida aberta não servir para adivinhar a senha.
export async function confirmPassword(context: Context, { email }: User, { password, ip, wrong = WRONG_PASSWORD }: Confirmation): Promise<void> {
  await registerAttempt(context, email, ip)
  const account = await findAccount(context.pool, email)
  if (!(await isPasswordRight(password, account?.passwordHash))) throw createFieldsError(wrong)
  await forgetAttempts(context.pool, email, ip)
}

export async function findCurrentUser({ pool }: Context, token: string | undefined): Promise<CurrentUser | null> {
  return (token && (await findSessionUser(pool, hashToken(token)))) || null
}

export async function requireAnyUser(context: Context, token: string | undefined): Promise<CurrentUser> {
  const user = await findCurrentUser(context, token)
  if (!user) throw createSessionError()
  return user
}

export async function requireUser(context: Context, token: string | undefined, role?: Role): Promise<User> {
  const user = await requireAnyUser(context, token)
  if (user.mustChangePassword) throw createProvisionalPasswordError()
  if (role && user.role !== role) throw createRoleError()
  return user
}

type OwnSession = { user: User; token: string | undefined }

export async function changePassword(context: Context, { user, token = '' }: OwnSession, { ip, ...input }: PasswordChange & { ip: string }): Promise<void> {
  rejectInvalidFields(findPasswordChangeErrors(input))
  await confirmPassword(context, user, { password: input.currentPassword, ip, wrong: WRONG_CURRENT_PASSWORD })
  const passwordHash = await hashPassword(input.password)
  await transact(context.pool, async (client) => {
    await replacePassword(client, user.id, { passwordHash, mustChangePassword: false })
    // Quem entrou com a senha antiga, como o gestor que a criou, perde o acesso.
    await deleteOtherSessions(client, user.id, hashToken(token))
  })
}

export async function signOut({ pool }: Context, token: string | undefined): Promise<void> {
  if (token) await deleteSession(pool, hashToken(token))
}
