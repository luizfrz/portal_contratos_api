import type { Contract } from '../types.ts'

export type AmendableContract = Pick<Contract, 'valueInCents' | 'startDate' | 'endDate'>
export type AmendmentOutcome = { valueInCents: number; endDate: string; percentage: number | null }
export type AmendmentProblem = { field: string; message: string }

export type AmendmentRule<Change> = {
  findProblem(contract: AmendableContract, change: Change): AmendmentProblem | null
  apply(contract: AmendableContract, change: Change): AmendmentOutcome
}
