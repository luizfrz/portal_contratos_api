import type { ContractStatus, ContractSummary, Expiration, ExpiryRange } from './types.ts'
import { daysBetween } from './dates.ts'

export const EXPIRY_RANGES = [30, 60, 90] as const satisfies readonly ExpiryRange[]

type Deadline = Pick<ContractSummary, 'endDate' | 'closedAt'>
export type RangeTotal = { range: ExpiryRange; contractCount: number; totalInCents: number }
export type DeadlineTone = 'due30' | 'due60' | 'due90' | 'overdue' | 'distant' | 'closed'

export function getContractStatus(contract: Deadline, today: string): ContractStatus {
  if (contract.closedAt) return 'closed'
  return contract.endDate < today ? 'overdue' : 'active'
}

function findRangeOfDay(day: number): ExpiryRange | null {
  if (day < 0) return null
  return EXPIRY_RANGES.find((range) => day <= range) ?? null
}

export function getExpiryRange(contract: Deadline, today: string): ExpiryRange | null {
  if (contract.closedAt) return null
  return findRangeOfDay(daysBetween(today, contract.endDate))
}

export function getDeadlineTone(contract: Deadline, today: string): DeadlineTone {
  const status = getContractStatus(contract, today)
  if (status !== 'active') return status
  const range = getExpiryRange(contract, today)
  return range ? `due${range}` : 'distant'
}

export function sumByRange(expirations: Expiration[], today: string): RangeTotal[] {
  return EXPIRY_RANGES.map((range) => {
    const inRange = expirations.filter(({ endDate }) => findRangeOfDay(daysBetween(today, endDate)) === range)
    return {
      range,
      contractCount: inRange.reduce((total, { contractCount }) => total + contractCount, 0),
      totalInCents: inRange.reduce((total, { totalInCents }) => total + totalInCents, 0),
    }
  })
}
