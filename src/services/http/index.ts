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
  return {
    signIn: (email, password, role) => request('/api/session', sendJson('POST', { email, password, role })),
    getCurrentUser: () => request('/api/session'),
    signOut: () => request('/api/session', { method: 'DELETE' }),
    getDashboard: (filters) => request(withParams('/api/dashboard', filters)),
    listContracts: (filters) => request(withParams('/api/contracts', filters)),
    getContract: (id) => request(contract(id)),
    getDocumentUrl: async (id) => `${contract(id)}/document`,
    createContract: (data, document) => request('/api/contracts', { method: 'POST', body: buildContractForm(data, document) }),
    updateContract: (id, { version, data, document }) =>
      request(contract(id), { method: 'PUT', body: buildContractForm(data, document, version) }),
    addAmendment: (id, input) => request(`${contract(id)}/amendments`, sendJson('POST', input)),
    addOccurrence: (id, input) => request(`${contract(id)}/occurrences`, sendJson('POST', input)),
    closeContract: (id, input) => request(`${contract(id)}/closure`, sendJson('POST', input)),
    searchSuppliers: (query) => request(withParams('/api/suppliers', { query })),
    getSupplier: (id) => request(`/api/suppliers/${id}`),
    listInspectors: () => request('/api/inspectors'),
    listUsers: () => request('/api/users'),
    createUser: (input) => request('/api/users', sendJson('POST', input)),
  }
}
