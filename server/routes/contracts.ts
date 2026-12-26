import type { FastifyInstance, FastifyRequest } from 'fastify'
import { dateInBrasilia } from '../../src/domain/dates.ts'
import type { Role } from '../../src/domain/types.ts'
import { createContractNotFoundError } from '../../src/services/guards.ts'
import { buildConditions } from '../queries/contract-filters.ts'
import { readDashboard, readPage } from '../queries/contract-lists.ts'
import { findDocument } from '../queries/contract-read.ts'
import { addAmendment, addOccurrence, closeContract, createContract, readContract, reviseContractData } from '../services/contracts.ts'
import type { Context } from '../services/context.ts'
import { readContractForm } from './contract-form.ts'
import { amendmentFormat, closureFormat, dashboardFormat, listFormat, occurrenceFormat, parse, parseId, versionFormat } from './formats.ts'
import { requireSession } from './session.ts'

type ContractRequest = FastifyRequest<{ Params: { id: string } }>

async function requireTarget(context: Context, request: ContractRequest, role?: Role) {
  const user = await requireSession(context, request, role)
  return { user, id: parseId(request.params.id, createContractNotFoundError) }
}

function describeFile(name: string): string {
  const plainName = name.replace(/[^\x20-\x7e]|["\\%]/g, '_')
  const encodedName = encodeURIComponent(name.toWellFormed()).replace(/['()*]/g, (character) => `%${character.charCodeAt(0).toString(16)}`)
  return `inline; filename="${plainName}"; filename*=UTF-8''${encodedName}`
}

function registerReading(app: FastifyInstance, context: Context): void {
  const { pool, now } = context
  app.get('/api/dashboard', async (request) => {
    const user = await requireSession(context, request)
    const today = dateInBrasilia(now())
    return readDashboard(pool, buildConditions(parse(dashboardFormat, request.query), user, today), today)
  })
  app.get('/api/contracts', async (request) => {
    const user = await requireSession(context, request)
    const filters = parse(listFormat, request.query)
    return readPage(pool, buildConditions(filters, user, dateInBrasilia(now())), filters.page)
  })
  app.get('/api/contracts/:id', async (request: ContractRequest) => {
    const { user, id } = await requireTarget(context, request)
    return readContract(pool, id, user)
  })
  app.get('/api/contracts/:id/document', async (request: ContractRequest, reply) => {
    const { user, id } = await requireTarget(context, request)
    const document = await findDocument(pool, id, user)
    if (!document) throw createContractNotFoundError()
    return reply.type('application/pdf').header('Content-Disposition', describeFile(document.name)).send(document.content)
  })
}

export function registerContractRoutes(app: FastifyInstance, context: Context): void {
  registerReading(app, context)
  app.post('/api/contracts', async (request, reply) => {
    const user = await requireSession(context, request, 'manager')
    return reply.code(201).send(await createContract(context, user, await readContractForm(request)))
  })
  app.put('/api/contracts/:id', async (request: ContractRequest) => {
    const target = await requireTarget(context, request, 'manager')
    const submission = await readContractForm(request)
    return reviseContractData(context, { ...target, ...parse(versionFormat, submission) }, submission)
  })
  app.post('/api/contracts/:id/amendments', async (request: ContractRequest, reply) => {
    const target = await requireTarget(context, request, 'manager')
    return reply.code(201).send(await addAmendment(context, target, parse(amendmentFormat, request.body)))
  })
  app.post('/api/contracts/:id/occurrences', async (request: ContractRequest, reply) => {
    const target = await requireTarget(context, request, 'inspector')
    return reply.code(201).send(await addOccurrence(context, target, parse(occurrenceFormat, request.body)))
  })
  app.post('/api/contracts/:id/closure', async (request: ContractRequest) => {
    const target = await requireTarget(context, request, 'manager')
    return closeContract(context, target, parse(closureFormat, request.body))
  })
}
