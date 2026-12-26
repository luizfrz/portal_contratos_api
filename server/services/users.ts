import type { PoolClient } from 'pg'
import { findProvisionalPasswordErrors, findUserChangesErrors, findUserErrors } from '../../src/domain/schemas.ts'
import type { User, UserChanges, UserInput } from '../../src/domain/types.ts'
import {
  createInspectorInUseError, createOwnAccountError, createOwnPasswordError, createOwnRoleError, createRoleError, createUserNotFoundError, EMAIL_TAKEN,
  rejectInvalidFields,
} from '../../src/services/guards.ts'
import { transact } from '../database/connect.ts'
import { hasOpenContracts, insertUser, isEmailTaken, lockUsers, markUserAsDeleted, replacePassword, updateUser } from '../queries/users.ts'
import { deleteUserSessions, forgetAttemptsByEmail } from '../queries/sessions.ts'
import { hashPassword } from '../security/password.ts'
import type { Context } from './context.ts'

type Target = { user: User; id: number }

const toFields = ({ name, email, role }: UserChanges): UserChanges => ({ name: name.trim(), email: email.trim().toLowerCase(), role })

export async function createUser({ pool }: Context, input: UserInput): Promise<User> {
  const fields = toFields(input)
  rejectInvalidFields({ ...((await isEmailTaken(pool, fields.email)) && EMAIL_TAKEN), ...findUserErrors(input) })
  return insertUser(pool, { ...fields, passwordHash: await hashPassword(input.password), mustChangePassword: true })
}

async function lockAccount(client: PoolClient, { user, id }: Target): Promise<User> {
  const people = await lockUsers(client, [user.id, id])
  // Dois gestores que se apagassem ao mesmo tempo deixariam o portal sem gestor.
  if (people.find((person) => person.id === user.id)?.role !== 'manager') throw createRoleError()
  const account = people.find((person) => person.id === id)
  if (!account) throw createUserNotFoundError()
  return account
}

async function rejectInspectorInUse(client: PoolClient, id: number): Promise<void> {
  if (await hasOpenContracts(client, id)) throw createInspectorInUseError()
}

export function changeUser({ pool }: Context, target: Target, input: UserChanges): Promise<User> {
  return transact(pool, async (client) => {
    const account = await lockAccount(client, target)
    const updated = { id: account.id, ...toFields(input) }
    rejectInvalidFields({ ...((await isEmailTaken(client, updated.email, account.id)) && EMAIL_TAKEN), ...findUserChangesErrors(input) })
    if (updated.role !== account.role) {
      if (account.id === target.user.id) throw createOwnRoleError()
      await rejectInspectorInUse(client, account.id)
    }
    await updateUser(client, updated)
    return updated
  })
}

export async function resetPassword({ pool }: Context, target: Target, password: string): Promise<void> {
  // Aqui, quem achasse uma sessão aberta trocaria a senha sem saber a atual.
  if (target.id === target.user.id) throw createOwnPasswordError()
  rejectInvalidFields(findProvisionalPasswordErrors({ password }))
  const passwordHash = await hashPassword(password)
  await transact(pool, async (client) => {
    const { id, email } = await lockAccount(client, target)
    await replacePassword(client, id, { passwordHash, mustChangePassword: true })
    await deleteUserSessions(client, id)
    // Quem esqueceu a senha costuma chegar aqui já bloqueado por tentativas.
    await forgetAttemptsByEmail(client, email)
  })
}

export function removeUser({ pool }: Context, target: Target): Promise<void> {
  return transact(pool, async (client) => {
    const { id } = await lockAccount(client, target)
    if (id === target.user.id) throw createOwnAccountError()
    await rejectInspectorInUse(client, id)
    await deleteUserSessions(client, id)
    await markUserAsDeleted(client, id)
  })
}
