import type { FastifyError, FastifyReply, FastifyRequest } from 'fastify'
import { PDF_TOO_LARGE } from '../src/domain/documents.ts'
import { createFieldsError, EMAIL_TAKEN, NUMBER_TAKEN } from '../src/services/guards.ts'
import { ServiceError, type ServiceErrorKind } from '../src/services/types.ts'
import { createUnreadableError } from './routes/formats.ts'

const STATUS: Record<ServiceErrorKind, number> = { validation: 422, session: 401, notFound: 404, conflict: 409, connection: 500 }

// Dois cadastros simultâneos passam pela conferência do serviço, e quem recusa o segundo é o banco.
const TAKEN_FIELDS = new Map([
  ['contracts_number_key', NUMBER_TAKEN],
  ['users_email_key', EMAIL_TAKEN],
])

type RequestError = Partial<FastifyError> & { constraint?: string }

function toServiceError(error: RequestError): ServiceError | null {
  if (error instanceof ServiceError) return error
  const takenFields = TAKEN_FIELDS.get(error.constraint ?? '')
  if (takenFields) return createFieldsError(takenFields)
  if (error.code === 'FST_REQ_FILE_TOO_LARGE') return createFieldsError({ document: PDF_TOO_LARGE })
  return error.statusCode && error.statusCode < 500 ? createUnreadableError() : null
}

export function replyWithError(error: RequestError, request: FastifyRequest, reply: FastifyReply): FastifyReply {
  const known = toServiceError(error)
  // O detalhe do PostgreSQL pode trazer a linha inteira, então só o código e a pilha vão para o log.
  if (!known) request.log.error({ code: error.code, stack: error.stack }, 'request failed')
  const { kind, message, fields } = known ?? new ServiceError('connection', 'O portal está com um problema. Tente de novo em instantes.')
  return reply.code(STATUS[kind]).send({ kind, message, fields })
}
