import { normalizeCnpj } from '../../src/domain/cnpj.ts'
import { findSupplierErrors } from '../../src/domain/schemas.ts'
import type { Supplier, SupplierInput, User } from '../../src/domain/types.ts'
import { CNPJ_LOCKED, CNPJ_TAKEN, createSupplierInUseError, createSupplierNotFoundError, rejectInvalidFields } from '../../src/services/guards.ts'
import { transact } from '../database/connect.ts'
import {
  deleteSupplier, insertRenameHistory, insertSupplier, isCnpjTaken, lockSupplier, lockSupplierContracts, renameInContracts, updateSupplier,
} from '../queries/supplier-write.ts'
import type { Context } from './context.ts'

const toFields = ({ name, cnpj }: SupplierInput): SupplierInput => ({ name: name.trim(), cnpj: normalizeCnpj(cnpj) })

export async function createSupplier({ pool }: Context, input: SupplierInput): Promise<Supplier> {
  const fields = toFields(input)
  rejectInvalidFields({ ...((await isCnpjTaken(pool, fields.cnpj)) && CNPJ_TAKEN), ...findSupplierErrors(input) })
  return insertSupplier(pool, fields)
}

export function changeSupplier({ pool, now }: Context, { user, id }: { user: User; id: number }, input: SupplierInput): Promise<Supplier> {
  return transact(pool, async (client) => {
    // Quem altera um contrato trava primeiro o contrato e depois a empresa; a ordem contrária causaria impasse.
    await lockSupplierContracts(client, id)
    const current = await lockSupplier(client, id)
    if (!current) throw createSupplierNotFoundError()
    const contracts = await lockSupplierContracts(client, id)
    const updated = { id, ...toFields(input) }
    const isLocked = updated.cnpj !== current.cnpj && contracts.length > 0
    rejectInvalidFields({
      ...((await isCnpjTaken(client, updated.cnpj, id)) && CNPJ_TAKEN),
      ...(isLocked && CNPJ_LOCKED),
      ...findSupplierErrors(input),
    })
    await updateSupplier(client, updated)
    if (updated.name !== current.name) {
      await renameInContracts(client, contracts, updated.name)
      await insertRenameHistory(client, { contracts, previousName: current.name, author: user, createdAt: now().toISOString() })
    }
    return updated
  })
}

export function removeSupplier({ pool }: Context, id: number): Promise<void> {
  return transact(pool, async (client) => {
    if (!(await lockSupplier(client, id))) throw createSupplierNotFoundError()
    if ((await lockSupplierContracts(client, id)).length > 0) throw createSupplierInUseError()
    await deleteSupplier(client, id)
  })
}
