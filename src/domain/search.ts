import type { Contract } from './types.ts'

type SearchableContract = Pick<Contract, 'number' | 'subject' | 'supplierName' | 'supplierCnpj'>
export type SearchWord = { text: string; cnpjPart: string | null }

export function normalizeText(text: string): string {
  return text.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase()
}

export function buildSearchText({ number, subject, supplierName }: Omit<SearchableContract, 'supplierCnpj'>): string {
  return normalizeText([number, subject, supplierName].join('\n'))
}

function parseWord(text: string): SearchWord {
  const code = text.replace(/[^0-9a-z]/g, '')
  return { text, cnpjPart: /\d/.test(code) ? code : null }
}

export function parseQuery(query: string): SearchWord[] {
  return normalizeText(query).split(/\s+/).filter(Boolean).map(parseWord)
}

export function matchesQuery(contract: SearchableContract, query: string): boolean {
  const searchText = buildSearchText(contract)
  const cnpj = normalizeText(contract.supplierCnpj)
  return parseQuery(query).every(({ text, cnpjPart }) => searchText.includes(text) || (cnpjPart !== null && cnpj.includes(cnpjPart)))
}
