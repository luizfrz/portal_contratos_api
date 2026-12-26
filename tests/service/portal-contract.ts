import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { ContractInput } from '../../src/domain/types.ts'
import { addDays } from '../../src/domain/dates.ts'
import type { PortalService, ServiceErrorKind } from '../../src/services/types.ts'

const PDF = new File(['%PDF-1.7 demo'], 'contrato.pdf', { type: 'application/pdf' })
const PASSWORD = 'any password'
const JUSTIFICATION = 'Continuidade do serviço até a nova licitação.'

const failsAs = (kind: ServiceErrorKind, field?: string) => (error: unknown) => {
  assert.ok(error && typeof error === 'object' && 'kind' in error && 'fields' in error)
  assert.equal(error.kind, kind)
  if (field) assert.ok(Object.hasOwn(error.fields as object, field), `missing error for ${field}`)
  return true
}

export function describePortalService(createPortal: () => PortalService | Promise<PortalService>) {
  async function enterAs(profile: 'gestor' | 'fiscal') {
    const portal = await createPortal()
    const user = await portal.signIn(`${profile}@serraclara.test`, PASSWORD, profile === 'gestor' ? 'manager' : 'inspector')
    const { today } = await portal.getDashboard({})
    return { portal, user, today }
  }

  async function buildInput(portal: PortalService, today: string): Promise<ContractInput> {
    const [inspector] = await portal.listInspectors()
    assert.ok(inspector)
    return {
      number: '900/2030',
      subject: 'Aquisição de ventiladores para escolas',
      supplierCnpj: '11.222.333/0001-81',
      supplierName: 'Ventos do Sul Ltda.',
      valueInCents: 12_345_678,
      startDate: today,
      endDate: addDays(today, 45),
      inspectorId: inspector.id,
    }
  }

  async function register() {
    const session = await enterAs('gestor')
    const input = await buildInput(session.portal, session.today)
    return { ...session, input, contract: await session.portal.createContract(input, PDF) }
  }

  test('session: remembers and forgets the user', async () => {
    const { portal, user } = await enterAs('gestor')
    assert.deepEqual(await portal.getCurrentUser(), user)
    await portal.signOut()
    assert.equal(await portal.getCurrentUser(), null)
    await assert.rejects(portal.getDashboard({}), failsAs('session'))
  })

  test('session: refuses an unknown e-mail', async () => {
    const portal = await createPortal()
    await assert.rejects(portal.signIn('ninguem@serraclara.test', PASSWORD, 'manager'), failsAs('validation'))
  })

  test('session: refuses an account under the wrong profile', async () => {
    const portal = await createPortal()
    await assert.rejects(portal.signIn('fiscal@serraclara.test', PASSWORD, 'manager'), failsAs('validation'))
  })

  test('users: a new inspector signs in and becomes available for contracts', async () => {
    const { portal } = await enterAs('gestor')
    const input = { name: 'Lia Campos', email: ' Lia.Campos@serraclara.test ', role: 'inspector', password: 'k7wp-3mxd-9rtq' } as const
    const user = await portal.createUser(input)
    assert.ok(!('password' in user))
    assert.equal(user.email, 'lia.campos@serraclara.test')
    assert.ok((await portal.listInspectors()).some(({ id }) => id === user.id))
    assert.ok((await portal.listUsers()).some(({ id }) => id === user.id))
    await assert.rejects(portal.createUser(input), failsAs('validation', 'email'))
    await assert.rejects(portal.createUser({ ...input, name: '', email: 'lia' }), failsAs('validation', 'name'))
    await assert.rejects(portal.createUser({ ...input, email: 'outra@serraclara.test', password: '1234567' }), failsAs('validation', 'password'))
    await assert.rejects(portal.signIn(user.email, PASSWORD, 'inspector'), failsAs('validation'))
    assert.deepEqual(await portal.signIn(user.email, input.password, 'inspector'), user)
    await assert.rejects(portal.listUsers(), failsAs('notFound'))
    await assert.rejects(portal.createUser({ ...input, email: 'outra@serraclara.test' }), failsAs('notFound'))
  })

  test('users: a manager edits and deletes people, but never the ones still in charge of a contract', async () => {
    const { portal, user: manager } = await enterAs('gestor')
    const password = 'k7wp-3mxd-9rtq'
    const person = await portal.createUser({ name: 'Lia Campos', email: 'lia@serraclara.test', role: 'inspector', password })
    const changes = { name: ' Lia Campos Reis ', email: ' Lia.Reis@serraclara.test ', role: 'manager' } as const
    const updated = await portal.updateUser(person.id, changes)
    assert.deepEqual(updated, { id: person.id, name: 'Lia Campos Reis', email: 'lia.reis@serraclara.test', role: 'manager' })
    assert.ok(!(await portal.listInspectors()).some(({ id }) => id === person.id))
    await assert.rejects(portal.updateUser(person.id, { ...changes, email: manager.email }), failsAs('validation', 'email'))
    await assert.rejects(portal.updateUser(person.id, { ...changes, name: '' }), failsAs('validation', 'name'))
    await assert.rejects(portal.updateUser(manager.id, { ...manager, role: 'inspector' }), failsAs('validation'))
    await assert.rejects(portal.deleteUser(manager.id), failsAs('validation'))

    const { items } = await portal.listContracts({ status: 'active' })
    const { inspectorId } = await portal.getContract(items[0]!.id)
    const inspector = (await portal.listUsers()).find(({ id }) => id === inspectorId)!
    await assert.rejects(portal.updateUser(inspectorId, { ...inspector, role: 'manager' }), failsAs('validation'))
    await assert.rejects(portal.deleteUser(inspectorId), failsAs('validation'))
    await portal.updateUser(inspectorId, { ...inspector, name: 'Nome Corrigido' })
    assert.equal((await portal.getContract(items[0]!.id)).inspectorName, 'Nome Corrigido')

    await portal.deleteUser(person.id)
    assert.ok(!(await portal.listUsers()).some(({ id }) => id === person.id))
    await assert.rejects(portal.deleteUser(person.id), failsAs('notFound'))
    await assert.rejects(portal.signIn(updated.email, password, 'manager'), failsAs('validation'))
    const returning = await portal.createUser({ ...updated, password })
    assert.deepEqual(await portal.signIn(updated.email, password, 'manager'), returning)
  })

  test('suppliers: a manager registers, edits and deletes a company without contracts', async () => {
    const { portal } = await enterAs('gestor')
    const supplier = await portal.createSupplier({ name: ' Brisa Nova Ltda. ', cnpj: '11.222.333/0001-81' })
    assert.deepEqual(await portal.searchSuppliers('brisa'), [{ id: supplier.id, name: 'Brisa Nova Ltda.', cnpj: '11222333000181' }])
    await assert.rejects(portal.createSupplier({ name: 'Outra Ltda.', cnpj: '11222333000181' }), failsAs('validation', 'cnpj'))
    await assert.rejects(portal.createSupplier({ name: '', cnpj: '45723174000110' }), failsAs('validation', 'name'))
    await assert.rejects(portal.createSupplier({ name: 'Outra Ltda.', cnpj: '45723174000111' }), failsAs('validation', 'cnpj'))
    const updated = await portal.updateSupplier(supplier.id, { name: 'Brisa do Mar Ltda.', cnpj: '45723174000110' })
    assert.deepEqual(await portal.getSupplier(supplier.id), updated)
    assert.deepEqual(await portal.searchSuppliers('brisa nova'), [])
    await portal.deleteSupplier(supplier.id)
    await assert.rejects(portal.getSupplier(supplier.id), failsAs('notFound'))
    await assert.rejects(portal.updateSupplier(supplier.id, updated), failsAs('notFound'))
  })

  test('suppliers: a company with contracts keeps its CNPJ, and a new name reaches its contracts', async () => {
    const { portal, user, input, contract } = await register()
    const [supplier] = await portal.searchSuppliers(input.supplierCnpj)
    assert.ok(supplier)
    await assert.rejects(portal.deleteSupplier(supplier.id), failsAs('validation'))
    await assert.rejects(portal.updateSupplier(supplier.id, { ...supplier, cnpj: '45723174000110' }), failsAs('validation', 'cnpj'))
    await portal.updateSupplier(supplier.id, { ...supplier, name: 'Ventania Ltda.' })
    const { supplierName, version, history } = await portal.getContract(contract.id)
    assert.deepEqual([supplierName, version], ['Ventania Ltda.', contract.version])
    assert.equal(history[0]?.detail, `Antes: ${input.supplierName}`)
    assert.equal(history[0]?.authorName, user.name)
    assert.equal(history.length, contract.history.length + 1)
    assert.equal((await portal.listContracts({ query: 'ventania' })).totalCount, 1)
    assert.equal((await portal.listContracts({ query: 'ventos do sul' })).totalCount, 0)
  })

  test('directory: an inspector cannot change people or companies', async () => {
    const { portal, user } = await enterAs('fiscal')
    const company = { name: 'Brisa Nova Ltda.', cnpj: '11222333000181' }
    for (const attempt of [
      () => portal.createSupplier(company),
      () => portal.updateSupplier(1, company),
      () => portal.deleteSupplier(1),
      () => portal.updateUser(user.id, user),
      () => portal.deleteUser(user.id),
    ]) await assert.rejects(attempt(), failsAs('notFound'))
  })

  test('create and update: refuse dates before today, but keep the ones already saved', async () => {
    const { portal, today } = await enterAs('gestor')
    const input = await buildInput(portal, today)
    await assert.rejects(portal.createContract({ ...input, startDate: addDays(today, -1) }, PDF), failsAs('validation', 'startDate'))
    const { items } = await portal.listContracts({ expiryRange: 90 })
    const contracts = await Promise.all(items.map(({ id }) => portal.getContract(id)))
    const saved = contracts.find(({ amendments, startDate }) => amendments.length === 0 && startDate < today)
    assert.ok(saved)
    const update = { version: saved.version, document: null }
    await assert.rejects(portal.updateContract(saved.id, { ...update, data: { ...saved, startDate: addDays(saved.startDate, 1) } }), failsAs('validation', 'startDate'))
    const updated = await portal.updateContract(saved.id, { ...update, data: { ...saved, subject: 'Objeto revisto pela secretaria' } })
    assert.equal(updated.startDate, saved.startDate)
  })

  test('create: appears in the dashboard, in the list and in the supplier directory', async () => {
    const { portal, user, today } = await enterAs('gestor')
    const before = await portal.getDashboard({})
    const contract = await portal.createContract(await buildInput(portal, today), PDF)
    const after = await portal.getDashboard({})
    assert.equal(after.activeCount, before.activeCount + 1)
    assert.equal(after.activeTotalInCents, before.activeTotalInCents + 12_345_678)
    assert.ok(after.expirations.some(({ endDate }) => endDate === contract.endDate))
    assert.equal(contract.history[0]?.authorName, user.name)
    const page = await portal.listContracts({ query: '11222333', expiryRange: 60 })
    assert.deepEqual(page.items.map(({ id }) => id), [contract.id])
    const [supplier] = await portal.searchSuppliers('ventos do sul')
    assert.ok(supplier)
    assert.deepEqual(await portal.getSupplier(supplier.id), supplier)
    assert.ok(await portal.getDocumentUrl(contract.id))
  })

  test('create: reports repeated number, invalid fields and wrong document together', async () => {
    const { portal, input } = await register()
    const attempt = portal.createContract({ ...input, valueInCents: 0 }, new File(['text'], 'contrato.pdf'))
    await assert.rejects(attempt, (error) => {
      return ['number', 'valueInCents', 'document'].every((field) => failsAs('validation', field)(error))
    })
  })

  test('update: before any amendment it also resets the initial value', async () => {
    const { portal, input, contract } = await register()
    const updated = await portal.updateContract(contract.id, { version: contract.version, data: { ...input, valueInCents: 500 }, document: null })
    assert.equal(updated.initialValueInCents, 500)
    assert.deepEqual(updated.document, contract.document)
  })

  test('update: after an amendment, value and dates are locked', async () => {
    const { portal, input, contract } = await register()
    const amended = await portal.addAmendment(contract.id, { type: 'value', differenceInCents: 100, justification: JUSTIFICATION, version: contract.version })
    const update = { version: amended.version, data: input, document: null }
    await assert.rejects(portal.updateContract(contract.id, update), failsAs('validation', 'valueInCents'))
    const data = { ...input, valueInCents: amended.valueInCents, subject: 'Aquisição de ventiladores de teto' }
    const updated = await portal.updateContract(contract.id, { ...update, data })
    assert.equal(updated.subject, data.subject)
    assert.equal(updated.initialValueInCents, contract.initialValueInCents)
  })

  test('amend: numbers the records and keeps before and after', async () => {
    const { portal, contract, today } = await register()
    const newEndDate = addDays(today, 200)
    const extended = await portal.addAmendment(contract.id, { type: 'term', newEndDate, justification: JUSTIFICATION, version: contract.version })
    const adjusted = await portal.addAmendment(contract.id, { type: 'adjustment', percentage: 10, justification: JUSTIFICATION, version: extended.version })
    assert.deepEqual(adjusted.amendments.map(({ sequence }) => sequence), [2, 1])
    assert.equal(adjusted.amendments[1]?.previousEndDate, contract.endDate)
    assert.equal(adjusted.endDate, newEndDate)
    assert.equal(adjusted.initialEndDate, contract.endDate)
    assert.equal(adjusted.valueInCents, 13_580_246)
  })

  test('conflict: refuses a version that is no longer current', async () => {
    const { portal, contract, input } = await register()
    const amendment = { type: 'value', differenceInCents: 100, justification: JUSTIFICATION, version: contract.version } as const
    await portal.addAmendment(contract.id, amendment)
    await assert.rejects(portal.addAmendment(contract.id, amendment), failsAs('conflict'))
    await assert.rejects(portal.closeContract(contract.id, { version: contract.version, reason: 'Objeto entregue.' }), failsAs('conflict'))
    await assert.rejects(portal.updateContract(contract.id, { version: contract.version, data: input, document: null }), failsAs('conflict'))
  })

  test('close: refuses every later record', async () => {
    const { portal, contract } = await register()
    const closed = await portal.closeContract(contract.id, { version: contract.version, reason: 'Objeto entregue.' })
    assert.ok(closed.closedAt)
    const amendment = { type: 'value', differenceInCents: 100, justification: JUSTIFICATION, version: closed.version } as const
    await assert.rejects(portal.addAmendment(contract.id, amendment), failsAs('validation'))
    await assert.rejects(portal.closeContract(contract.id, { version: closed.version, reason: 'Outra vez.' }), failsAs('validation'))
  })

  test('inspector: sees only their own contracts and cannot manage them', async () => {
    const { portal, user, today } = await enterAs('fiscal')
    const { items } = await portal.listContracts({})
    assert.ok(items.length > 0)
    assert.ok(items.every(({ inspectorName }) => inspectorName === user.name))
    const [own] = items
    assert.ok(own)
    await assert.rejects(portal.closeContract(own.id, { version: 1, reason: 'Sem permissão.' }), failsAs('notFound'))
    await assert.rejects(portal.createContract(await buildInput(portal, today), PDF), failsAs('notFound'))
  })

  test('inspector: cannot open a contract of someone else', async () => {
    const { portal } = await enterAs('gestor')
    const { items } = await portal.listContracts({})
    const { user } = await enterAs('fiscal')
    const other = items.find(({ inspectorName }) => inspectorName !== user.name)
    assert.ok(other)
    await portal.signIn('fiscal@serraclara.test', PASSWORD, 'inspector')
    await assert.rejects(portal.getContract(other.id), failsAs('notFound'))
  })

  test('occurrence: only the inspector records it, without changing the version', async () => {
    const { portal, today } = await enterAs('fiscal')
    const own = (await portal.listContracts({})).items[0]
    assert.ok(own)
    const contract = await portal.getContract(own.id)
    const input = { severity: 'warning', occurredOn: today, description: 'Entrega conferida sem pendências.' } as const
    const updated = await portal.addOccurrence(own.id, input)
    assert.equal(updated.occurrences[0]?.description, input.description)
    assert.equal(updated.version, contract.version)
    await assert.rejects(portal.addOccurrence(own.id, { ...input, occurredOn: addDays(today, 1) }), failsAs('validation', 'occurredOn'))
    await portal.signIn('gestor@serraclara.test', PASSWORD, 'manager')
    await assert.rejects(portal.addOccurrence(own.id, input), failsAs('notFound'))
  })

  test('list: pages of 20, open contracts first, then by end date', async () => {
    const { portal } = await enterAs('gestor')
    const first = await portal.listContracts({})
    const last = await portal.listContracts({ page: first.pageCount })
    assert.equal(first.items.length, 20)
    assert.ok(first.items.every(({ closedAt }) => closedAt === null))
    assert.deepEqual(first.items.map(({ endDate }) => endDate), first.items.map(({ endDate }) => endDate).toSorted())
    assert.ok(last.items.at(-1)?.closedAt)
  })
}
