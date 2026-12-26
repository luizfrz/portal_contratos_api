import cookie from '@fastify/cookie'
import multipart from '@fastify/multipart'
import fastify, { type FastifyInstance, type FastifyServerOptions } from 'fastify'
import { MAX_PDF_BYTES } from '../src/domain/documents.ts'
import { ServiceError } from '../src/services/types.ts'
import { replyWithError } from './errors.ts'
import { registerContractRoutes } from './routes/contracts.ts'
import { registerSupplierRoutes, registerUserRoutes } from './routes/directory.ts'
import { registerSessionRoutes } from './routes/session.ts'
import type { Context } from './services/context.ts'

const MAX_JSON_BYTES = 64 * 1024
const READING_METHODS = ['GET', 'HEAD']

type AppOptions = Context & { portalOrigin: string; logger?: FastifyServerOptions['logger'] }

export async function buildApp({ portalOrigin, logger = false, ...context }: AppOptions): Promise<FastifyInstance> {
  // shortcut: só confia no encaminhamento da própria máquina; ajuste ao publicar a API atrás de outro proxy.
  const app = fastify({ logger, bodyLimit: MAX_JSON_BYTES, trustProxy: 'loopback' })
  app.setErrorHandler(replyWithError)
  app.setNotFoundHandler(() => {
    throw new ServiceError('notFound', 'Endereço não encontrado.')
  })
  app.addHook('onRequest', async (request, reply) => {
    reply.headers({ 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' })
    if (READING_METHODS.includes(request.method) || request.headers.origin === portalOrigin) return
    throw new ServiceError('validation', 'Pedido recusado, porque não veio do endereço do portal.')
  })
  await app.register(cookie)
  await app.register(multipart, { limits: { fileSize: MAX_PDF_BYTES, files: 1, fields: 2, fieldSize: MAX_JSON_BYTES } })

  app.get('/health', async () => {
    await context.pool.query('SELECT 1')
    return { status: 'ok' }
  })
  registerSessionRoutes(app, context)
  registerContractRoutes(app, context)
  registerSupplierRoutes(app, context)
  registerUserRoutes(app, context)
  return app
}
