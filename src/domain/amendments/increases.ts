import type { Amendment } from '../types.ts'

export const INCREASE_WARNING_PERCENTAGE = 25

type ValueChange = Pick<Amendment, 'type' | 'previousValueInCents' | 'newValueInCents'>

export function sumIncreases(amendments: ValueChange[]): number {
  return amendments
    .filter((amendment) => amendment.type === 'value')
    .map((amendment) => amendment.newValueInCents - amendment.previousValueInCents)
    .filter((difference) => difference > 0)
    .reduce((total, difference) => total + difference, 0)
}

export function getIncreasePercentage(increaseInCents: number, initialValueInCents: number): number {
  return (increaseInCents / initialValueInCents) * 100
}

export function exceedsIncreaseLimit(increaseInCents: number, initialValueInCents: number): boolean {
  return increaseInCents * 100 > initialValueInCents * INCREASE_WARNING_PERCENTAGE
}
