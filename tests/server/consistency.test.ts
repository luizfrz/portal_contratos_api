import assert from 'node:assert/strict'
import { test } from 'node:test'
import { matchesQuery } from '../../src/domain/search.ts'
import type { Contract, ContractInput } from '../../src/domain/types.ts'
import { ServiceError } from '../../src/services/types.ts'
import { enterFirstTime } from '../service/portal-contract.ts'
import { createTestApis, enter, visit, type Api, type Visitor } from './api.ts'
import { TODAY } from './database.ts'

const apis = createTestApis()
const PDF = new File(['%PDF-1.7 demo'], 'contrato.pdf')
const JUSTIFICATION = 'Continuidade do serviço contratado.'

async function buildInput({ portal }: Visitor, changes: Partial<ContractInput> = {}): Promise<ContractInput> {
  const [inspector] = await portal.listInspectors()
  return {
    number: '900/2030', subject: 'Aquisição de ventiladores para escolas', supplierCnpj: '11222333000181', supplierName: 'Ventos do Sul Ltda.',
    valueInCents: 100_000, startDate: TODAY, endDate: '2027-12-26', inspectorId: inspector.id, ...changes,
  }
}

const countOutcomes = (results: PromiseSettledResult<unknown>[]) => {
  const kinds = results.map((result) => (result.status === 'fulfilled' ? 'saved' : result.reason instanceof ServiceError ? result.reason.kind : String(result.reason)))
  return Object.fromEntries([...Map.groupBy(kinds, (kind) => kind)].map(([kind, group]) => [kind, group.length]))
}

const enterBoth = async (api: Api) => ({ manager: await enter(api, 'gestor'), inspector: await enter(api, 'fiscal') })

test('ten equal amendments sent together are applied once', async () => {
  const { portal } = await enter(await apis.start(), 'gestor')
  const { id, version, valueInCents, amendments } = await portal.getContract(1)
  const input = { type: 'value', differenceInCents: 100, version, justification: JUSTIFICATION } as const
  const results = await Promise.allSettled(Array.from({ length: 10 }, () => portal.addAmendment(id, input)))
  assert.deepEqual(countOutcomes(results), { saved: 1, conflict: 9 })
  const after = await portal.getContract(id)
  assert.deepEqual([after.valueInCents, after.amendments.length, after.version], [valueInCents + 100, amendments.length + 1, version + 1])
})

test('five equal signatures sent together are stored once', async () => {
  const { portal } = await enter(await apis.start(), 'gestor')
  const { version } = await portal.getContract(1)
  const results = await Promise.allSettled(Array.from({ length: 5 }, () => portal.signDocument(1, { version, mark: { kind: 'typed', content: 'Marcos Tavares' }, password: 'any password' })))
  assert.deepEqual(countOutcomes(results), { saved: 1, validation: 4 })
  assert.equal((await portal.getContract(1)).signatures.length, 1)
})

test('an occurrence never enters after the closure', async () => {
  const { manager, inspector } = await enterBoth(await apis.start())
  const { items } = await inspector.portal.listContracts({ status: 'active' })
  for (const { id } of items) {
    const { version, occurrences } = await manager.portal.getContract(id)
    const record = () => inspector.portal.addOccurrence(id, { severity: 'info', occurredOn: TODAY, description: 'Entrega conferida sem pendências.' })
    const results = await Promise.allSettled([record(), manager.portal.closeContract(id, { version, reason: 'Objeto entregue.' }), record()])
    assert.equal(results[1].status, 'fulfilled')
    const { history, occurrences: saved } = await manager.portal.getContract(id)
    assert.equal(history[0].action, 'Contrato encerrado.')
    assert.equal(saved.length - occurrences.length, results.filter(({ status }) => status === 'fulfilled').length - 1)
  }
})

