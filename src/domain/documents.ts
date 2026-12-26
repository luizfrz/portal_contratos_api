import type { ContractDocument } from './types.ts'

const BYTES_PER_MEGABYTE = 1024 * 1024
const PDF_SIGNATURE = '%PDF-'
// Vercel refuses requests over 4.5 MB, and the form needs some of that space.
export const MAX_PDF_MEGABYTES = 4
export const MAX_PDF_BYTES = MAX_PDF_MEGABYTES * BYTES_PER_MEGABYTE
export const PDF_TOO_LARGE = `O arquivo passa de ${MAX_PDF_MEGABYTES} MB. Escolha um PDF menor.`

export async function findDocumentProblem(file: File): Promise<string | null> {
  if (file.size > MAX_PDF_BYTES) return PDF_TOO_LARGE
  const signature = await file.slice(0, PDF_SIGNATURE.length).text()
  return signature === PDF_SIGNATURE ? null : 'Este arquivo não é um PDF. Escolha o contrato em PDF.'
}

export async function describeDocument(file: File): Promise<ContractDocument> {
  const digest = await crypto.subtle.digest('SHA-256', await file.arrayBuffer())
  const sha256 = Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0')).join('')
  return { name: file.name, sizeInBytes: file.size, sha256 }
}
