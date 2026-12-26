import assert from 'node:assert/strict'
import { before, test } from 'node:test'
import { MAX_PDF_BYTES } from '../../src/domain/documents.ts'
import type { Contract, ContractInput } from '../../src/domain/types.ts'
import { sendJson } from '../../src/services/http/request.ts'
import { createTestApis, enter, visit, type Api, type Visitor } from './api.ts'
import { TODAY } from './database.ts'

const apis = createTestApis()
let api: Api
let manager: Visitor
let inspector: Visitor
let open: Contract
let own: Contract
let input: ContractInput

before(async () => {
  api = await apis.start()
  manager = await enter(api, 'gestor')
  inspector = await enter(api, 'fiscal')
  open = await manager.portal.getContract((await manager.portal.listContracts({ status: 'active' })).items[0].id)
  own = await inspector.portal.getContract((await inspector.portal.listContracts({ status: 'active' })).items[0].id)
  input = {
    number: '900/2030', subject: 'Aquisição de ventiladores para escolas', supplierCnpj: '11222333000181', supplierName: 'Ventos do Sul Ltda.',
    valueInCents: 12_345, startDate: TODAY, endDate: '2027-12-26', inspectorId: own.inspectorId,
  }
})

async function assertRefused(response: Response, [status, kind, field]: [number, string, string?]) {
  const body = await response.json()
  assert.deepEqual([response.status, body.kind], [status, kind], JSON.stringify(body))
  assert.equal(typeof body.message, 'string')
  if (field) assert.equal(typeof body.fields[field], 'string', JSON.stringify(body))
}

const PDF = new File(['%PDF-1.7 demo'], 'contrato.pdf')

function contractForm(data: unknown, { document = PDF as File | null, version = undefined as unknown } = {}): RequestInit {
  const form = new FormData()
  if (version !== undefined) form.set('version', String(version))
  if (data !== undefined) form.set('data', typeof data === 'string' ? data : JSON.stringify(data))
  if (document) form.set('document', document)
  return { method: 'POST', body: form }
}

const without = (record: object, field: string) => Object.fromEntries(Object.entries(record).filter(([name]) => name !== field))

test('POST /api/session: refuses each wrong field', async () => {
  const right = { email: 'gestor@serraclara.test', password: 'any password', role: 'manager' }
  const attempts: [string, unknown][] = [['email', 1], ['email', undefined], ['email', 'a\0b'], ['password', null], ['role', 'admin'], ['role', undefined]]
  for (const [field, value] of attempts) {
    await assertRefused(await visit(api).send('/api/session', sendJson('POST', { ...right, [field]: value })), [422, 'validation', field])
  }
})

test('POST: broken, empty, huge or non-JSON bodies are refused without technical detail', async () => {
  const headers = { 'Content-Type': 'application/json' }
  const bodies: RequestInit[] = [
    { headers, body: '{"email":' },
    { headers, body: '' },
    { headers, body: '[]' },
    { headers, body: 'null' },
    { headers, body: JSON.stringify({ email: 'a'.repeat(70_000) }) },
    { headers: { 'Content-Type': 'text/xml' }, body: '<a/>' },
  ]
  for (const options of bodies) {
    const response = await visit(api).send('/api/session', { method: 'POST', ...options })
    assert.doesNotMatch(await response.clone().text(), /FST_|SyntaxError|JSON/)
    await assertRefused(response, [422, 'validation'])
  }
})

test('POST /api/contracts: refuses every missing or wrongly typed field', async () => {
  const wrong: [keyof ContractInput, unknown][] = [
    ['number', ''], ['number', 12], ['number', 'x'.repeat(41)], ['subject', 'curto'], ['subject', 'com nulo \0 no meio'],
    ['supplierCnpj', '11222333000180'], ['supplierName', 'A'], ['valueInCents', 0], ['valueInCents', -1], ['valueInCents', 1.5],
    ['valueInCents', '100'], ['valueInCents', 10_000_000_000_000], ['startDate', '2026-02-30'], ['startDate', '0026-01-04'], ['endDate', '2026-12-25'],
    ['endDate', TODAY], ['endDate', '26/12/2027'], ['inspectorId', 0], ['inspectorId', 99_999], ['inspectorId', 99_999_999_999], ['inspectorId', '2'],
  ]
  for (const field of Object.keys(input)) await assertRefused(await manager.send('/api/contracts', contractForm(without(input, field))), [422, 'validation', field])
  for (const [field, value] of wrong) {
    const response = await manager.send('/api/contracts', contractForm({ ...input, [field]: value }))
    await assertRefused(response, [422, 'validation', field])
  }
  const [managerUser] = (await manager.portal.listUsers()).filter(({ role }) => role === 'manager')
  await assertRefused(await manager.send('/api/contracts', contractForm({ ...input, inspectorId: managerUser.id })), [422, 'validation', 'inspectorId'])
})

