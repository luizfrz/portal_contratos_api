import type { AmendmentChange } from '../types.ts'
import { adjustmentRule } from './adjustment.ts'
import type { AmendableContract, AmendmentOutcome, AmendmentProblem, AmendmentRule } from './rule.ts'
import { termRule } from './term.ts'
import { valueRule } from './value.ts'

type AmendmentType = AmendmentChange['type']
type ChangeOf = { [Type in AmendmentType]: Extract<AmendmentChange, { type: Type }> }

const RULES: { [Type in AmendmentType]: AmendmentRule<ChangeOf[Type]> } = {
  term: termRule,
  value: valueRule,
  adjustment: adjustmentRule,
}

export function findAmendmentProblem<Type extends AmendmentType>(
  contract: AmendableContract,
  change: { type: Type } & ChangeOf[Type],
): AmendmentProblem | null {
  return RULES[change.type].findProblem(contract, change)
}

export function applyAmendment<Type extends AmendmentType>(
  contract: AmendableContract,
  change: { type: Type } & ChangeOf[Type],
): AmendmentOutcome {
  return RULES[change.type].apply(contract, change)
}

export type { AmendableContract, AmendmentOutcome } from './rule.ts'
export { exceedsIncreaseLimit, getIncreasePercentage, INCREASE_WARNING_PERCENTAGE, sumIncreases } from './increases.ts'
