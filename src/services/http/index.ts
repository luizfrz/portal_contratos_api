import type { ContractInput } from '@/domain/types'
import type { PortalService } from '../types.ts'
import { createRequester, sendJson, withParams, type Send } from './request.ts'

function buildContractForm(data: ContractInput, document: File | null, version?: number): FormData {
  const form = new FormData()
  if (version !== undefined) form.set('version', String(version))
  form.set('data', JSON.stringify(data))
  if (document) form.set('document', document)
  return form
}

export function createHttpPortal(send: Send = (address, options) => fetch(address, options)): PortalService {
  const request = createRequester(send)
  const contract = (id: number) => `/api/contracts/${id}`
  const supplier = (id: number) => `/api/suppliers/${id}`
  const user = (id: number) => `/api/users/${id}`
  return {
    signIn: (email, password, role) => request('/api/session', sendJson('POST', { email, password, role })),
    getCurrentUser: () => request('/api/session'),
    changePassword: (input) => request('/api/session/password', sendJson('PUT', input)),
    signOut: () => request('/api/session', { method: 'DELETE' }),
    getDashboard: (filters) => request(withParams('/api/dashboard', filters)),
    listContracts: (filters) => request(withParams('/api/contracts', filters)),
    getContract: (id) => request(contract(id)),
    getDocumentUrl: async (id, isSigned = false) => `${contract(id)}/${isSigned ? 'signed-document' : 'document'}`,
    createContract: (data, document) => request('/api/contracts', { method: 'POST', body: buildContractForm(data, document) }),
    updateContract: (id, { version, data, document }) =>
      request(contract(id), { method: 'PUT', body: buildContractForm(data, document, version) }),
    addAmendment: (id, input) => request(`${contract(id)}/amendments`, sendJson('POST', input)),
    addOccurrence: (id, input) => request(`${contract(id)}/occurrences`, sendJson('POST', input)),
    signDocument: (id, input) => request(`${contract(id)}/signatures`, sendJson('POST', input)),
    closeContract: (id, input) => request(`${contract(id)}/closure`, sendJson('POST', input)),
    searchSuppliers: (query) => request(withParams('/api/suppliers', { query })),
    getSupplier: (id) => request(supplier(id)),
    createSupplier: (input) => request('/api/suppliers', sendJson('POST', input)),
    updateSupplier: (id, input) => request(supplier(id), sendJson('PUT', input)),
    deleteSupplier: (id) => request(supplier(id), { method: 'DELETE' }),
    listInspectors: () => request('/api/inspectors'),
    listUsers: () => request('/api/users'),
    createUser: (input) => request('/api/users', sendJson('POST', input)),
    updateUser: (id, input) => request(user(id), sendJson('PUT', input)),
    resetPassword: (id, password) => request(`${user(id)}/password`, sendJson('PUT', { password })),
    deleteUser: (id) => request(user(id), { method: 'DELETE' }),
  }
}
