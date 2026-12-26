import type { FastifyInstance } from 'fastify'
import { createSupplierNotFoundError } from '../../src/services/guards.ts'
import { findSupplier, listInspectors, listUsers, searchSuppliers } from '../queries/directory.ts'
import type { Context } from '../services/context.ts'
import { createUser } from '../services/users.ts'
import { parse, parseId, supplierSearchFormat, userFormat } from './formats.ts'
import { requireSession } from './session.ts'

export function registerDirectoryRoutes(app: FastifyInstance, context: Context): void {
  const { pool } = context
  app.get('/api/suppliers', async (request) => {
    await requireSession(context, request)
    return searchSuppliers(pool, parse(supplierSearchFormat, request.query).query ?? '')
  })
  app.get<{ Params: { id: string } }>('/api/suppliers/:id', async (request) => {
    await requireSession(context, request)
    const supplier = await findSupplier(pool, parseId(request.params.id, createSupplierNotFoundError))
    if (!supplier) throw createSupplierNotFoundError()
    return supplier
  })
  app.get('/api/inspectors', async (request) => {
    await requireSession(context, request)
    return listInspectors(pool)
  })
  app.get('/api/users', async (request) => {
    await requireSession(context, request, 'manager')
    return listUsers(pool)
  })
  app.post('/api/users', async (request, reply) => {
    await requireSession(context, request, 'manager')
    return reply.code(201).send(await createUser(context, parse(userFormat, request.body)))
  })
}
