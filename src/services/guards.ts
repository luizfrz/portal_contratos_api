import type { Contract, ContractInput } from '@/domain/types'
import { findDocumentProblem } from '../domain/documents.ts'
import type { FieldErrors } from '../domain/schemas.ts'
import { ServiceError } from './types.ts'

export const NUMBER_TAKEN: FieldErrors = { number: 'Já existe um contrato com este número.' }
export const EMAIL_TAKEN: FieldErrors = { email: 'Já existe um usuário com este e-mail.' }
export const INSPECTOR_MISSING: FieldErrors = { inspectorId: 'Escolha o fiscal responsável.' }

export const createFieldsError = (fields: FieldErrors) => new ServiceError('validation', 'Confira os campos destacados.', fields)
export const createSignInError = () => new ServiceError('validation', 'E-mail, senha ou perfil incorretos. Confira e tente de novo.')
export const createSessionError = () => new ServiceError('session', 'Sua sessão terminou. Entre novamente.')
export const createRoleError = () => new ServiceError('notFound', 'Esta ação não está disponível para o seu perfil.')
export const createContractNotFoundError = () => new ServiceError('notFound', 'Contrato não encontrado.')
export const createSupplierNotFoundError = () => new ServiceError('notFound', 'Fornecedor não encontrado.')
export const createConflictError = () => new ServiceError('conflict', 'O contrato foi alterado por outra pessoa.')
export const createConnectionError = () =>
  new ServiceError('connection', 'Não foi possível conectar ao portal. Verifique sua internet.')

export function rejectInvalidFields(errors: FieldErrors): void {
  if (Object.keys(errors).length > 0) throw createFieldsError(errors)
}

export function rejectOutdatedVersion(contract: Contract, version: number): void {
  if (contract.version !== version) throw createConflictError()
}

export function rejectClosedContract(contract: Contract): void {
  if (!contract.closedAt) return
  throw new ServiceError('validation', 'Este contrato foi encerrado e não aceita mais registros.')
}

export async function findDocumentErrors(document: File | null): Promise<FieldErrors> {
  const problem = document && (await findDocumentProblem(document))
  return problem ? { document: problem } : {}
}

export function findLockedFieldErrors(contract: Contract, input: ContractInput): FieldErrors {
  if (contract.amendments.length === 0) return {}
  const lockedFields = ['valueInCents', 'startDate', 'endDate'] as const
  const changed = lockedFields.filter((field) => contract[field] !== input[field])
  return Object.fromEntries(changed.map((field) => [field, 'Muda somente por aditivo.']))
}