test('simultaneous registrations: one number and one e-mail, but a shared supplier', async () => {
  const visitor = await enter(await apis.start(), 'gestor')
  const input = await buildInput(visitor)
  const sameNumber = await Promise.allSettled(Array.from({ length: 5 }, () => visitor.portal.createContract(input, PDF)))
  assert.deepEqual(countOutcomes(sameNumber), { saved: 1, validation: 4 })
  const refused = sameNumber.find((result) => result.status === 'rejected')
  assert.deepEqual(Object.keys(refused?.reason.fields), ['number'])

  const newSupplier = { supplierCnpj: '45723174000110', supplierName: 'Brisa Nova Ltda.' }
  const sameSupplier = await Promise.allSettled(['a', 'b', 'c', 'd'].map((number) => visitor.portal.createContract({ ...input, ...newSupplier, number }, PDF)))
  assert.deepEqual(countOutcomes(sameSupplier), { saved: 4 })
  assert.equal((await visitor.portal.searchSuppliers('45723174000110')).length, 1)

  const user = { name: 'Lia Campos', email: 'lia@serraclara.test', password: 'k7wp-3mxd-9rtq', role: 'inspector' } as const
  assert.deepEqual(countOutcomes(await Promise.allSettled([1, 2, 3].map(() => visitor.portal.createUser(user)))), { saved: 1, validation: 2 })
})

test('two managers deleting each other never leave the portal without one', async () => {
  const api = await apis.start()
  const first = await enter(api, 'gestor')
  const input = { name: 'Lia Campos', email: 'lia@serraclara.test', password: 'k7wp-3mxd-9rtq', role: 'manager' } as const
  const { id } = await first.portal.createUser(input)
  const second = visit(api)
  await enterFirstTime(second.portal, input)
  const own = await first.portal.getCurrentUser()
  assert.ok(own)
  const results = await Promise.allSettled([first.portal.deleteUser(id), second.portal.deleteUser(own.id)])
  assert.equal(results.filter(({ status }) => status === 'fulfilled').length, 1)
})

test('deleting and registering together: a contract never loses its company or its inspector', async () => {
  const visitor = await enter(await apis.start(), 'gestor')
  const { portal } = visitor
  const outcomes = await Promise.all(Array.from({ length: 6 }, async (_, index) => {
    const supplier = await portal.createSupplier({ name: `Brisa ${index} Ltda.`, cnpj: '45723174000110' }).catch(async () => (await portal.searchSuppliers('45723174000110'))[0])
    const inspector = await portal.createUser({ name: 'Lia Campos', email: `lia${index}@serraclara.test`, password: 'k7wp-3mxd-9rtq', role: 'inspector' })
    const input = await buildInput(visitor, { number: `91${index}/2030`, supplierCnpj: supplier?.cnpj ?? '45723174000110', inspectorId: inspector.id })
    const [created, deleted, deletedPerson] = await Promise.allSettled([portal.createContract(input, PDF), supplier ? portal.deleteSupplier(supplier.id) : null, portal.deleteUser(inspector.id)])
    for (const result of [created, deleted, deletedPerson]) assert.ok(result.status === 'fulfilled' || result.reason.kind !== 'connection', String(result.status))
    return { isCreated: created.status === 'fulfilled', isPersonDeleted: deletedPerson.status === 'fulfilled' }
  }))
  for (const { isCreated, isPersonDeleted } of outcomes) assert.notEqual(isCreated, isPersonDeleted)
})

test('renaming a company while its contracts change neither fails nor loses a change', async () => {
  const { portal } = await enter(await apis.start(), 'gestor')
  const { id, supplierCnpj, version, amendments } = await portal.getContract(1)
  const [supplier] = await portal.searchSuppliers(supplierCnpj)
  await Promise.all([
    portal.updateSupplier(supplier.id, { ...supplier, name: 'Ventania Ltda.' }),
    portal.addAmendment(id, { type: 'value', differenceInCents: 100, version, justification: JUSTIFICATION }),
    portal.updateSupplier(supplier.id, { ...supplier, name: 'Ventania Dois Ltda.' }),
  ])
  const after = await portal.getContract(id)
  assert.equal(after.amendments.length, amendments.length + 1)
  assert.match(after.supplierName, /^Ventania/)
  const { items } = await portal.listContracts({ query: after.supplierName })
  assert.ok(items.some((item) => item.id === id))
})

