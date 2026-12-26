import type {
  AmendmentInput, ClosureInput, Contract, ContractFilters, ContractInput, ContractPage, ContractUpdate,
  Dashboard, DashboardFilters, Inspector, OccurrenceInput, Role, Supplier, User, UserInput,
} from '@/domain/types'

export interface SessionService {
  signIn(email: string, password: string, role: Role): Promise<User>
  getCurrentUser(): Promise<User | null>
  signOut(): Promise<void>
}
export interface ContractReader {
  getDashboard(filters: DashboardFilters): Promise<Dashboard>
  listContracts(filters: ContractFilters): Promise<ContractPage>
  getContract(id: number): Promise<Contract>
  getDocumentUrl(id: number): Promise<string | null>
}
export interface ContractWriter {
  createContract(data: ContractInput, document: File): Promise<Contract>
  updateContract(id: number, update: ContractUpdate): Promise<Contract>
  addAmendment(id: number, input: AmendmentInput): Promise<Contract>
  addOccurrence(id: number, input: OccurrenceInput): Promise<Contract>
  closeContract(id: number, input: ClosureInput): Promise<Contract>
}
export interface DirectoryService {
  searchSuppliers(query: string): Promise<Supplier[]>
  getSupplier(id: number): Promise<Supplier>
  listInspectors(): Promise<Inspector[]>
}
export interface UserService {
  listUsers(): Promise<User[]>
  createUser(input: UserInput): Promise<User>
}
export type PortalService = SessionService & ContractReader & ContractWriter & DirectoryService & UserService

export type ServiceErrorKind = 'validation' | 'session' | 'notFound' | 'conflict' | 'connection'
export class ServiceError extends Error {
  kind: ServiceErrorKind
  fields: Record<string, string>
  constructor(kind: ServiceErrorKind, message: string, fields: Record<string, string> = {}) {
    super(message)
    this.kind = kind
    this.fields = fields
  }
}
