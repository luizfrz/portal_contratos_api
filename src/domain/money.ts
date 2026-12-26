export const MAX_VALUE_IN_CENTS = 9_999_999_999_999
const PERCENTAGE_SCALE = 10_000
const WHOLE = 100 * PERCENTAGE_SCALE

const currency = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' })
const compactCurrency = new Intl.NumberFormat('pt-BR', {
  style: 'currency',
  currency: 'BRL',
  notation: 'compact',
  minimumFractionDigits: 0,
  maximumFractionDigits: 1,
})
const decimal = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 4 })
const roundedDecimal = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 2 })

export const formatMoney = (cents: number) => currency.format(cents / 100)
export const formatCompactMoney = (cents: number) => compactCurrency.format(cents / 100)
export const formatExactPercentage = (percentage: number) => `${decimal.format(percentage)}%`
export const formatRoundedPercentage = (percentage: number) => `${roundedDecimal.format(percentage)}%`

export function parseMoneyDigits(text: string): number {
  const digits = text.replace(/\D/g, '')
  return Math.min(Number(digits), MAX_VALUE_IN_CENTS)
}

export const isPercentageDraft = (text: string) => /^-?\d*([.,]\d{0,4})?$/.test(text)

export function parsePercentage(text: string): number {
  const normalized = text.trim().replace('%', '').replace(',', '.')
  return /^-?\d+(\.\d{1,4})?$/.test(normalized) ? Number(normalized) : NaN
}

export function adjustByPercentage(cents: number, percentage: number): number {
  const factor = BigInt(WHOLE + Math.round(percentage * PERCENTAGE_SCALE))
  const roundingHalf = BigInt(WHOLE / 2)
  return Number((BigInt(cents) * factor + roundingHalf) / BigInt(WHOLE))
}
