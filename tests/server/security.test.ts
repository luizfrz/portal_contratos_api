import assert from 'node:assert/strict'
import { before, test } from 'node:test'
import { MAX_PDF_BYTES } from '../../src/domain/documents.ts'
import { sendJson } from '../../src/services/http/request.ts'
import { enterFirstTime } from '../service/portal-contract.ts'
import { createTestApis, enter, ORIGIN, visit, type Api, type Visitor } from './api.ts'
import { PASSWORD, TODAY } from './database.ts'

const apis = createTestApis()
let api: Api
let manager: Visitor
let inspector: Visitor

before(async () => {
  api = await apis.start()
  manager = await enter(api, 'gestor')
  inspector = await enter(api, 'fiscal')
})

const signIn = (password: string, email = 'gestor@serraclara.test') => sendJson('POST', { email, password, role: 'manager' })

test('every route that needs a session refuses who has none', async () => {
  const routes = ['GET /dashboard', 'GET /contracts', 'GET /contracts/1', 'GET /contracts/1/document', 'POST /contracts', 'PUT /contracts/1',
    'POST /contracts/1/amendments', 'POST /contracts/1/occurrences', 'POST /contracts/1/closure', 'POST /contracts/1/signatures', 'GET /suppliers', 'GET /suppliers/1', 'GET /inspectors', 'GET /users', 'POST /users',
    'POST /suppliers', 'PUT /suppliers/1', 'DELETE /suppliers/1', 'PUT /users/1', 'DELETE /users/1', 'PUT /users/1/password', 'PUT /session/password']
  for (const route of routes) {
    const [method, path] = route.split(' ')
    const response = await visit(api).send(`/api${path}`, method === 'GET' ? {} : sendJson(method, {}))
    assert.deepEqual([response.status, (await response.json()).kind], [401, 'session'], route)
  }
})

test('writing from another origin, or without one, is refused', async () => {
  for (const origin of ['https://outro.test', 'null', `${ORIGIN}.outro.test`]) {
    const response = await manager.send('/api/session', { method: 'DELETE', headers: { Origin: origin } })
    assert.equal(response.status, 422, origin)
  }
  assert.equal((await fetch(`${api.address}/api/session`, { method: 'DELETE' })).status, 422)
  assert.ok(await manager.portal.getCurrentUser())
})

test('the cookie is protected, and the database keeps only the hash', async () => {
  const response = await visit(api).send('/api/session', signIn(PASSWORD))
  const [cookie] = response.headers.getSetCookie()
  for (const attribute of ['HttpOnly', 'Secure', 'SameSite=Strict', 'Path=/', 'Max-Age=28800']) assert.ok(cookie.includes(attribute), cookie)
  const token = cookie.split(';')[0].split('=')[1]
  const { rows } = await api.pool.query(`SELECT count(*) FROM sessions WHERE token_hash = sha256($1::bytea)`, [Buffer.from(token)])
  assert.equal(rows[0].count, 1)
  assert.deepEqual(Object.keys(await response.json()), ['id', 'name', 'email', 'role', 'mustChangePassword'])
})

test('an expired session and a signed out session stop working', async () => {
  const visitor = await enter(api, 'fiscal')
  const response = await visitor.send('/api/session', { method: 'DELETE' })
  assert.equal(response.status, 204)
  assert.equal(await visitor.portal.getCurrentUser(), null)
  const { pool, ...other } = await apis.start()
  const late = await enter({ pool, ...other }, 'gestor')
  await pool.query(`UPDATE sessions SET expires_at = now() - interval '1 second'`)
  assert.equal((await late.send('/api/dashboard')).status, 401)
})

test('the sixth wrong password in a row is blocked, and the right one waits too', async () => {
  const { send } = visit(api)
  const messages: string[] = []
  for (let attempt = 1; attempt <= 6; attempt++) messages.push((await (await send('/api/session', signIn('wrong password'))).json()).message)
  assert.ok(messages.slice(0, 5).every((message) => message.startsWith('E-mail, senha')))
  assert.match(messages[5], /^Muitas tentativas/)
  assert.match((await (await send('/api/session', signIn(PASSWORD))).json()).message, /^Muitas tentativas/)
  await api.pool.query(`UPDATE sign_in_attempts SET attempted_at = now() - interval '16 minutes'`)
  assert.equal((await send('/api/session', signIn(PASSWORD))).status, 200)
})

