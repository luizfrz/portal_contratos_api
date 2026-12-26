import type { ClientBase } from 'pg'
import { describeSupplierRename, type Authorship } from '../../src/domain/contract-changes.ts'
import { buildSearchText } from '../../src/domain/search.ts'
import type { Supplier, SupplierInput, User } from '../../src/domain/types.ts'
import type { Queryable } from '../database/connect.ts'

export type SupplierContract = { id: number; number: string; subject: string }

const toRow = ({ name, cnpj }: SupplierInput) => [name, cnpj, buildSearchText({ number: '', subject: '', supplierName: name }).trim()]
const INSERT = 'INSERT INTO suppliers (name, cnpj, search_text) VALUES ($1, $2, $3)'

export async function insertSupplier(database: Queryable, fields: SupplierInput): Promise<Supplier> {
  return (await database.query<Supplier>(`${INSERT} RETURNING id, name, cnpj`, toRow(fields))).rows[0]
}

export async function ensureSupplier(client: ClientBase, fields: SupplierInput): Promise<Supplier | undefined> {
  await client.query(`${INSERT} ON CONFLICT (cnpj) DO NOTHING`, toRow(fields))
  return (await client.query<Supplier>('SELECT id, name, cnpj FROM suppliers WHERE cnpj = $1 FOR SHARE', [fields.cnpj])).rows[0]
}

export async function lockSupplier(client: ClientBase, id: number): Promise<Supplier | undefined> {
  return (await client.query<Supplier>('SELECT id, name, cnpj FROM suppliers WHERE id = $1 FOR UPDATE', [id])).rows[0]
}

export async function lockSupplierContracts(client: ClientBase, supplierId: number): Promise<SupplierContract[]> {
  const { rows } = await client.query<SupplierContract>(
    'SELECT id, number, subject FROM contracts WHERE supplier_id = $1 ORDER BY id FOR NO KEY UPDATE',
    [supplierId],
  )
  return rows
}

export async function isCnpjTaken(database: Queryable, cnpj: string, ownId = 0): Promise<boolean> {
  return (await database.query('SELECT FROM suppliers WHERE cnpj = $1 AND id <> $2', [cnpj, ownId])).rowCount !== 0
}

export async function updateSupplier(client: ClientBase, { id, ...fields }: Supplier): Promise<void> {
  await client.query('UPDATE suppliers SET name = $1, cnpj = $2, search_text = $3 WHERE id = $4', [...toRow(fields), id])
}

export async function renameInContracts(client: ClientBase, contracts: SupplierContract[], supplierName: string): Promise<void> {
  await client.query(
    `UPDATE contracts c SET search_text = renamed.search_text
     FROM unnest($1::integer[], $2::text[]) AS renamed (id, search_text) WHERE c.id = renamed.id`,
    [contracts.map(({ id }) => id), contracts.map((contract) => buildSearchText({ ...contract, supplierName }))],
  )
}

type Rename = { contracts: SupplierContract[]; previousName: string; author: User; createdAt: Authorship['createdAt'] }

export async function insertRenameHistory(client: ClientBase, { contracts, previousName, author, createdAt }: Rename): Promise<void> {
  await client.query(
    `INSERT INTO history_entries (contract_id, action, detail, author_id, created_at)
     SELECT contract_id, $2, $3, $4, $5 FROM unnest($1::integer[]) AS contract_id`,
    [contracts.map(({ id }) => id), ...describeSupplierRename(previousName), author.id, createdAt],
  )
}

export const deleteSupplier = (database: Queryable, id: number) => database.query('DELETE FROM suppliers WHERE id = $1', [id])
