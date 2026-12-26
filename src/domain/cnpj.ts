const CNPJ_LENGTH = 14
const BASE_LENGTH = 12
const HIGHEST_WEIGHT = 9
const LOWEST_WEIGHT = 2

const characterValue = (character: string) => character.charCodeAt(0) - 48

function calculateCheckDigit(characters: string): number {
  let weight = LOWEST_WEIGHT
  let sum = 0
  for (const character of [...characters].reverse()) {
    sum += characterValue(character) * weight
    weight = weight === HIGHEST_WEIGHT ? LOWEST_WEIGHT : weight + 1
  }
  const remainder = sum % 11
  return remainder < 2 ? 0 : 11 - remainder
}

export function calculateCheckDigits(base: string): string {
  const first = calculateCheckDigit(base)
  return `${first}${calculateCheckDigit(`${base}${first}`)}`
}

export function normalizeCnpj(text: string): string {
  return text.toUpperCase().replace(/[^0-9A-Z]/g, '').slice(0, CNPJ_LENGTH)
}

export const keepCnpjDigits = (text: string) => text.replace(/\D/g, '').slice(0, CNPJ_LENGTH)

export function isValidCnpj(text: string): boolean {
  const cnpj = normalizeCnpj(text)
  if (!/^[0-9A-Z]{12}\d{2}$/.test(cnpj)) return false
  if (new Set(cnpj).size === 1) return false
  return cnpj.endsWith(calculateCheckDigits(cnpj.slice(0, BASE_LENGTH)))
}

export function formatCnpj(text: string): string {
  const cnpj = normalizeCnpj(text)
  const separators: Record<number, string> = { 2: '.', 5: '.', 8: '/', 12: '-' }
  return [...cnpj].map((character, index) => `${separators[index] ?? ''}${character}`).join('')
}