test('with the limit turned off, wrong passwords never block the right one', async () => {
  const { send } = visit(await apis.start({ hasSignInLimit: false }))
  for (let attempt = 1; attempt <= 7; attempt++) assert.match((await (await send('/api/session', signIn('wrong password'))).json()).message, /^E-mail, senha/)
  assert.equal((await send('/api/session', signIn(PASSWORD))).status, 200)
})

test('creating the own password ends the sessions opened with the provisional one, and wrong tries are limited', async () => {
  const fresh = await apis.start()
  const input = { name: 'Lia Campos', email: 'lia@serraclara.test', role: 'inspector', password: 'k7wp-3mxd-9rtq' } as const
  await (await enter(fresh, 'gestor')).portal.createUser(input)
  const [creator, person] = [visit(fresh), visit(fresh)]
  await creator.portal.signIn(input.email, input.password, input.role)
  await enterFirstTime(person.portal, input)
  assert.equal(await creator.portal.getCurrentUser(), null)
  assert.ok((await person.portal.getDashboard({})).today)
  const change = async () => (await person.send('/api/session/password', sendJson('PUT', { currentPassword: 'wrong password', password: 'another password' }))).json()
  for (let attempt = 1; attempt <= 5; attempt++) assert.ok((await change()).fields.currentPassword)
  assert.match((await change()).message, /^Muitas tentativas/)
})

test('the address sent by the portal counts only with the secret, so a stranger does not block the manager', async () => {
  const portalSecret = 'secret shared with the portal'
  const { send } = visit(await apis.start({ portalSecret }))
  const signInFrom = async (address: string, { password = 'wrong password', secret = portalSecret } = {}) => {
    const { headers, ...options } = signIn(password)
    return send('/api/session', { ...options, headers: { ...(headers as object), 'X-Portal-Client-Ip': address, 'X-Portal-Secret': secret } })
  }
  for (let attempt = 1; attempt <= 6; attempt++) await signInFrom('203.0.113.9')
  assert.match((await (await signInFrom('203.0.113.9', { password: PASSWORD })).json()).message, /^Muitas tentativas/)
  assert.equal((await signInFrom('198.51.100.7', { password: PASSWORD })).status, 200)
  const forge = async (attempt: number) => (await (await signInFrom(`198.51.100.${attempt}`, { secret: 'guess' })).json()).message
  for (let attempt = 1; attempt <= 5; attempt++) assert.match(await forge(attempt), /^E-mail, senha/)
  assert.match(await forge(6), /^Muitas tentativas/)
})

test('an address that is not an IP never breaks the sign in', async () => {
  for (const address of ['lixo', '', 'fe80::1%eth0', '1.2.3.4, lixo']) {
    const { headers, ...options } = signIn(PASSWORD)
    const response = await visit(await apis.start()).send('/api/session', { ...options, headers: { ...(headers as object), 'X-Forwarded-For': address } })
    assert.equal(response.status, 200, address)
  }
})

test('signing also blocks after five wrong passwords, and the block leaves no signature', async () => {
  const { portal, send } = await enter(await apis.start(), 'gestor')
  const { version } = await portal.getContract(1)
  const signAs = async (password: string) => (await send('/api/contracts/1/signatures', sendJson('POST', { version, mark: { kind: 'typed', content: 'Marcos Tavares' }, password }))).json()
  for (let attempt = 1; attempt <= 5; attempt++) assert.ok((await signAs('wrong password')).fields.password)
  assert.match((await signAs(PASSWORD)).message, /^Muitas tentativas/)
  assert.deepEqual((await portal.getContract(1)).signatures, [])
})

test('the inspector never reaches the contract of someone else', async () => {
  const mine = await inspector.portal.listContracts({})
  const all = [...(await manager.portal.listContracts({})).items, ...(await manager.portal.listContracts({ page: 2 })).items]
  const other = all.find(({ inspectorName }) => inspectorName !== mine.items[0].inspectorName)
  assert.ok(other)
  assert.ok(mine.totalCount < all.length)
  assert.equal((await inspector.send(`/api/contracts/${other.id}/document`)).status, 404)
  assert.equal((await inspector.send(`/api/contracts/${other.id}`)).status, 404)
  const occurrence = { severity: 'info', occurredOn: TODAY, description: 'Entrega conferida sem pendências.' }
  assert.equal((await inspector.send(`/api/contracts/${other.id}/occurrences`, sendJson('POST', occurrence))).status, 404)
  assert.equal((await inspector.portal.listContracts({ query: other.number })).totalCount, 0)
  const { rows } = await api.pool.query(`SELECT count(*) FROM contracts WHERE inspector_id = $1 AND closed_at IS NULL AND end_date >= $2`, [(await inspector.portal.getCurrentUser())?.id, TODAY])
  assert.equal((await inspector.portal.getDashboard({})).activeCount, rows[0].count)
})

