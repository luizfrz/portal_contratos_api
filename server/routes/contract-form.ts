import type { FastifyRequest } from 'fastify'
import type { ContractInput } from '../../src/domain/types.ts'
import { contractFormat, createUnreadableError, parse } from './formats.ts'

const MAX_NAME_LENGTH = 200

function cleanFileName(name = ''): string {
  const cleaned = name.replace(/\p{Cc}/gu, '').trim()
  return [...cleaned].slice(0, MAX_NAME_LENGTH).join('') || 'contrato.pdf'
}

function parseData(text: unknown): ContractInput {
  try {
    return parse(contractFormat, JSON.parse(String(text)))
  } catch (error) {
    throw error instanceof SyntaxError ? createUnreadableError() : error
  }
}

export async function readContractForm(request: FastifyRequest): Promise<{ data: ContractInput; document: File | null; version: number }> {
  if (!request.isMultipart()) throw createUnreadableError()
  const fields = new Map<string, unknown>()
  let document: File | null = null
  for await (const part of request.parts()) {
    if (part.type === 'field') {
      fields.set(part.fieldname, part.value)
      continue
    }
    const content = await part.toBuffer()
    if (part.fieldname === 'document') document = new File([new Uint8Array(content)], cleanFileName(part.filename))
  }
  return { data: parseData(fields.get('data')), document, version: Number(fields.get('version') ?? NaN) }
}
