import type { FastifyInstance, FastifyRequest } from 'fastify'
import type { Role } from '../../src/domain/types.ts'
import { readClientIp } from '../security/client-ip.ts'
import type { Context } from '../services/context.ts'
import { changePassword, findCurrentUser, requireAnyUser, requireUser, SESSION_HOURS, signIn, signOut } from '../services/session.ts'
import { credentialsFormat, parse, passwordChangeFormat } from './formats.ts'

const COOKIE = 'session'
const COOKIE_OPTIONS = { httpOnly: true, secure: true, sameSite: 'strict', path: '/' } as const

export const requireSession = (context: Context, request: FastifyRequest, role?: Role) => requireUser(context, request.cookies[COOKIE], role)

export function registerSessionRoutes(app: FastifyInstance, context: Context): void {
  app.get('/api/session', async (request, reply) => {
    const user = await findCurrentUser(context, request.cookies[COOKIE])
    // O Fastify responderia `null` com o corpo vazio.
    return reply.type('application/json; charset=utf-8').send(JSON.stringify(user))
  })

  app.post('/api/session', async (request, reply) => {
    const { user, token } = await signIn(context, parse(credentialsFormat, request.body), readClientIp(request, context.portalSecret))
    await signOut(context, request.cookies[COOKIE])
    return reply.setCookie(COOKIE, token, { ...COOKIE_OPTIONS, maxAge: SESSION_HOURS * 60 * 60 }).send(user)
  })

  app.put('/api/session/password', async (request, reply) => {
    const token = request.cookies[COOKIE]
    const user = await requireAnyUser(context, token)
    const input = parse(passwordChangeFormat, request.body)
    await changePassword(context, { user, token }, { ...input, ip: readClientIp(request, context.portalSecret) })
    return reply.code(204).send()
  })

  app.delete('/api/session', async (request, reply) => {
    await signOut(context, request.cookies[COOKIE])
    return reply.clearCookie(COOKIE, COOKIE_OPTIONS).code(204).send()
  })
}
