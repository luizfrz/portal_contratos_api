import assert from 'node:assert/strict'
import { test } from 'node:test'
import { migrate } from '../../server/database/migrate.ts'
import { seed } from '../../server/database/seed.ts'
import { buildSeed } from '../../src/services/mock/build-seed.ts'
import { createTestDatabase, PASSWORD, TODAY } from './database.ts'

const testDatabase = createTestDatabase()
const database = () => testDatabase.client
const failsWith = (code: string, constraint?: string) => (error: unknown) => {
  assert.ok(error instanceof Error && 'code' in error && 'constraint' in error, String(error))
  assert.equal(error.code, code, error.message)
  if (constraint) assert.equal(error.constraint, constraint)
  return true
}
const UNIQUE = '23505'
const CHECK = '23514'
const RAISED = 'P0001'

const copyContract = (changes: Record<string, string>) => {
  const row = {
    number: `'900/2030'`, subject: 'subject', supplier_id: 'supplier_id', inspector_id: 'inspector_id',
    value_in_cents: '100', initial_value_in_cents: '100', start_date: `'2026-01-01'`, end_date: `'2027-01-01'`,
    initial_end_date: `'2027-01-01'`, closed_at: 'NULL', closure_reason: 'NULL', search_text: 'search_text', ...changes,
  }
  return database().query(`INSERT INTO contracts (${Object.keys(row)}) SELECT ${Object.values(row)} FROM contracts ORDER BY id LIMIT 1`)
}

test('migrate: running again applies nothing', async () => {
  assert.deepEqual(await migrate(database()), [])
})

test('seed: stores every contract, record and PDF', async () => {
  const { contracts } = buildSeed(TODAY)
  const { rows } = await database().query(`
    SELECT (SELECT count(*) FROM contracts) AS contracts, (SELECT sum(value_in_cents) FROM contracts) AS total,
      (SELECT count(*) FROM amendments) AS amendments, (SELECT count(*) FROM occurrences) AS occurrences,
      (SELECT count(*) FROM history_entries) AS history,
      (SELECT count(*) FROM documents WHERE substring(content FROM 1 FOR 5) = '%PDF-'::bytea) AS documents`)
  assert.deepEqual(rows[0], {
    contracts: contracts.length,
    total: contracts.reduce((total, { valueInCents }) => total + valueInCents, 0),
    amendments: contracts.flatMap(({ amendments }) => amendments).length,
    occurrences: contracts.flatMap(({ occurrences }) => occurrences).length,
    history: contracts.flatMap(({ history }) => history).length,
    documents: contracts.length,
  })
})

test('seed: refuses a database that already has data', async () => {
  await assert.rejects(seed(database(), TODAY, PASSWORD), /já tem dados/)
})

test('types: dates stay as text and numbers never lose precision', async () => {
  const { rows } = await database().query(`SELECT '2026-12-26'::date AS day, 4.5600::numeric(8, 4) AS percentage, 9999999999999::bigint AS cents`)
  assert.deepEqual(rows[0], { day: '2026-12-26', percentage: 4.56, cents: 9_999_999_999_999 })
  await assert.rejects(database().query('SELECT 9007199254740993::bigint'), RangeError)
  assert.equal((await database().query('SELECT 1 AS alive')).rows[0].alive, 1)
})

test('contracts: the number is unique regardless of case', async () => {
  await copyContract({ number: `'Praça-1'` })
  await assert.rejects(copyContract({ number: `'PRAÇA-1'` }), failsWith(UNIQUE, 'contracts_number_key'))
})

test('contracts: refuses wrong term, value and closure', async () => {
  await assert.rejects(copyContract({ end_date: `'2026-01-01'` }), failsWith(CHECK, 'contracts_term_check'))
  await assert.rejects(copyContract({ value_in_cents: '0' }), failsWith(CHECK, 'contracts_value_in_cents_check'))
  await assert.rejects(copyContract({ closed_at: 'now()' }), failsWith(CHECK, 'contracts_closure_check'))
})

test('directory: e-mail and CNPJ are unique, and the role is a known one', async () => {
  const insertUser = (email: string, role: string) => database().query(`INSERT INTO users (name, email, role, password_hash) VALUES ($1, $2, $3, 'hash')`, ['Ana', email, role])
  await assert.rejects(insertUser('gestor@serraclara.test', 'manager'), failsWith(UNIQUE, 'users_email_key'))
  await assert.rejects(insertUser('Ana@serraclara.test', 'manager'), failsWith(CHECK, 'users_email_check'))
  await assert.rejects(insertUser('ana@serraclara.test', 'admin'), failsWith(CHECK, 'users_role_check'))
  const repeated = database().query('INSERT INTO suppliers (name, cnpj, search_text) SELECT name, cnpj, search_text FROM suppliers LIMIT 1')
  await assert.rejects(repeated, failsWith(UNIQUE, 'suppliers_cnpj_key'))
})

test('occurrences: refuses an unknown severity', async () => {
  const insertion = database().query(`INSERT INTO occurrences (contract_id, severity, occurred_on, description, author_id, created_at)
    SELECT contract_id, 'urgent', occurred_on, description, author_id, created_at FROM occurrences LIMIT 1`)
  await assert.rejects(insertion, failsWith(CHECK, 'occurrences_severity_check'))
})

for (const table of ['amendments', 'occurrences', 'history_entries', 'document_signatures']) {
  test(`${table}: accepts only insertion`, async () => {
    await assert.rejects(database().query(`UPDATE ${table} SET author_id = author_id`), failsWith(RAISED))
    await assert.rejects(database().query(`DELETE FROM ${table}`), failsWith(RAISED))
    await assert.rejects(database().query(`TRUNCATE ${table}`), failsWith(RAISED))
  })
}

test('contracts: truncating them cannot erase the history', async () => {
  await assert.rejects(database().query('TRUNCATE contracts CASCADE'), failsWith(RAISED))
})
