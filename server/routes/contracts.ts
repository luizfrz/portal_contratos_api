import type { FastifyInstance, FastifyRequest } from 'fastify'
import type { Role } from '../../src/domain/types.ts'
import { createContractNotFoundError } from '../../src/services/guards.ts'
import { getContract, getDashboard, getDocument, getSignedDocument, listContracts } from '../services/contract-reading.ts'
import { readClientIp } from '../security/client-ip.ts'
import { addAmendment, addOccurrence, addSignature, closeContract, createContract, reviseContractData } from '../services/contracts.ts'
import type { Context } from '../services/context.ts'
import { readContractForm } from './contract-form.ts'
import { amendmentFormat, closureFormat, dashboardFormat, listFormat, occurrenceFormat, parse, parseId, signatureFormat, versionFormat } from './formats.ts'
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
  app.get('/api/dashboard', async (request) => {
    const user = await requireSession(context, request)
    return getDashboard(context, user, parse(dashboardFormat, request.query))
  })
  app.get('/api/contracts', async (request) => {
    const user = await requireSession(context, request)
    return listContracts(context, user, parse(listFormat, request.query))
  })
  app.get('/api/contracts/:id', async (request: ContractRequest) => {
    const { user, id } = await requireTarget(context, request)
    return getContract(context.pool, id, user)
  })
  for (const [path, read] of [['document', getDocument], ['signed-document', getSignedDocument]] as const) {
    app.get(`/api/contracts/:id/${path}`, async (request: ContractRequest, reply) => {
      const { user, id } = await requireTarget(context, request)
      const { name, content } = await read(context, id, user)
      return reply.type('application/pdf').header('Content-Disposition', describeFile(name)).send(content)
    })
  }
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
  app.post('/api/contracts/:id/signatures', async (request: ContractRequest, reply) => {
    const target = await requireTarget(context, request)
    const input = parse(signatureFormat, request.body)
    return reply.code(201).send(await addSignature(context, { ...target, ip: readClientIp(request, context.portalSecret) }, input))
  })
  app.post('/api/contracts/:id/closure', async (request: ContractRequest) => {
    const target = await requireTarget(context, request, 'manager')
    return closeContract(context, target, parse(closureFormat, request.body))
  })
}
