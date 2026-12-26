import assert from 'node:assert/strict'
import { before, test } from 'node:test'
import { PDFDocument } from '@cantoo/pdf-lib'
import { buildExamplePdf } from '../../server/database/example-pdf.ts'
import { buildSignedPdf } from '../../server/services/signed-pdf.ts'
import type { DocumentSignature } from '../../src/domain/types.ts'
import { createTestApis, enter, type Api } from './api.ts'
import { PASSWORD } from './database.ts'

const ORIGINAL = buildExamplePdf('Contrato 012/2026')
const apis = createTestApis()
let api: Api

before(async () => {
  api = await apis.start()
})

const signature = (id: number, authorName: string, mark: DocumentSignature['mark']): DocumentSignature => ({
  id, authorId: id, authorName, authorRole: 'manager', mark, documentSha256: 'a'.repeat(64), createdAt: '2026-12-26T12:00:00.000Z',
})
const sign = (content: Buffer, signatures: DocumentSignature[]) => buildSignedPdf(content, { number: '012/2026', name: 'contrato.pdf', sha256: 'a'.repeat(64), signatures })
const countPages = async (content: Uint8Array) => (await PDFDocument.load(content)).getPageCount()

test('the signed copy keeps the original bytes and adds one page for every four signatures', async () => {
  const drawn = signature(1, 'Marcos Tavares', { kind: 'drawn', content: 'M10 20L30 40L50 20M60 60L60 60' })
  const signed = await sign(ORIGINAL, [drawn])
  assert.ok(signed.subarray(0, ORIGINAL.length).equals(ORIGINAL))
  assert.equal(await countPages(signed), 2)
  assert.equal(await countPages(await sign(ORIGINAL, Array<DocumentSignature>(5).fill(drawn))), 3)
})

test('names of any size or alphabet do not break the copy', async () => {
  const names = ['Łukasz 李 😀 Conceição', 'x'.repeat(200)]
  const signed = await sign(ORIGINAL, names.map((name, index) => signature(index, name, { kind: 'typed', content: name })))
  assert.equal(await countPages(signed), 2)
})

test('a file that takes no new page receives a separate sheet', async () => {
  assert.equal(await countPages(await sign(Buffer.from('%PDF-1.7 demo'), [signature(1, 'Lia Campos', { kind: 'typed', content: 'Lia Campos' })])), 1)
})

test('only signatures of the current file enter the copy, and an inspector never opens the one of another', async () => {
  const { portal, send } = await enter(api, 'gestor')
  const inspector = await enter(api, 'fiscal')
  const mine = await inspector.portal.listContracts({})
  const { items } = await portal.listContracts({ status: 'active' })
  const other = items.find(({ inspectorName }) => inspectorName !== mine.items[0].inspectorName) ?? assert.fail()
  const address = `/api/contracts/${other.id}/signed-document`
  assert.equal((await send(address)).status, 422)
  const { version } = await portal.getContract(other.id)
  const signed = await portal.signDocument(other.id, { version, mark: { kind: 'typed', content: 'Marcos Tavares' }, password: PASSWORD })
  const response = await send(address)
  assert.equal(response.status, 200)
  assert.match(response.headers.get('content-disposition') ?? '', /^inline; filename="assinado-/)
  assert.equal(await countPages(new Uint8Array(await response.arrayBuffer())), 2)
  assert.equal((await inspector.send(address)).status, 404)
  await portal.updateContract(other.id, { version: signed.version, data: signed, document: new File([new Uint8Array(buildExamplePdf('Outro'))], 'outro.pdf') })
  assert.equal((await send(address)).status, 422)
})
