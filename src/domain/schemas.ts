import { z } from 'zod'
import type { AmendmentChange, ClosureInput, Contract, ContractInput, OccurrenceInput, SupplierInput, UserChanges, UserInput } from './types.ts'
import { findAmendmentProblem, type AmendableContract } from './amendments/index.ts'
import { isValidCnpj } from './cnpj.ts'
import { formatDate, isValidDate } from './dates.ts'
import { MAX_VALUE_IN_CENTS } from './money.ts'

export type FieldErrors = Record<string, string>

export const TEXT_LIMITS = {
  number: { min: 1, max: 40 },
  subject: { min: 10, max: 2_000 },
  supplierName: { min: 2, max: 200 },
  justification: { min: 10, max: 2_000 },
  description: { min: 10, max: 4_000 },
  reason: { min: 5, max: 500 },
  userName: { min: 2, max: 200 },
} as const

function requiredText(field: keyof typeof TEXT_LIMITS, emptyMessage: string) {
  const { min, max } = TEXT_LIMITS[field]
  return z
    .string()
    .trim()
    .min(1, emptyMessage)
    .min(min, `Escreva pelo menos ${min} caracteres.`)
    .max(max, `Use até ${max.toLocaleString('pt-BR')} caracteres.`)
}

const requiredDate = (message: string) => z.string().refine(isValidDate, message)

const supplierName = requiredText('supplierName', 'Informe a razão social do fornecedor.')
const supplierCnpj = z
  .string()
  .min(1, 'Informe o CNPJ do fornecedor.')
  .refine(isValidCnpj, 'Este CNPJ não é válido. Confira os números digitados.')

const supplierSchema = z.object({ cnpj: supplierCnpj, name: supplierName })

const contractSchema = z
  .object({
    number: requiredText('number', 'Informe o número do contrato.'),
    subject: requiredText('subject', 'Descreva o que está sendo contratado.'),
    supplierCnpj,
    supplierName,
    valueInCents: z
      .int()
      .positive('Informe o valor do contrato.')
      .max(MAX_VALUE_IN_CENTS, 'O valor passa do máximo aceito.'),
    startDate: requiredDate('Informe a data de início.'),
    endDate: requiredDate('Informe a data de término.'),
    inspectorId: z.int().positive('Escolha o fiscal responsável.'),
  })
  .refine(({ startDate, endDate }) => !isValidDate(startDate) || !isValidDate(endDate) || startDate < endDate, {
    path: ['endDate'],
    message: 'O término precisa ser depois do início.',
    when: () => true,
  })

const justificationSchema = z.object({
  justification: requiredText('justification', 'Explique o motivo do aditivo.'),
})

const occurrenceSchema = z.object({
  occurredOn: requiredDate('Informe a data em que aconteceu.'),
  description: requiredText('description', 'Descreva o que aconteceu.'),
})

const closureSchema = z.object({ reason: requiredText('reason', 'Informe o motivo do encerramento.') })

const userChangesSchema = z.object({
  name: requiredText('userName', 'Informe o nome completo.'),
  email: z.string().trim().min(1, 'Informe o e-mail.').pipe(z.email('Este e-mail não é válido. Exemplo: nome@serraclara.test')),
})

const userSchema = userChangesSchema.extend({
  password: z
    .string()
    .min(1, 'Digite uma senha ou clique em "Gerar senha".')
    .min(8, 'Use pelo menos 8 caracteres.')
    .max(128, 'Use até 128 caracteres.'),
})

function collectErrors(schema: z.ZodType, input: unknown): FieldErrors {
  const result = schema.safeParse(input)
  if (result.success) return {}
  const errors: FieldErrors = {}
  for (const issue of result.error.issues) errors[String(issue.path[0])] ??= issue.message
  return errors
}

type ContractDates = Pick<ContractInput, 'startDate' | 'endDate'>

function findRetroactiveDates(input: ContractDates, today: string, saved?: ContractDates): FieldErrors {
  const fields = ['startDate', 'endDate'] as const
  const retroactive = fields.filter((field) => input[field] < today && input[field] !== saved?.[field])
  return Object.fromEntries(retroactive.map((field) => [field, 'Escolha uma data a partir de hoje.']))
}

export function findContractErrors(input: ContractInput, today: string, saved?: ContractDates): FieldErrors {
  return { ...findRetroactiveDates(input, today, saved), ...collectErrors(contractSchema, input) }
}

export const findSupplierErrors = (input: SupplierInput) => collectErrors(supplierSchema, input)

export const findUserErrors = (input: UserInput) => collectErrors(userSchema, input)

export const findUserChangesErrors = (input: UserChanges) => collectErrors(userChangesSchema, input)

export const findClosureErrors = (input: Pick<ClosureInput, 'reason'>) => collectErrors(closureSchema, input)

export function findAmendmentErrors(
  contract: AmendableContract,
  input: AmendmentChange & { justification: string },
): FieldErrors {
  const problem = findAmendmentProblem(contract, input)
  return { ...(problem && { [problem.field]: problem.message }), ...collectErrors(justificationSchema, input) }
}

export function findOccurrenceErrors(
  contract: Pick<Contract, 'startDate'>,
  input: OccurrenceInput,
  today: string,
): FieldErrors {
  const errors = collectErrors(occurrenceSchema, input)
  if (errors.occurredOn) return errors
  if (input.occurredOn < contract.startDate) {
    return { ...errors, occurredOn: `Escolha uma data a partir do início, em ${formatDate(contract.startDate)}.` }
  }
  if (input.occurredOn > today) return { ...errors, occurredOn: 'A data não pode ser depois de hoje.' }
  return errors
}
