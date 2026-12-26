import type { Contract } from './types.ts'

type SearchableContract = Pick<Contract, 'number' | 'subject' | 'supplierName' | 'supplierCnpj'>

export function normalizeText(text: string): string {
  return text.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase()
}

const removePunctuation = (text: string) => text.replace(/[^0-9a-z]/g, '')

function matchesCnpj(cnpj: string, word: string): boolean {
  const code = removePunctuation(word)
  return /\d/.test(code) && normalizeText(cnpj).includes(code)
}

export function matchesQuery(contract: SearchableContract, query: string): boolean {
  const text = normalizeText([contract.number, contract.subject, contract.supplierName].join('\n'))
  const words = normalizeText(query).split(/\s+/).filter(Boolean)
  return words.every((word) => text.includes(word) || matchesCnpj(contract.supplierCnpj, word))
}
