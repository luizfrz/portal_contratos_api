import { findUserErrors } from '../../src/domain/schemas.ts'
import type { User, UserInput } from '../../src/domain/types.ts'
import { EMAIL_TAKEN, rejectInvalidFields } from '../../src/services/guards.ts'
import { insertUser, isEmailTaken } from '../queries/directory.ts'
import { hashPassword } from '../security/password.ts'
import type { Context } from './context.ts'

export async function createUser({ pool }: Context, input: UserInput): Promise<User> {
  const email = input.email.trim().toLowerCase()
  rejectInvalidFields({ ...((await isEmailTaken(pool, email)) && EMAIL_TAKEN), ...findUserErrors(input) })
  return insertUser(pool, { name: input.name.trim(), email, role: input.role }, await hashPassword(input.password))
}