test('a failure in the middle leaves no contract, supplier or amendment behind', async () => {
  const api = await apis.start()
  const visitor = await enter(api, 'gestor')
  const input = await buildInput(visitor)
  const before = await visitor.portal.getContract(1)
  await api.pool.query('ALTER TABLE history_entries ADD CONSTRAINT stop CHECK (false) NOT VALID')
  await assert.rejects(visitor.portal.createContract(input, PDF), { kind: 'connection' })
  await assert.rejects(visitor.portal.addAmendment(1, { type: 'value', differenceInCents: 1, version: before.version, justification: JUSTIFICATION }), { kind: 'connection' })
  assert.equal((await visitor.portal.listContracts({ query: input.number })).totalCount, 0)
  assert.equal((await visitor.portal.searchSuppliers(input.supplierCnpj)).length, 0)
  assert.deepEqual(await visitor.portal.getContract(1), before)
})

test('today is the date in Brasilia, even when UTC is already on the next day', async () => {
  const { portal } = await enter(await apis.start({ now: () => new Date('2026-12-27T02:30:00Z') }), 'gestor')
  assert.equal((await portal.getDashboard({})).today, TODAY)
  const later = await enter(await apis.start({ now: () => new Date('2026-12-27T03:00:00Z') }), 'gestor')
  assert.equal((await later.portal.getDashboard({})).today, '2026-12-27')
})

async function readEverything({ portal }: Visitor): Promise<Contract[]> {
  const { pageCount } = await portal.listContracts({})
  const pages = await Promise.all(Array.from({ length: pageCount }, (_, index) => portal.listContracts({ page: index + 1 })))
  return Promise.all(pages.flatMap(({ items }) => items).map(({ id }) => portal.getContract(id)))
}

test('search: the database finds exactly what matchesQuery finds', async () => {
  const visitor = await enter(await apis.start(), 'gestor')
  const input = await buildInput(visitor, { subject: 'Desconto de 100% em peças_novas \\ usadas' })
  await visitor.portal.createContract(input, PDF)
  const contracts = await readEverything(visitor)
  const queries = ['', 'GENEROS', 'saúde', 'pedra azul', '%', '_', '\\', '100%', 'as_n', 'peças_novas', '99.901.042/0001-60', '99901', '12abc345', 'ltda 0', "d'água", '003/', 'escola escola', '  limpeza   escolas ']
  for (const query of queries) {
    const expected = contracts.filter((contract) => matchesQuery(contract, query)).map(({ id }) => id)
    const { totalCount, items } = await visitor.portal.listContracts({ query })
    assert.equal(totalCount, expected.length, query)
    assert.ok(items.every(({ id }) => expected.includes(id)), query)
  }
})

test('filters: ranges split at their borders, combine, and the last page answers for the ones beyond it', async () => {
  const { portal } = await enter(await apis.start(), 'gestor')
  const datesIn = async (expiryRange: 30 | 60 | 90) => (await portal.listContracts({ expiryRange })).items.map(({ endDate }) => endDate)
  assert.deepEqual([(await datesIn(30)).at(0), (await datesIn(30)).at(-1)], ['2026-12-26', '2027-01-25'])
  assert.deepEqual([(await datesIn(60)).at(0), (await datesIn(60)).at(-1)], ['2027-01-26', '2027-02-24'])
  assert.deepEqual([(await datesIn(90)).at(0), (await datesIn(90)).at(-1)], ['2027-02-25', '2027-03-26'])
  const [supplier] = await portal.searchSuppliers('limpa vale')
  const combined = await portal.listContracts({ supplierId: supplier.id, status: 'overdue', query: 'pragas' })
  assert.deepEqual([combined.totalCount, combined.items[0].endDate < TODAY], [1, true])
  assert.equal((await portal.listContracts({ status: 'closed' })).totalCount, 4)
  const beyond = await portal.listContracts({ page: 999 })
  assert.deepEqual([beyond.page, beyond.items.length], [beyond.pageCount, 14])
})
