import type { ClientBase } from 'pg'
import { buildSearchText } from '../../src/domain/search.ts'
import type { Amendment, Contract, HistoryEntry, Occurrence, Supplier, User } from '../../src/domain/types.ts'
import { insertRow } from './insert-row.ts'

export type Signature = { contractId: number; authorId: number }

const sign = ({ contractId, authorId }: Signature, { createdAt }: { createdAt: string }) => ({
  contract_id: contractId,
  author_id: authorId,
  created_at: createdAt,
})

const toRow = (contract: Contract) => ({
  number: contract.number,
  subject: contract.subject,
  inspector_id: contract.inspectorId,
  value_in_cents: contract.valueInCents,
  initial_value_in_cents: contract.initialValueInCents,
  start_date: contract.startDate,
  end_date: contract.endDate,
  initial_end_date: contract.initialEndDate,
  closed_at: contract.closedAt,
  closure_reason: contract.closureReason,
  version: contract.version,
  search_text: buildSearchText(contract),
})

export async function ensureSupplier(client: ClientBase, { name, cnpj }: Omit<Supplier, 'id'>): Promise<Supplier> {
  await client.query('INSERT INTO suppliers (name, cnpj, search_text) VALUES ($1, $2, $3) ON CONFLICT (cnpj) DO NOTHING', [
    name, cnpj, buildSearchText({ number: '', subject: '', supplierName: name }).trim(),
  ])
  const { rows } = await client.query<Supplier>('SELECT id, name, cnpj FROM suppliers WHERE cnpj = $1', [cnpj])
  return rows[0]
}

export const insertContract = (client: ClientBase, contract: Contract, supplierId: number) =>
  insertRow(client, 'contracts', { ...toRow(contract), supplier_id: supplierId })

export async function updateContract(client: ClientBase, contract: Contract): Promise<void> {
  const row = toRow(contract)
  const assignments = Object.keys(row).map((column, index) => `${column} = $${index + 3}`)
  await client.query(
    `UPDATE contracts SET supplier_id = (SELECT id FROM suppliers WHERE cnpj = $2), ${assignments} WHERE id = $1`,
    [contract.id, contract.supplierCnpj, ...Object.values(row)],
  )
}

export async function saveDocument(client: ClientBase, contractId: number, file: { name: string; content: Buffer }): Promise<void> {
  await client.query(
    `INSERT INTO documents (contract_id, name, content) VALUES ($1, $2, $3)
     ON CONFLICT (contract_id) DO UPDATE SET name = excluded.name, content = excluded.content`,
    [contractId, file.name, file.content],
  )
}

export const insertAmendment = (client: ClientBase, signature: Signature, amendment: Amendment) =>
  insertRow(client, 'amendments', {
    ...sign(signature, amendment),
    sequence: amendment.sequence,
    type: amendment.type,
    percentage: amendment.percentage,
    previous_value_in_cents: amendment.previousValueInCents,
    new_value_in_cents: amendment.newValueInCents,
    previous_end_date: amendment.previousEndDate,
    new_end_date: amendment.newEndDate,
    justification: amendment.justification,
  })

export const insertOccurrence = (client: ClientBase, signature: Signature, occurrence: Occurrence) =>
  insertRow(client, 'occurrences', {
    ...sign(signature, occurrence),
    severity: occurrence.severity,
    occurred_on: occurrence.occurredOn,
    description: occurrence.description,
  })

export const insertHistoryEntry = (client: ClientBase, signature: Signature, entry: HistoryEntry) =>
  insertRow(client, 'history_entries', { ...sign(signature, entry), action: entry.action, detail: entry.detail })

export async function findInspector(client: ClientBase, id: number): Promise<Pick<User, 'id' | 'name'> | undefined> {
  const { rows } = await client.query<Pick<User, 'id' | 'name'>>(`SELECT id, name FROM users WHERE id = $1 AND role = 'inspector'`, [id])
  return rows[0]
}

export async function isNumberTaken(client: ClientBase, number: string, ownId = 0): Promise<boolean> {
  const { rowCount } = await client.query(
    `SELECT FROM contracts WHERE lower(number COLLATE "pt-BR-x-icu") = lower($1 COLLATE "pt-BR-x-icu") AND id <> $2`,
    [number.trim(), ownId],
  )
  return rowCount !== 0
}
