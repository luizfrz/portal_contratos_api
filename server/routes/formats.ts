import { z } from 'zod'
import type { FieldErrors } from '../../src/domain/schemas.ts'
import { createFieldsError } from '../../src/services/guards.ts'
import { ServiceError } from '../../src/services/types.ts'

const MAX_ID = 2_147_483_647
const MAX_QUERY_LENGTH = 200
const PERCENTAGE_PLACES = 4

const text = z.string('Preencha este campo.').refine((value) => !value.includes('\0'), 'Retire os caracteres inválidos do texto.')
const number = z.number('Informe um número.')
const version = z.int('Recarregue o contrato e tente de novo.')
const role = z.enum(['manager', 'inspector'], 'Escolha o perfil.')
const justification = text

export const credentialsFormat = z.object({ email: text, password: text, role })
export const passwordChangeFormat = z.object({ currentPassword: text, password: text })
export const userChangesFormat = z.object({ name: text, email: text, role })
export const userFormat = userChangesFormat.extend({ password: text })
export const provisionalPasswordFormat = userFormat.pick({ password: true })
export const supplierFormat = z.object({ name: text, cnpj: text })
export const versionFormat = z.object({ version })

export const contractFormat = z.object({
  number: text,
  subject: text,
  supplierCnpj: text,
  supplierName: text,
  valueInCents: number,
  startDate: text,
  endDate: text,
  inspectorId: z.int('Escolha o fiscal responsável.').min(0, 'Escolha o fiscal responsável.').max(MAX_ID, 'Escolha o fiscal responsável.'),
})

export const amendmentFormat = z.discriminatedUnion(
  'type',
  [
    z.object({ type: z.literal('term'), newEndDate: text, version, justification }),
    z.object({ type: z.literal('value'), differenceInCents: number, version, justification }),
    z.object({
      type: z.literal('adjustment'),
      percentage: number.refine((value) => Number(value.toFixed(PERCENTAGE_PLACES)) === value, 'Use até 4 casas decimais.'),
      version,
      justification,
    }),
  ],
  'Escolha o tipo do aditivo.',
)

export const occurrenceFormat = z.object({
  severity: z.enum(['info', 'warning', 'critical'], 'Escolha a gravidade.'),
  occurredOn: text,
  description: text,
})

export const signatureFormat = z.object({
  version,
  mark: z.object({ kind: z.enum(['drawn', 'typed']), content: text }, 'Escreva ou digite a sua assinatura.'),
  password: text,
})

export const closureFormat = z.object({ version, reason: text })

const positiveInteger = z.coerce.number('Informe um número.').int('Informe um número inteiro.').min(1, 'Informe um número maior que zero.').max(MAX_ID, 'O número é grande demais.')

export const dashboardFormat = z.object({
  query: text.max(MAX_QUERY_LENGTH, `Use até ${MAX_QUERY_LENGTH} caracteres.`).optional(),
  supplierId: positiveInteger.optional(),
  inspectorId: positiveInteger.optional(),
})

export const supplierSearchFormat = dashboardFormat.pick({ query: true })

export const listFormat = dashboardFormat.extend({
  status: z.enum(['active', 'overdue', 'closed'], 'Escolha uma situação válida.').optional(),
  expiryRange: z.enum(['30', '60', '90'], 'Escolha uma faixa válida.').transform((range) => Number(range) as 30 | 60 | 90).optional(),
  page: positiveInteger.default(1),
})

export const createUnreadableError = () => new ServiceError('validation', 'Não foi possível ler os dados enviados.')

export function parse<Output>(format: z.ZodType<Output>, input: unknown): Output {
  const result = format.safeParse(input)
  if (result.success) return result.data
  const fields: FieldErrors = {}
  for (const { path, message } of result.error.issues) {
    if (path.length > 0) fields[String(path[0])] ??= message
  }
  throw Object.keys(fields).length > 0 ? createFieldsError(fields) : createUnreadableError()
}

export function parseId(text: string, createError: () => ServiceError): number {
  const id = /^[1-9]\d{0,9}$/.test(text) ? Number(text) : NaN
  if (!(id <= MAX_ID)) throw createError()
  return id
}
