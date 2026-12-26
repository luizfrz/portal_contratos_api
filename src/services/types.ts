import type {
  AmendmentInput, ClosureInput, Contract, ContractFilters, ContractInput, ContractPage, ContractUpdate, CurrentUser,
  Dashboard, DashboardFilters, Inspector, OccurrenceInput, PasswordChange, Role, SignatureInput, Supplier, SupplierInput, User, UserChanges, UserInput,
} from '@/domain/types'

export interface SessionService {
  signIn(email: string, password: string, role: Role): Promise<CurrentUser>
  getCurrentUser(): Promise<CurrentUser | null>
  changePassword(input: PasswordChange): Promise<void>
  signOut(): Promise<void>
}
export interface ContractReader {
  getDashboard(filters: DashboardFilters): Promise<Dashboard>
  listContracts(filters: ContractFilters): Promise<ContractPage>
  getContract(id: number): Promise<Contract>
  getDocumentUrl(id: number, isSigned?: boolean): Promise<string | null>
}
export interface ContractWriter {
  createContract(data: ContractInput, document: File): Promise<Contract>
  updateContract(id: number, update: ContractUpdate): Promise<Contract>
  addAmendment(id: number, input: AmendmentInput): Promise<Contract>
  addOccurrence(id: number, input: OccurrenceInput): Promise<Contract>
  signDocument(id: number, input: SignatureInput): Promise<Contract>
  closeContract(id: number, input: ClosureInput): Promise<Contract>
}
export interface DirectoryService {
  searchSuppliers(query: string): Promise<Supplier[]>
  getSupplier(id: number): Promise<Supplier>
  listInspectors(): Promise<Inspector[]>
}
export interface SupplierWriter {
  createSupplier(input: SupplierInput): Promise<Supplier>
  updateSupplier(id: number, input: SupplierInput): Promise<Supplier>
  deleteSupplier(id: number): Promise<void>
}
export interface UserService {
  listUsers(): Promise<User[]>
  createUser(input: UserInput): Promise<User>
  updateUser(id: number, input: UserChanges): Promise<User>
  resetPassword(id: number, password: string): Promise<void>
  deleteUser(id: number): Promise<void>
}
export type PortalService = SessionService & ContractReader & ContractWriter & DirectoryService & SupplierWriter & UserService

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
