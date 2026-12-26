export type Role = 'manager' | 'inspector'
export type User = { id: number; name: string; email: string; role: Role }
export type CurrentUser = User & { mustChangePassword: boolean }
export type PasswordChange = { currentPassword: string; password: string }
export type UserChanges = Omit<User, 'id'>
export type UserInput = UserChanges & { password: string }
export type Supplier = { id: number; name: string; cnpj: string }
export type SupplierInput = Omit<Supplier, 'id'>
export type Inspector = { id: number; name: string }

export type ContractStatus = 'active' | 'overdue' | 'closed'
export type ExpiryRange = 30 | 60 | 90
export type Severity = 'info' | 'warning' | 'critical'

export type DashboardFilters = { query?: string; supplierId?: number; inspectorId?: number }
export type ContractFilters = DashboardFilters & {
  status?: ContractStatus
  expiryRange?: ExpiryRange
  page?: number
}

export type Expiration = { endDate: string; contractCount: number; totalInCents: number }
export type Dashboard = {
  today: string
  activeCount: number
  activeTotalInCents: number
  overdueCount: number
  expirations: Expiration[]
}

export type ContractSummary = {
  id: number
  number: string
  subject: string
  supplierName: string
  inspectorName: string
  valueInCents: number
  startDate: string
  endDate: string
  closedAt: string | null
}
export type ContractPage = {
  items: ContractSummary[]
  totalCount: number
  totalInCents: number
  page: number
  pageCount: number
}

export type AmendmentChange =
  | { type: 'term'; newEndDate: string }
  | { type: 'value'; differenceInCents: number }
  | { type: 'adjustment'; percentage: number }

export type Amendment = {
  id: number
  sequence: number
  type: AmendmentChange['type']
  percentage: number | null
  previousValueInCents: number
  newValueInCents: number
  previousEndDate: string
  newEndDate: string
  justification: string
  authorName: string
  createdAt: string
}
export type Occurrence = {
  id: number
  severity: Severity
  occurredOn: string
  description: string
  authorName: string
  createdAt: string
}
export type ContractDocument = { name: string; sizeInBytes: number; sha256: string }
export type SignatureMark = { kind: 'drawn' | 'typed'; content: string }
export type DocumentSignature = {
  id: number
  mark: SignatureMark
  documentSha256: string
  authorId: number
  authorRole: Role
  authorName: string
  createdAt: string
}
export type HistoryEntry = { id: number; action: string; detail: string; authorName: string; createdAt: string }

export type Contract = ContractSummary & {
  supplierCnpj: string
  inspectorId: number
  initialValueInCents: number
  initialEndDate: string
  closureReason: string | null
  version: number
  document: ContractDocument | null
  signatures: DocumentSignature[]
  amendments: Amendment[]
  occurrences: Occurrence[]
  history: HistoryEntry[]
}

export type ContractInput = {
  number: string
  subject: string
  supplierCnpj: string
  supplierName: string
  valueInCents: number
  startDate: string
  endDate: string
  inspectorId: number
}
export type ContractUpdate = { version: number; data: ContractInput; document: File | null }
export type AmendmentInput = AmendmentChange & { version: number; justification: string }
export type OccurrenceInput = { severity: Severity; occurredOn: string; description: string }
export type SignatureInput = { version: number; mark: SignatureMark; password: string }
export type ClosureInput = { version: number; reason: string }
