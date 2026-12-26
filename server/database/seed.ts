import type { ClientBase } from 'pg'
import type { Contract } from '../../src/domain/types.ts'
import { normalizeText } from '../../src/domain/search.ts'
import { buildSeed } from '../../src/services/mock/build-seed.ts'
import { inTransaction } from './connect.ts'
import { buildExamplePdf } from './example-pdf.ts'

type Ids = Map<string, number>
type Directory = { userIds: Ids; supplierIds: Ids }

async function insertRow(client: ClientBase, table: string, row: Record<string, unknown>): Promise<number> {
  const columns = Object.keys(row)
  const placeholders = columns.map((_, index) => `$${index + 1}`)
  const { rows } = await client.query(`INSERT INTO ${table} (${columns}) VALUES (${placeholders}) RETURNING *`, Object.values(row))
  return rows[0].id
}

function requireId(ids: Ids, key: string): number {
  const id = ids.get(key)
  if (id === undefined) throw new Error(`Seed refers to a missing record: ${key}`)
  return id
}

function insertContract(client: ClientBase, contract: Contract, { userIds, supplierIds }: Directory): Promise<number> {
  return insertRow(client, 'contracts', {
    number: contract.number,
    subject: contract.subject,
    supplier_id: requireId(supplierIds, contract.supplierCnpj),
    inspector_id: requireId(userIds, contract.inspectorName),
    value_in_cents: contract.valueInCents,
    initial_value_in_cents: contract.initialValueInCents,
    start_date: contract.startDate,
    end_date: contract.endDate,
    initial_end_date: contract.initialEndDate,
    closed_at: contract.closedAt,
    closure_reason: contract.closureReason,
    version: contract.version,
    search_text: normalizeText([contract.number, contract.subject, contract.supplierName].join('\n')),
  })
}

async function insertRecords(client: ClientBase, contract: Contract & { id: number }, userIds: Ids): Promise<void> {
  const sign = ({ authorName, createdAt }: { authorName: string; createdAt: string }) => ({
    contract_id: contract.id,
    author_id: requireId(userIds, authorName),
    created_at: createdAt,
  })
  for (const amendment of contract.amendments.toReversed()) {
    await insertRow(client, 'amendments', {
      ...sign(amendment),
      sequence: amendment.sequence,
      type: amendment.type,
      percentage: amendment.percentage,
      previous_value_in_cents: amendment.previousValueInCents,
      new_value_in_cents: amendment.newValueInCents,
      previous_end_date: amendment.previousEndDate,
      new_end_date: amendment.newEndDate,
      justification: amendment.justification,
    })
  }
  for (const occurrence of contract.occurrences.toReversed()) {
    const { severity, occurredOn, description } = occurrence
    await insertRow(client, 'occurrences', { ...sign(occurrence), severity, occurred_on: occurredOn, description })
  }
  for (const entry of contract.history.toReversed()) {
    await insertRow(client, 'history_entries', { ...sign(entry), action: entry.action, detail: entry.detail })
  }
}

export async function seed(client: ClientBase, today: string): Promise<void> {
  const { users, suppliers, contracts } = buildSeed(today)
  await inTransaction(client, async () => {
    const { rowCount } = await client.query('SELECT FROM users LIMIT 1')
    if (rowCount) throw new Error('O banco já tem dados. Os exemplos só entram em um banco vazio.')
    const directory: Directory = { userIds: new Map(), supplierIds: new Map() }
    for (const { name, email, role } of users) {
      directory.userIds.set(name, await insertRow(client, 'users', { name, email, role }))
    }
    for (const { name, cnpj } of suppliers) {
      directory.supplierIds.set(cnpj, await insertRow(client, 'suppliers', { name, cnpj, search_text: normalizeText(name) }))
    }
    for (const contract of contracts) {
      const id = await insertContract(client, contract, directory)
      const name = contract.document?.name ?? 'contrato.pdf'
      await insertRow(client, 'documents', { contract_id: id, name, content: buildExamplePdf(`Contrato ${contract.number}`) })
      await insertRecords(client, { ...contract, id }, directory.userIds)
    }
  })
}
