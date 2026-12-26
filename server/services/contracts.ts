import type { PoolClient } from 'pg'
import { normalizeCnpj } from '../../src/domain/cnpj.ts'
import {
  amendContract, buildContract, registerOccurrence, reviseContract, signDocument, terminateContract, toContractFields, type Authorship, type ContractParties,
} from '../../src/domain/contract-changes.ts'
import { dateInBrasilia } from '../../src/domain/dates.ts'
import { describeDocument } from '../../src/domain/documents.ts'
import { findAmendmentErrors, findClosureErrors, findContractErrors, findOccurrenceErrors, findSignatureErrors, type FieldErrors } from '../../src/domain/schemas.ts'
import type { AmendmentInput, ClosureInput, Contract, ContractInput, OccurrenceInput, SignatureInput, User } from '../../src/domain/types.ts'
import {
  createFieldsError, createSupplierNotFoundError, findDocumentErrors, findLockedFieldErrors, INSPECTOR_MISSING, NUMBER_TAKEN, rejectClosedContract, rejectInvalidFields, rejectOutdatedVersion, rejectUnsignableDocument,
} from '../../src/services/guards.ts'
import { transact } from '../database/connect.ts'
import { isNumberTaken, lockContract } from '../queries/contract-read.ts'
import {
  insertAmendment, insertContract, insertDocumentSignature, insertHistoryEntry, insertOccurrence, saveDocument, updateContract,
} from '../queries/contract-write.ts'
import { ensureSupplier } from '../queries/supplier-write.ts'
import { lockInspector } from '../queries/users.ts'
import type { Context } from './context.ts'
import { getContract } from './contract-reading.ts'
import { confirmPassword } from './session.ts'

type Change = (contract: Contract, authorship: Authorship, client: PoolClient) => Contract | Promise<Contract>
type Target = { user: User; id: number; version?: number }
type Submission = { data: ContractInput; document: File | null }

const signAs = ({ now }: Context, user: User): Authorship => ({ authorName: user.name, createdAt: now().toISOString() })

async function storeDocument(client: PoolClient, contractId: number, document: File): Promise<void> {
  await saveDocument(client, contractId, { name: document.name, content: Buffer.from(await document.arrayBuffer()) })
}

async function saveChanges(client: PoolClient, [before, after]: [Contract, Contract], authorId: number): Promise<void> {
  const signature = { contractId: after.id, authorId }
  if (after.version !== before.version) await updateContract(client, after)
  const added = <Item>(list: (contract: Contract) => Item[]) => list(after).slice(0, list(after).length - list(before).length)
  for (const amendment of added(({ amendments }) => amendments)) await insertAmendment(client, signature, amendment)
  for (const occurrence of added(({ occurrences }) => occurrences)) await insertOccurrence(client, signature, occurrence)
  for (const documentSignature of added(({ signatures }) => signatures)) await insertDocumentSignature(client, signature, documentSignature)
  for (const entry of added(({ history }) => history)) await insertHistoryEntry(client, signature, entry)
}

function changeContract(context: Context, { user, id, version }: Target, change: Change): Promise<Contract> {
  return transact(context.pool, async (client) => {
    await lockContract(client, id, user)
    const contract = await getContract(client, id, user)
    rejectClosedContract(contract)
    if (version !== undefined) rejectOutdatedVersion(contract, version)
    const changed = await change(contract, signAs(context, user), client)
    await saveChanges(client, [contract, changed], user.id)
    return getContract(client, id, user)
  })
}

async function resolveParties(client: PoolClient, { data, ownId }: { data: ContractInput; ownId?: number }, errors: FieldErrors): Promise<ContractParties> {
  const inspector = await lockInspector(client, data.inspectorId)
  rejectInvalidFields({
    ...errors,
    ...((await isNumberTaken(client, data.number, ownId)) && NUMBER_TAKEN),
    ...(!inspector && INSPECTOR_MISSING),
  })
  if (!inspector) throw createFieldsError(INSPECTOR_MISSING)
  const supplier = await ensureSupplier(client, { name: data.supplierName.trim(), cnpj: normalizeCnpj(data.supplierCnpj) })
  if (!supplier) throw createSupplierNotFoundError()
  return { inspector, supplier }
}

export async function createContract(context: Context, user: User, { data, document }: Submission): Promise<Contract> {
  const errors = {
    ...findContractErrors(data, dateInBrasilia(context.now())),
    ...(document ? await findDocumentErrors(document) : { document: 'Anexe o contrato em PDF.' }),
  }
  return transact(context.pool, async (client) => {
    const parties = await resolveParties(client, { data }, errors)
    const contract = buildContract(0, toContractFields(data, parties), signAs(context, user))
    const id = await insertContract(client, contract, parties.supplier.id)
    if (document) await storeDocument(client, id, document)
    for (const entry of contract.history) await insertHistoryEntry(client, { contractId: id, authorId: user.id }, entry)
    return getContract(client, id, user)
  })
}

export function reviseContractData(context: Context, target: Target, { data, document }: Submission): Promise<Contract> {
  return changeContract(context, target, async (contract, authorship, client) => {
    const errors = {
      ...findContractErrors(data, dateInBrasilia(context.now()), contract),
      ...findLockedFieldErrors(contract, data),
      ...(await findDocumentErrors(document)),
    }
    const parties = await resolveParties(client, { data, ownId: contract.id }, errors)
    if (document) await storeDocument(client, contract.id, document)
    const revision = {
      ...toContractFields(data, parties),
      document: document ? await describeDocument(document) : contract.document,
    }
    return reviseContract(contract, revision, authorship)
  })
}

export const addAmendment = (context: Context, target: Target, input: AmendmentInput) =>
  changeContract(context, { ...target, version: input.version }, (contract, authorship) => {
    rejectInvalidFields(findAmendmentErrors(contract, input))
    return amendContract(contract, input, authorship)
  })

export const addOccurrence = (context: Context, target: Target, input: OccurrenceInput) =>
  changeContract(context, target, (contract, authorship) => {
    rejectInvalidFields(findOccurrenceErrors(contract, input, dateInBrasilia(context.now())))
    return registerOccurrence(contract, input, authorship)
  })

export async function addSignature(context: Context, { ip, ...target }: Target & { ip: string }, input: SignatureInput): Promise<Contract> {
  rejectInvalidFields(findSignatureErrors(input, target.user.name))
  await confirmPassword(context, target.user, { password: input.password, ip })
  return changeContract(context, { ...target, version: input.version }, (contract, authorship) => {
    rejectUnsignableDocument(contract, target.user.id)
    return signDocument(contract, { user: target.user, mark: input.mark }, authorship)
  })
}

export const closeContract = (context: Context, target: Target, input: ClosureInput) =>
  changeContract(context, { ...target, version: input.version }, (contract, authorship) => {
    rejectInvalidFields(findClosureErrors(input))
    return terminateContract(contract, input.reason, authorship)
  })