test('POST /api/contracts: refuses unreadable forms and wrong files', async () => {
  await assertRefused(await manager.send('/api/contracts', sendJson('POST', input)), [422, 'validation'])
  await assertRefused(await manager.send('/api/contracts', contractForm(undefined)), [422, 'validation'])
  await assertRefused(await manager.send('/api/contracts', contractForm('{"number":')), [422, 'validation'])
  const files = [null, new File(['texto'], 'contrato.pdf', { type: 'application/pdf' }), new File([], 'contrato.pdf'), new File(['%PDF-', new Uint8Array(MAX_PDF_BYTES)], 'grande.pdf')]
  for (const document of files) await assertRefused(await manager.send('/api/contracts', contractForm(input, { document })), [422, 'validation', 'document'])
})

test('POST /api/contracts: nothing above was stored', async () => {
  assert.equal((await manager.portal.listContracts({ query: '900/2030' })).totalCount, 0)
})

test('PUT /api/contracts/{id}: needs a valid and current version', async () => {
  const put = (version?: unknown) => manager.send(`/api/contracts/${open.id}`, { ...contractForm(input, { version, document: null }), method: 'PUT' })
  await assertRefused(await put(), [422, 'validation', 'version'])
  await assertRefused(await put('abc'), [422, 'validation', 'version'])
  await assertRefused(await put(open.version + 1), [409, 'conflict'])
})

test('POST amendments: refuses unknown type and wrong values', async () => {
  const base = { version: open.version, justification: 'Continuidade do serviço contratado.' }
  const wrong: [string, object][] = [
    ['type', { type: 'other' }], ['type', {}],
    ['newEndDate', { type: 'term' }], ['newEndDate', { type: 'term', newEndDate: '2027-13-01' }], ['newEndDate', { type: 'term', newEndDate: open.endDate }],
    ['newEndDate', { type: 'term', newEndDate: open.startDate }],
    ['differenceInCents', { type: 'value', differenceInCents: 0 }], ['differenceInCents', { type: 'value', differenceInCents: '10' }],
    ['differenceInCents', { type: 'value', differenceInCents: 0.5 }], ['differenceInCents', { type: 'value', differenceInCents: -open.valueInCents }],
    ['percentage', { type: 'adjustment', percentage: 4.56789 }], ['percentage', { type: 'adjustment', percentage: 0 }],
    ['percentage', { type: 'adjustment', percentage: -100 }], ['percentage', { type: 'adjustment', percentage: 1_000.0001 }], ['percentage', { type: 'adjustment', percentage: null }],
    ['justification', { type: 'value', differenceInCents: 1, justification: 'curta' }], ['justification', { type: 'value', differenceInCents: 1, justification: 'nulo \0 no texto' }],
    ['version', { type: 'value', differenceInCents: 1, version: '1' }],
  ]
  for (const [field, change] of wrong) {
    await assertRefused(await manager.send(`/api/contracts/${open.id}/amendments`, sendJson('POST', { ...base, ...change })), [422, 'validation', field])
  }
  assert.equal((await manager.portal.getContract(open.id)).version, open.version)
})

test('POST occurrences: refuses unknown severity, wrong date and short text', async () => {
  const right = { severity: 'info', occurredOn: TODAY, description: 'Entrega conferida sem pendências.' }
  const wrong: [string, unknown][] = [
    ['severity', 'urgent'], ['severity', undefined], ['occurredOn', '2026-12-27'], ['occurredOn', '1999-01-01'], ['occurredOn', 'ontem'],
    ['description', 'curta'], ['description', 'x'.repeat(4_001)], ['description', 'nulo \0 no texto'],
  ]
  for (const [field, value] of wrong) {
    await assertRefused(await inspector.send(`/api/contracts/${own.id}/occurrences`, sendJson('POST', { ...right, [field]: value })), [422, 'validation', field])
  }
})

test('POST closure: needs version and reason', async () => {
  const close = (data: object) => manager.send(`/api/contracts/${open.id}/closure`, sendJson('POST', data))
  await assertRefused(await close({ version: open.version, reason: 'ok' }), [422, 'validation', 'reason'])
  await assertRefused(await close({ version: open.version }), [422, 'validation', 'reason'])
  await assertRefused(await close({ reason: 'Objeto entregue.' }), [422, 'validation', 'version'])
})

test('POST signatures: needs version, password and a mark that only draws or writes a name', async () => {
  const right = { version: open.version, password: 'any password', mark: { kind: 'typed', content: 'Marcos Tavares' } }
  const drawn = (content: string) => ({ kind: 'drawn', content })
  const wrong: [string, unknown][] = [
    ['version', undefined], ['password', undefined], ['password', ''], ['mark', undefined], ['mark', { kind: 'photo', content: 'x' }], ['mark', { kind: 'typed', content: ' ' }],
    ['mark', { kind: 'typed', content: 'x'.repeat(201) }], ['mark', drawn('')], ['mark', drawn('M1 1')], ['mark', drawn('M1 1L2 2"><script>')], ['mark', drawn(`M1 1${'L2 2'.repeat(5_000)}`)],
  ]
  const send = (id: number, data: object) => manager.send(`/api/contracts/${id}/signatures`, sendJson('POST', data))
  for (const [field, value] of wrong) await assertRefused(await send(open.id, { ...right, [field]: value }), [422, 'validation', field])
  await assertRefused(await send(99_999, right), [404, 'notFound'])
  assert.deepEqual((await manager.portal.getContract(open.id)).signatures, [])
})

