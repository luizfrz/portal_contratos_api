const BYTES_PER_MEGABYTE = 1024 * 1024
const PDF_SIGNATURE = '%PDF-'
export const MAX_PDF_BYTES = 15 * BYTES_PER_MEGABYTE
export const PDF_TOO_LARGE = 'O arquivo passa de 15 MB. Escolha um PDF menor.'

export async function findDocumentProblem(file: File): Promise<string | null> {
  if (file.size > MAX_PDF_BYTES) return PDF_TOO_LARGE
  const signature = await file.slice(0, PDF_SIGNATURE.length).text()
  return signature === PDF_SIGNATURE ? null : 'Este arquivo não é um PDF. Escolha o contrato em PDF.'
}
