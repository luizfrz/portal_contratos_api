import { finished } from 'node:stream/promises'
import type { FastifyError, FastifyReply, FastifyRequest } from 'fastify'
import { MAX_PDF_BYTES, PDF_TOO_LARGE } from '../src/domain/documents.ts'
import { CNPJ_TAKEN, createFieldsError, EMAIL_TAKEN, NUMBER_TAKEN } from '../src/services/guards.ts'
import { ServiceError, type ServiceErrorKind } from '../src/services/types.ts'
import { createUnreadableError } from './routes/formats.ts'

const STATUS: Record<ServiceErrorKind, number> = { validation: 422, session: 401, notFound: 404, conflict: 409, connection: 500 }

const FIELD_ERRORS_BY_UNIQUE_INDEX = new Map([
  ['contracts_number_key', NUMBER_TAKEN],
  ['users_email_key', EMAIL_TAKEN],
  ['suppliers_cnpj_key', CNPJ_TAKEN],
])

const MAX_UPLOAD_BYTES = MAX_PDF_BYTES + 1024 * 1024

type RequestError = Partial<FastifyError> & { constraint?: string }

function toServiceError(error: RequestError): ServiceError | null {
  if (error instanceof ServiceError) return error
  const takenFields = FIELD_ERRORS_BY_UNIQUE_INDEX.get(error.constraint ?? '')
  if (takenFields) return createFieldsError(takenFields)
  if (error.code === 'FST_REQ_FILE_TOO_LARGE') return createFieldsError({ document: PDF_TOO_LARGE })
  return error.statusCode && error.statusCode < 500 ? createUnreadableError() : null
}

// Responder no meio do envio derruba a conexão no encaminhamento do portal, e a pessoa não veria a mensagem.
async function receiveRest({ raw, headers }: FastifyRequest): Promise<void> {
  if (raw.complete || !(Number(headers['content-length']) <= MAX_UPLOAD_BYTES)) return
  await finished(raw.resume()).catch(() => {})
}

export async function replyWithError(error: RequestError, request: FastifyRequest, reply: FastifyReply): Promise<FastifyReply> {
  await receiveRest(request)
  const known = toServiceError(error)
  // O detalhe do PostgreSQL pode trazer a linha inteira, então só o código e a pilha vão para o log.
  if (!known) request.log.error({ code: error.code, stack: error.stack }, 'request failed')
  const { kind, message, fields } = known ?? new ServiceError('connection', 'O portal está com um problema. Tente de novo em instantes.')
  return reply.code(STATUS[kind]).send({ kind, message, fields })
}
