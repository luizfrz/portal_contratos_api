import type { FastifyInstance } from 'fastify'
import { createSupplierNotFoundError, createUserNotFoundError } from '../../src/services/guards.ts'
import { findSupplier, searchSuppliers } from '../queries/supplier-read.ts'
import { listInspectors, listUsers } from '../queries/users.ts'
import type { Context } from '../services/context.ts'
import { changeSupplier, createSupplier, removeSupplier } from '../services/suppliers.ts'
import { changeUser, createUser, removeUser, resetPassword } from '../services/users.ts'
import { parse, parseId, provisionalPasswordFormat, supplierFormat, supplierSearchFormat, userChangesFormat, userFormat } from './formats.ts'
import { requireSession } from './session.ts'

type ById = { Params: { id: string } }

export function registerSupplierRoutes(app: FastifyInstance, context: Context): void {
  app.get('/api/suppliers', async (request) => {
    await requireSession(context, request)
    return searchSuppliers(context.pool, parse(supplierSearchFormat, request.query).query ?? '')
  })
  app.get<ById>('/api/suppliers/:id', async (request) => {
    await requireSession(context, request)
    const supplier = await findSupplier(context.pool, parseId(request.params.id, createSupplierNotFoundError))
    if (!supplier) throw createSupplierNotFoundError()
    return supplier
  })
  app.post('/api/suppliers', async (request, reply) => {
    await requireSession(context, request, 'manager')
    return reply.code(201).send(await createSupplier(context, parse(supplierFormat, request.body)))
  })
  app.put<ById>('/api/suppliers/:id', async (request) => {
    const user = await requireSession(context, request, 'manager')
    const id = parseId(request.params.id, createSupplierNotFoundError)
    return changeSupplier(context, { user, id }, parse(supplierFormat, request.body))
  })
  app.delete<ById>('/api/suppliers/:id', async (request, reply) => {
    await requireSession(context, request, 'manager')
    await removeSupplier(context, parseId(request.params.id, createSupplierNotFoundError))
    return reply.code(204).send()
  })
}

export function registerUserRoutes(app: FastifyInstance, context: Context): void {
  app.get('/api/inspectors', async (request) => {
    await requireSession(context, request)
    return listInspectors(context.pool)
  })
  app.get('/api/users', async (request) => {
    await requireSession(context, request, 'manager')
    return listUsers(context.pool)
  })
  app.post('/api/users', async (request, reply) => {
    await requireSession(context, request, 'manager')
    return reply.code(201).send(await createUser(context, parse(userFormat, request.body)))
  })
  app.put<ById>('/api/users/:id', async (request) => {
    const user = await requireSession(context, request, 'manager')
    const id = parseId(request.params.id, createUserNotFoundError)
    return changeUser(context, { user, id }, parse(userChangesFormat, request.body))
  })
  app.put<ById>('/api/users/:id/password', async (request, reply) => {
    const user = await requireSession(context, request, 'manager')
    const id = parseId(request.params.id, createUserNotFoundError)
    await resetPassword(context, { user, id }, parse(provisionalPasswordFormat, request.body).password)
    return reply.code(204).send()
  })
  app.delete<ById>('/api/users/:id', async (request, reply) => {
    const user = await requireSession(context, request, 'manager')
    await removeUser(context, { user, id: parseId(request.params.id, createUserNotFoundError) })
    return reply.code(204).send()
  })
}
