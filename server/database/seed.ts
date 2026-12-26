import type { ClientBase } from 'pg'
import type { Contract } from '../../src/domain/types.ts'
import { buildSeed } from '../../src/services/mock/build-seed.ts'
import {
  insertAmendment, insertContract, insertHistoryEntry, insertOccurrence, saveDocument,
} from '../queries/contract-write.ts'
import { insertSupplier } from '../queries/supplier-write.ts'
import { insertUser } from '../queries/users.ts'
import { hashPassword } from '../security/password.ts'
import { inTransaction } from './connect.ts'
import { buildExamplePdf } from './example-pdf.ts'

type Ids = Map<string, number>

function requireId(ids: Ids, key: string): number {
  const id = ids.get(key)
  if (id === undefined) throw new Error(`Seed refers to a missing record: ${key}`)
  return id
}

async function seedContract(client: ClientBase, contract: Contract, { userIds, supplierIds }: { userIds: Ids; supplierIds: Ids }): Promise<void> {
  const inspectorId = requireId(userIds, contract.inspectorName)
  const contractId = await insertContract(client, { ...contract, inspectorId }, requireId(supplierIds, contract.supplierCnpj))
  const signAs = (authorName: string) => ({ contractId, authorId: requireId(userIds, authorName) })
  const name = contract.document?.name ?? 'contrato.pdf'
  await saveDocument(client, contractId, { name, content: buildExamplePdf(`Contrato ${contract.number}`) })
  for (const amendment of contract.amendments.toReversed()) await insertAmendment(client, signAs(amendment.authorName), amendment)
  for (const occurrence of contract.occurrences.toReversed()) await insertOccurrence(client, signAs(occurrence.authorName), occurrence)
  for (const entry of contract.history.toReversed()) await insertHistoryEntry(client, signAs(entry.authorName), entry)
}

export async function seed(client: ClientBase, today: string, password: string): Promise<void> {
  const { users, suppliers, contracts } = buildSeed(today)
  await inTransaction(client, async () => {
    const { rowCount } = await client.query('SELECT FROM users LIMIT 1')
    if (rowCount) throw new Error('O banco já tem dados. Os exemplos só entram em um banco vazio.')
    const userIds: Ids = new Map()
    for (const user of users) userIds.set(user.name, (await insertUser(client, { ...user, passwordHash: await hashPassword(password), mustChangePassword: false })).id)
    const supplierIds: Ids = new Map()
    for (const supplier of suppliers) supplierIds.set(supplier.cnpj, (await insertSupplier(client, supplier)).id)
    for (const contract of contracts) await seedContract(client, contract, { userIds, supplierIds })
  })
}
