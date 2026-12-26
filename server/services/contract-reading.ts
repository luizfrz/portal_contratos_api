import { createHash } from 'node:crypto'
import { dateInBrasilia } from '../../src/domain/dates.ts'
import type { Contract, ContractFilters, ContractPage, Dashboard, DashboardFilters, User } from '../../src/domain/types.ts'
import { createContractNotFoundError } from '../../src/services/guards.ts'
import { ServiceError } from '../../src/services/types.ts'
import type { Queryable } from '../database/connect.ts'
import { buildConditions } from '../queries/contract-filters.ts'
import { readDashboard, readPage } from '../queries/contract-lists.ts'
import { findContract, findDocument, type StoredDocument } from '../queries/contract-read.ts'
import type { Context } from './context.ts'
import { buildSignedPdf } from './signed-pdf.ts'

export function getDashboard({ pool, now }: Context, user: User, filters: DashboardFilters): Promise<Dashboard> {
  const today = dateInBrasilia(now())
  return readDashboard(pool, buildConditions(filters, user, today), today)
}

export function listContracts({ pool, now }: Context, user: User, { page, ...filters }: ContractFilters & { page: number }): Promise<ContractPage> {
  return readPage(pool, buildConditions(filters, user, dateInBrasilia(now())), page)
}

export async function getContract(database: Queryable, id: number, user: User): Promise<Contract> {
  const contract = await findContract(database, id, user)
  if (!contract) throw createContractNotFoundError()
  return contract
}

export async function getDocument({ pool }: Context, id: number, user: User): Promise<StoredDocument> {
  const document = await findDocument(pool, id, user)
  if (!document) throw createContractNotFoundError()
  return document
}

export async function getSignedDocument(context: Context, id: number, user: User): Promise<StoredDocument> {
  const { number, signatures } = await getContract(context.pool, id, user)
  const { name, content } = await getDocument(context, id, user)
  // Compara com o arquivo lido, porque ele pode ter sido trocado entre as duas consultas.
  const sha256 = createHash('sha256').update(content).digest('hex')
  const valid = signatures.filter(({ documentSha256 }) => documentSha256 === sha256)
  if (valid.length === 0) throw new ServiceError('validation', 'Este PDF ainda não foi assinado.')
  return { name: `assinado-${name}`, content: await buildSignedPdf(content, { number, name, sha256, signatures: valid.toReversed() }) }
}
