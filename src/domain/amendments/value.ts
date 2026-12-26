import type { AmendmentChange } from '../types.ts'
import { formatMoney, MAX_VALUE_IN_CENTS } from '../money.ts'
import type { AmendmentRule } from './rule.ts'

const problem = (message: string) => ({ field: 'differenceInCents', message })

export const valueRule: AmendmentRule<Extract<AmendmentChange, { type: 'value' }>> = {
  findProblem(contract, { differenceInCents }) {
    if (!Number.isSafeInteger(differenceInCents) || differenceInCents === 0) return problem('Informe o valor do aditivo.')
    const newValueInCents = contract.valueInCents + differenceInCents
    if (newValueInCents <= 0) return problem(`A supressão precisa ser menor que ${formatMoney(contract.valueInCents)}.`)
    if (newValueInCents > MAX_VALUE_IN_CENTS) return problem('O valor do contrato ficaria acima do máximo aceito.')
    return null
  },
  apply: (contract, { differenceInCents }) => ({
    valueInCents: contract.valueInCents + differenceInCents,
    endDate: contract.endDate,
    percentage: null,
  }),
}
