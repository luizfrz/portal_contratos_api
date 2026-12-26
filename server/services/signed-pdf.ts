import { LineCapStyle, PDFDocument, rgb, StandardFonts, type PDFFont, type PDFPage } from '@cantoo/pdf-lib'
import { formatDateTime } from '../../src/domain/dates.ts'
import type { DocumentSignature } from '../../src/domain/types.ts'

type SignedContract = { number: string; name: string; sha256: string; signatures: DocumentSignature[] }
type Fonts = { regular: PDFFont; bold: PDFFont; handwriting: PDFFont }
type Line = { y: number; size: number; font: PDFFont; color?: ReturnType<typeof rgb> }

const PAGE = { width: 595, height: 842, margin: 60 }
const TEXT_WIDTH = PAGE.width - 2 * PAGE.margin
const FIRST_SIGNATURE_TOP = 640
const SIGNATURE_HEIGHT = 145
const SIGNATURES_PER_PAGE = 4
const DRAWING_SCALE = 0.5
const INK = rgb(0.063, 0.094, 0.227)
const BLUE = rgb(0.078, 0.192, 0.624)
const YELLOW = rgb(1, 0.776, 0.161)
const GRAY = rgb(0.322, 0.353, 0.478)

async function openDocument(content: Buffer): Promise<PDFDocument | null> {
  try {
    // Só acrescenta ao fim: o arquivo que cada pessoa assinou continua inteiro dentro do novo.
    const pdf = await PDFDocument.load(content, { forIncrementalUpdate: true, updateMetadata: false })
    pdf.getPageCount()
    return pdf
  } catch {
    return null
  }
}

function writeLine(page: PDFPage, text: string, { y, size, font, color = INK }: Line): void {
  const known = new Set(font.getCharacterSet())
  const printable = Array.from(text.normalize('NFC'), (character) => (known.has(character.codePointAt(0) ?? 0) ? character : '?')).join('')
  const fitted = Math.min(size, (size * TEXT_WIDTH) / font.widthOfTextAtSize(printable, size))
  page.drawText(printable, { x: PAGE.margin, y, size: fitted, font, color })
}

function writeHeading(page: PDFPage, { regular, bold }: Fonts, lines: string[]): void {
  writeLine(page, 'Assinaturas eletrônicas', { y: 760, size: 22, font: bold, color: BLUE })
  page.drawRectangle({ x: PAGE.margin, y: 746, width: TEXT_WIDTH, height: 3, color: YELLOW })
  lines.forEach((line, index) => writeLine(page, line, { y: 724 - index * 15, size: 10, font: regular, color: GRAY }))
}

function writeSignature(page: PDFPage, { regular, bold, handwriting }: Fonts, { signature, top }: { signature: DocumentSignature; top: number }): void {
  const { mark, authorName, authorRole, createdAt } = signature
  if (mark.kind === 'typed') writeLine(page, mark.content, { y: top - 55, size: 28, font: handwriting })
  else page.drawSvgPath(mark.content, { x: PAGE.margin, y: top, scale: DRAWING_SCALE, borderColor: INK, borderWidth: 3, borderLineCap: LineCapStyle.Round })
  page.drawLine({ start: { x: PAGE.margin, y: top - 80 }, end: { x: PAGE.margin + 240, y: top - 80 }, thickness: 0.8, color: GRAY })
  writeLine(page, authorName, { y: top - 95, size: 11, font: bold })
  const role = authorRole === 'manager' ? 'Gestor de contratos' : 'Fiscal de contratos'
  writeLine(page, `${role}, em ${formatDateTime(createdAt)} (horário de Brasília)`, { y: top - 110, size: 10, font: regular, color: GRAY })
}

export async function buildSignedPdf(content: Buffer, { number, name, sha256, signatures }: SignedContract): Promise<Buffer> {
  const opened = await openDocument(content)
  const pdf = opened ?? (await PDFDocument.create())
  const fonts = {
    regular: await pdf.embedFont(StandardFonts.Helvetica),
    bold: await pdf.embedFont(StandardFonts.HelveticaBold),
    handwriting: await pdf.embedFont(StandardFonts.TimesRomanItalic),
  }
  const lines = [
    `Contrato ${number}. Arquivo: ${name}`,
    'Assinatura eletrônica interna, confirmada com a senha do portal. Não usa certificado ICP-Brasil.',
    ...(opened ? [] : ['Esta folha vem separada porque o arquivo é protegido ou não aceita páginas novas.', `Código SHA-256 do arquivo assinado: ${sha256}`]),
  ]
  for (let start = 0; start < signatures.length; start += SIGNATURES_PER_PAGE) {
    const page = pdf.addPage([PAGE.width, PAGE.height])
    writeHeading(page, fonts, lines)
    signatures.slice(start, start + SIGNATURES_PER_PAGE).forEach((signature, index) => writeSignature(page, fonts, { signature, top: FIRST_SIGNATURE_TOP - index * SIGNATURE_HEIGHT }))
  }
  return Buffer.from(await pdf.save())
}
