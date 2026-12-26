import type { Amendment, AmendmentChange, Contract, ContractInput, DocumentSignature, OccurrenceInput, SignatureMark, Supplier, User } from './types.ts'
import { applyAmendment } from './amendments/index.ts'
import { formatDate } from './dates.ts'
import { formatMoney } from './money.ts'

export type Authorship = { authorName: string; createdAt: string }
export type ContractParties = { supplier: Supplier; inspector: Pick<User, 'id' | 'name'> }

function recordHistory(contract: Contract, authorship: Authorship, [action, detail]: [string, string]): Contract {
  const entry = { id: contract.history.length + 1, action, detail, ...authorship }
  return { ...contract, history: [entry, ...contract.history] }
}

const raiseVersion = (contract: Contract): Contract => ({ ...contract, version: contract.version + 1 })

export function toContractFields(input: ContractInput, { supplier, inspector }: ContractParties) {
  return {
    number: input.number.trim(),
    subject: input.subject.trim(),
    supplierCnpj: supplier.cnpj,
    supplierName: supplier.name,
    inspectorId: inspector.id,
    inspectorName: inspector.name,
    valueInCents: input.valueInCents,
    startDate: input.startDate,
    endDate: input.endDate,
  }
}

export function buildContract(id: number, fields: ReturnType<typeof toContractFields>, authorship: Authorship): Contract {
  const contract: Contract = {
    id,
    ...fields,
    initialValueInCents: fields.valueInCents,
    initialEndDate: fields.endDate,
    closedAt: null,
    closureReason: null,
    version: 1,
    document: null,
    signatures: [],
    amendments: [],
    occurrences: [],
    history: [],
  }
  const detail = `com valor de ${formatMoney(contract.valueInCents)}, término em ${formatDate(contract.endDate)} e fiscal ${contract.inspectorName}.`
  return recordHistory(contract, authorship, ['Contrato cadastrado', detail])
}

const FIELD_LABELS: Partial<Record<keyof Contract, string>> = {
  number: 'número',
  subject: 'objeto',
  supplierCnpj: 'fornecedor',
  inspectorId: 'fiscal',
  valueInCents: 'valor',
  startDate: 'início',
  endDate: 'término',
}

function describeChanges(before: Contract, after: Contract): string {
  const fields = Object.keys(FIELD_LABELS) as (keyof Contract)[]
  const changed = fields.filter((field) => before[field] !== after[field]).map((field) => FIELD_LABELS[field])
  const labels = before.document === after.document ? changed : [...changed, 'PDF']
  return labels.length ? `Mudou: ${labels.join(', ')}.` : 'Nenhum dado mudou.'
}

export function reviseContract(
  contract: Contract,
  revision: ReturnType<typeof toContractFields> & Pick<Contract, 'document'>,
  authorship: Authorship,
): Contract {
  const hasAmendments = contract.amendments.length > 0
  const revised: Contract = {
    ...contract,
    ...revision,
    initialValueInCents: hasAmendments ? contract.initialValueInCents : revision.valueInCents,
    initialEndDate: hasAmendments ? contract.initialEndDate : revision.endDate,
  }
  return raiseVersion(recordHistory(revised, authorship, ['Contrato alterado.', describeChanges(contract, revised)]))
}

export function amendContract(contract: Contract, input: AmendmentChange & { justification: string }, authorship: Authorship): Contract {
  const outcome = applyAmendment(contract, input)
  const sequence = contract.amendments.length + 1
  const amendment: Amendment = {
    id: sequence,
    sequence,
    type: input.type,
    percentage: outcome.percentage,
    previousValueInCents: contract.valueInCents,
    newValueInCents: outcome.valueInCents,
    previousEndDate: contract.endDate,
    newEndDate: outcome.endDate,
    justification: input.justification.trim(),
    ...authorship,
  }
  const change =
    input.type === 'term'
      ? `Término: de ${formatDate(contract.endDate)} para ${formatDate(outcome.endDate)}.`
      : `Valor: de ${formatMoney(contract.valueInCents)} para ${formatMoney(outcome.valueInCents)}.`
  const amended: Contract = {
    ...contract,
    valueInCents: outcome.valueInCents,
    endDate: outcome.endDate,
    amendments: [amendment, ...contract.amendments],
  }
  return raiseVersion(recordHistory(amended, authorship, [`Registro nº ${sequence}.`, change]))
}

export function registerOccurrence(contract: Contract, input: OccurrenceInput, authorship: Authorship): Contract {
  const occurrence = {
    id: contract.occurrences.length + 1,
    severity: input.severity,
    occurredOn: input.occurredOn,
    description: input.description.trim(),
    ...authorship,
  }
  const updated = { ...contract, occurrences: [occurrence, ...contract.occurrences] }
  return recordHistory(updated, authorship, [`Ocorrência de ${formatDate(input.occurredOn)}`, 'registrada pelo fiscal.'])
}

type Signer = { user: Pick<User, 'id' | 'role'>; mark: SignatureMark }

export function signDocument(contract: Contract, { user, mark }: Signer, authorship: Authorship): Contract {
  const documentSha256 = contract.document?.sha256 ?? ''
  const signature: DocumentSignature = {
    id: contract.signatures.length + 1,
    mark: { kind: mark.kind, content: mark.content.trim() },
    documentSha256,
    authorId: user.id,
    authorRole: user.role,
    ...authorship,
  }
  const signed = { ...contract, signatures: [signature, ...contract.signatures] }
  return recordHistory(signed, authorship, ['PDF assinado eletronicamente.', `Código SHA-256: ${documentSha256}`])
}

export function terminateContract(contract: Contract, reason: string, authorship: Authorship): Contract {
  const closed = { ...contract, closedAt: authorship.createdAt, closureReason: reason.trim() }
  return raiseVersion(recordHistory(closed, authorship, ['Contrato encerrado.', `Motivo: ${reason.trim()}`]))
}

export const describeSupplierRename = (previousName: string): [string, string] => ['Razão social do fornecedor alterada.', `Antes: ${previousName}`]

export function renameSupplier(contract: Contract, supplierName: string, authorship: Authorship): Contract {
  return recordHistory({ ...contract, supplierName }, authorship, describeSupplierRename(contract.supplierName))
}