test('deleting a person ends the session at once and keeps what they signed', async () => {
  const fresh = await apis.start()
  const { portal } = await enter(fresh, 'gestor')
  const input = { name: 'Lia Campos', email: 'lia@serraclara.test', role: 'manager', password: 'k7wp-3mxd-9rtq' } as const
  const person = await portal.createUser(input)
  const other = visit(fresh)
  await enterFirstTime(other.portal, input)
  const [{ id }] = (await portal.listContracts({ status: 'active' })).items
  const { version } = await portal.getContract(id)
  await other.portal.closeContract(id, { version, reason: 'Objeto entregue.' })
  await portal.deleteUser(person.id)
  assert.equal(await other.portal.getCurrentUser(), null)
  assert.equal((await portal.getContract(id)).history[0].authorName, 'Lia Campos')
})

test('the PDF comes back identical, with safe headers and an accented name', async () => {
  const [fiscal] = await manager.portal.listInspectors()
  const file = new File(['%PDF-1.7 ', new Uint8Array([0, 255, 13, 10])], 'licitação "São João"\r\n.pdf')
  const data = {
    number: '901/2030', subject: 'Aquisição de ventiladores para escolas', supplierCnpj: '11222333000181', supplierName: 'Ventos do Sul Ltda.',
    valueInCents: 100, startDate: TODAY, endDate: '2027-12-26', inspectorId: fiscal.id,
  }
  const contract = await manager.portal.createContract(data, file)
  const response = await manager.send(`/api/contracts/${contract.id}/document`)
  assert.deepEqual(new Uint8Array(await response.arrayBuffer()), new Uint8Array(await file.arrayBuffer()))
  assert.equal(response.headers.get('content-type'), 'application/pdf')
  assert.equal(response.headers.get('x-content-type-options'), 'nosniff')
  assert.match(response.headers.get('content-disposition') ?? '', /^inline; filename="[ -~]+"; filename\*=UTF-8''licita%C3%A7%C3%A3o/)
  assert.match(contract.document?.name ?? '', /^licitação "?.*São João/)
})

test('a file of the maximum size is accepted', async () => {
  const contract = await manager.portal.getContract((await manager.portal.listContracts({ query: '901/2030' })).items[0].id)
  const document = new File(['%PDF-', new Uint8Array(MAX_PDF_BYTES - 5)], 'cheio.pdf')
  const updated = await manager.portal.updateContract(contract.id, { version: contract.version, data: contract, document })
  assert.equal(updated.document?.name, 'cheio.pdf')
  assert.equal(updated.document.sizeInBytes, MAX_PDF_BYTES)
  assert.equal(updated.history[0].detail, 'Mudou: PDF.')
})

test('a large upload without a session still receives the reason', async () => {
  const form = new FormData()
  form.set('document', new File(['%PDF-', new Uint8Array(MAX_PDF_BYTES - 5)], 'cheio.pdf'))
  const response = await visit(api).send('/api/contracts', { method: 'POST', body: form })
  assert.deepEqual([response.status, (await response.json()).kind], [401, 'session'])
})

test('an internal failure hides the technical detail', async () => {
  const broken = await apis.start()
  const visitor = await enter(broken, 'gestor')
  await broken.pool.query('ALTER TABLE suppliers RENAME TO moved')
  const response = await visitor.send('/api/suppliers')
  assert.equal(response.status, 500)
  assert.deepEqual(await response.json(), { kind: 'connection', message: 'O portal está com um problema. Tente de novo em instantes.', fields: {} })
})

test('a new password from the manager ends the open sessions and the block of who was locked out', async () => {
  const fresh = await apis.start()
  const { portal, send } = await enter(fresh, 'gestor')
  const inspector = await enter(fresh, 'fiscal')
  const { id, email } = (await inspector.portal.getCurrentUser()) ?? assert.fail()
  for (let attempt = 1; attempt <= 6; attempt++) await visit(fresh).send('/api/session', signIn('wrong password', email))
  await portal.resetPassword(id, 'k7wp-3mxd-9rtq')
  assert.equal(await inspector.portal.getCurrentUser(), null)
  assert.equal((await visit(fresh).portal.signIn(email, 'k7wp-3mxd-9rtq', 'inspector')).mustChangePassword, true)
  assert.equal((await send('/api/users/1/password', sendJson('PUT', { password: 12345678 }))).status, 422)
})
