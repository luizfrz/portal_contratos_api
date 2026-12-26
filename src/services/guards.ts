import type { Contract, ContractInput } from '@/domain/types'
import { findDocumentProblem } from '../domain/documents.ts'
import type { FieldErrors } from '../domain/schemas.ts'
import { hasSignedDocument } from '../domain/signatures.ts'
import { ServiceError } from './types.ts'

export const NUMBER_TAKEN: FieldErrors = { number: 'Já existe um contrato com este número.' }
export const EMAIL_TAKEN: FieldErrors = { email: 'Já existe um usuário com este e-mail.' }
export const CNPJ_TAKEN: FieldErrors = { cnpj: 'Já existe uma empresa com este CNPJ.' }
export const CNPJ_LOCKED: FieldErrors = { cnpj: 'O CNPJ não muda depois que a empresa tem contrato.' }
export const WRONG_PASSWORD: FieldErrors = { password: 'Senha incorreta. Confira e tente de novo.' }
export const WRONG_CURRENT_PASSWORD: FieldErrors = { currentPassword: WRONG_PASSWORD.password }
export const INSPECTOR_MISSING: FieldErrors = { inspectorId: 'Escolha o fiscal responsável.' }

export const createFieldsError = (fields: FieldErrors) => new ServiceError('validation', 'Confira os campos destacados.', fields)
export const createSignInError = () => new ServiceError('validation', 'E-mail, senha ou perfil incorretos. Confira e tente de novo.')
export const createSessionError = () => new ServiceError('session', 'Sua sessão terminou. Entre novamente.')
export const createProvisionalPasswordError = () => new ServiceError('validation', 'Crie a sua senha antes de continuar.')
export const createRoleError = () => new ServiceError('notFound', 'Esta ação não está disponível para o seu perfil.')
export const createContractNotFoundError = () => new ServiceError('notFound', 'Contrato não encontrado.')
export const createSupplierNotFoundError = () => new ServiceError('notFound', 'Fornecedor não encontrado.')
export const createUserNotFoundError = () => new ServiceError('notFound', 'Pessoa não encontrada.')
export const createSupplierInUseError = () => new ServiceError('validation', 'Esta empresa tem contratos e não pode ser apagada.')
export const createOwnRoleError = () => new ServiceError('validation', 'Você não pode mudar o próprio perfil. Peça a outro gestor.')
export const createOwnAccountError = () => new ServiceError('validation', 'Você não pode apagar o próprio cadastro. Peça a outro gestor.')
export const createOwnPasswordError = () => new ServiceError('validation', 'Para mudar a sua senha, use "Trocar senha", no menu.')
export const createInspectorInUseError = () =>
  new ServiceError('validation', 'Esta pessoa é fiscal de contratos em aberto. Passe esses contratos para outro fiscal primeiro.')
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

export function rejectUnsignableDocument(contract: Contract, userId: number): void {
  if (!contract.document) throw new ServiceError('validation', 'Anexe o PDF do contrato antes de assinar.')
  if (hasSignedDocument(contract, userId)) throw new ServiceError('validation', 'Você já assinou este PDF.')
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
