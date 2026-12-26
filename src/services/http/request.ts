import { createConnectionError } from '../guards.ts'
import { ServiceError, type ServiceErrorKind } from '../types.ts'

export type Send = (address: string, options?: RequestInit) => Promise<Response>
type ErrorBody = { kind: ServiceErrorKind; message: string; fields: Record<string, string> }

const createServerError = () => new ServiceError('connection', 'O portal está com um problema. Tente de novo em instantes.')

const isErrorBody = (body: unknown): body is ErrorBody =>
  typeof body === 'object' && body !== null && 'kind' in body && 'message' in body && 'fields' in body

export function createRequester(send: Send) {
  return async function request<Result>(address: string, options?: RequestInit): Promise<Result> {
    const response = await send(address, options).catch(() => {
      throw createConnectionError()
    })
    if (response.status >= 500) throw createServerError()
    if (response.status === 204) return undefined as Result
    const body: unknown = await response.json().catch(() => {
      throw createServerError()
    })
    if (response.ok) return body as Result
    throw isErrorBody(body) ? new ServiceError(body.kind, body.message, body.fields) : createServerError()
  }
}

export const sendJson = (method: string, data: unknown): RequestInit => ({
  method,
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify(data),
})

export function withParams(address: string, params: Record<string, string | number | undefined>): string {
  const filled = Object.entries(params).filter(([, value]) => value !== undefined)
  return `${address}?${new URLSearchParams(filled.map(([name, value]) => [name, String(value)]))}`
}