test('PUT /api/session/password: refuses each wrong field', async () => {
  const right = { currentPassword: 'any password', password: 'another password' }
  const wrong: [string, unknown][] = [
    ['currentPassword', undefined], ['currentPassword', ''], ['currentPassword', 1], ['password', undefined], ['password', '1234567'], ['password', 'x'.repeat(129)], ['password', right.currentPassword],
  ]
  for (const [field, value] of wrong) await assertRefused(await manager.send('/api/session/password', sendJson('PUT', { ...right, [field]: value })), [422, 'validation', field])
})

test('POST /api/users: refuses each wrong field', async () => {
  const right = { name: 'Lia Campos', email: 'lia@serraclara.test', password: 'k7wp-3mxd-9rtq', role: 'inspector' }
  const wrong: [string, unknown][] = [
    ['name', 'L'], ['name', undefined], ['email', 'lia'], ['email', 'gestor@serraclara.test'], ['email', ' GESTOR@serraclara.test '],
    ['password', '1234567'], ['password', 'x'.repeat(129)], ['role', 'admin'],
  ]
  for (const [field, value] of wrong) await assertRefused(await manager.send('/api/users', sendJson('POST', { ...right, [field]: value })), [422, 'validation', field])
})

test('PUT /api/users and /api/suppliers: refuse each wrong field', async () => {
  const [person] = (await manager.portal.listUsers()).filter(({ role }) => role === 'inspector')
  const [supplier, other] = await manager.portal.searchSuppliers('')
  const users: [string, unknown][] = [['name', 'L'], ['name', undefined], ['email', 'lia'], ['email', ' GESTOR@serraclara.test '], ['role', 'admin'], ['role', undefined]]
  for (const [field, value] of users) {
    await assertRefused(await manager.send(`/api/users/${person.id}`, sendJson('PUT', { ...person, [field]: value })), [422, 'validation', field])
  }
  const suppliers: [string, unknown][] = [['name', 'A'], ['name', 1], ['name', 'nulo \0 no texto'], ['cnpj', '11222333000180'], ['cnpj', undefined], ['cnpj', other.cnpj]]
  for (const [field, value] of suppliers) {
    const body = { ...supplier, [field]: value }
    await assertRefused(await manager.send('/api/suppliers', sendJson('POST', { name: 'Brisa Nova Ltda.', cnpj: '45723174000110', [field]: value })), [422, 'validation', field])
    await assertRefused(await manager.send(`/api/suppliers/${supplier.id}`, sendJson('PUT', body)), [422, 'validation', field])
  }
  assert.deepEqual(await manager.portal.getSupplier(supplier.id), supplier)
})

test('GET filters: refuses values outside the contract', async () => {
  const wrong = [['status', 'other'], ['expiryRange', '45'], ['page', '0'], ['page', 'x'], ['supplierId', '-1'], ['inspectorId', '99999999999'], ['query', 'a'.repeat(201)], ['query', '\0']]
  for (const [name, value] of wrong) {
    await assertRefused(await manager.send(`/api/contracts?${new URLSearchParams({ [name]: value })}`), [422, 'validation', name])
  }
  await assertRefused(await manager.send('/api/contracts?query=a&query=b'), [422, 'validation', 'query'])
})

test('identifiers that are not a stored number answer notFound', async () => {
  for (const id of ['abc', '0', '-1', '1.5', '1e3', '99999', '99999999999999999999', "1'%20OR%201=1"]) {
    await assertRefused(await manager.send(`/api/contracts/${id}`), [404, 'notFound'])
    await assertRefused(await manager.send(`/api/contracts/${id}/document`), [404, 'notFound'])
    await assertRefused(await manager.send(`/api/suppliers/${id}`), [404, 'notFound'])
    for (const path of ['suppliers', 'users']) {
      await assertRefused(await manager.send(`/api/${path}/${id}`, sendJson('PUT', { name: 'Lia Campos', email: 'lia@serraclara.test', role: 'manager', cnpj: '45723174000110' })), [404, 'notFound'])
      await assertRefused(await manager.send(`/api/${path}/${id}`, { method: 'DELETE' }), [404, 'notFound'])
    }
  }
  await assertRefused(await manager.send('/api/nada'), [404, 'notFound'])
})

test('GET /api/session without a user answers the JSON null, and DELETE answers 204', async () => {
  const response = await visit(api).send('/api/session')
  assert.deepEqual([response.status, await response.text()], [200, 'null'])
  assert.equal((await visit(api).send('/api/session', { method: 'DELETE' })).status, 204)
})
