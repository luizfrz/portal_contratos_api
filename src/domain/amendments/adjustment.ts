import type { AmendmentChange } from '../types.ts'
import { adjustByPercentage, MAX_VALUE_IN_CENTS } from '../money.ts'
import type { AmendmentRule } from './rule.ts'

const MAX_PERCENTAGE = 1_000
const problem = (message: string) => ({ field: 'percentage', message })

export const adjustmentRule: AmendmentRule<Extract<AmendmentChange, { type: 'adjustment' }>> = {
  findProblem(contract, { percentage }) {
    if (!Number.isFinite(percentage) || percentage === 0) return problem('Informe o percentual, como 4,56.')
    if (percentage <= -100) return problem('A redução precisa ser menor que 100%.')
    if (percentage > MAX_PERCENTAGE) return problem('O percentual precisa ser de até 1.000%.')
    const newValueInCents = adjustByPercentage(contract.valueInCents, percentage)
    if (newValueInCents === contract.valueInCents) return problem('O percentual é pequeno demais para mudar o valor.')
    if (newValueInCents <= 0) return problem('O valor do contrato não pode chegar a zero.')
    if (newValueInCents > MAX_VALUE_IN_CENTS) return problem('O valor do contrato ficaria acima do máximo aceito.')
    return null
  },
  apply: (contract, { percentage }) => ({
    valueInCents: adjustByPercentage(contract.valueInCents, percentage),
    endDate: contract.endDate,
    percentage,
  }),
}
