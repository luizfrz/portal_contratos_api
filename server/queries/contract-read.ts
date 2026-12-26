import type { ClientBase } from 'pg'
import type { Contract, User } from '../../src/domain/types.ts'
import type { Queryable } from '../database/connect.ts'

export type StoredDocument = { name: string; content: Buffer }

export const inspectorScope = ({ id, role }: User) => (role === 'manager' ? null : id)
const VISIBLE = 'c.id = $1 AND ($2::integer IS NULL OR c.inspector_id = $2)'
const isoText = (column: string) => `to_char(${column} AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')`

const listRecords = (table: string, fields: string) => `(
  SELECT coalesce(json_agg(json_build_object('id', r.id, ${fields}, 'authorName', a.name, 'createdAt', ${isoText('r.created_at')}) ORDER BY r.id DESC), '[]')
  FROM ${table} r JOIN users a ON a.id = r.author_id WHERE r.contract_id = c.id
)`

export const SUMMARY_COLUMNS = `
  c.id, c.number, c.subject, s.name AS "supplierName", i.name AS "inspectorName", c.value_in_cents AS "valueInCents",
  c.start_date AS "startDate", c.end_date AS "endDate", ${isoText('c.closed_at')} AS "closedAt"`

export const CONTRACT_TABLES = 'contracts c JOIN suppliers s ON s.id = c.supplier_id JOIN users i ON i.id = c.inspector_id'

const FIND_CONTRACT = `
  SELECT ${SUMMARY_COLUMNS}, s.cnpj AS "supplierCnpj", c.inspector_id AS "inspectorId",
    c.initial_value_in_cents AS "initialValueInCents", c.initial_end_date AS "initialEndDate",
    c.closure_reason AS "closureReason", c.version,
    (SELECT json_build_object('name', d.name, 'sizeInBytes', d.size_in_bytes, 'sha256', encode(d.sha256, 'hex')) FROM documents d WHERE d.contract_id = c.id) AS document,
    ${listRecords('document_signatures', `'mark', json_build_object('kind', r.mark_kind, 'content', r.mark_content),
      'documentSha256', encode(r.document_sha256, 'hex'), 'authorId', r.author_id, 'authorRole', r.author_role`)} AS signatures,
    ${listRecords('amendments', `'sequence', r.sequence, 'type', r.type, 'percentage', r.percentage,
      'previousValueInCents', r.previous_value_in_cents, 'newValueInCents', r.new_value_in_cents,
      'previousEndDate', r.previous_end_date, 'newEndDate', r.new_end_date, 'justification', r.justification`)} AS amendments,
    ${listRecords('occurrences', `'severity', r.severity, 'occurredOn', r.occurred_on, 'description', r.description`)} AS occurrences,
    ${listRecords('history_entries', `'action', r.action, 'detail', r.detail`)} AS history
  FROM ${CONTRACT_TABLES} WHERE ${VISIBLE}`

export async function findContract(database: Queryable, id: number, user: User): Promise<Contract | undefined> {
  const { rows } = await database.query<Contract>(FIND_CONTRACT, [id, inspectorScope(user)])
  return rows[0]
}

export async function lockContract(client: ClientBase, id: number, user: User): Promise<void> {
  await client.query(`SELECT FROM contracts c WHERE ${VISIBLE} FOR UPDATE`, [id, inspectorScope(user)])
}

export async function findDocument(database: Queryable, id: number, user: User): Promise<StoredDocument | undefined> {
  const { rows } = await database.query<StoredDocument>(
    `SELECT d.name, d.content FROM documents d JOIN contracts c ON c.id = d.contract_id WHERE ${VISIBLE}`,
    [id, inspectorScope(user)],
  )
  return rows[0]
}

export async function isNumberTaken(database: Queryable, number: string, ownId = 0): Promise<boolean> {
  const { rowCount } = await database.query(
    `SELECT FROM contracts WHERE lower(number COLLATE "pt-BR-x-icu") = lower($1 COLLATE "pt-BR-x-icu") AND id <> $2`,
    [number.trim(), ownId],
  )
  return rowCount !== 0
}
