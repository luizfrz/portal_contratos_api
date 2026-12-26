import type { AmendmentChange } from '../types.ts'
import { formatDate, isValidDate } from '../dates.ts'
import type { AmendmentRule } from './rule.ts'

const problem = (message: string) => ({ field: 'newEndDate', message })

export const termRule: AmendmentRule<Extract<AmendmentChange, { type: 'term' }>> = {
  findProblem(contract, { newEndDate }) {
    if (!isValidDate(newEndDate)) return problem('Informe a nova data de término.')
    if (newEndDate === contract.endDate) return problem('Escolha uma data diferente do término atual.')
    if (newEndDate <= contract.startDate) {
      return problem(`Escolha uma data depois do início, em ${formatDate(contract.startDate)}.`)
    }
    return null
  },
  apply: (contract, { newEndDate }) => ({
    valueInCents: contract.valueInCents,
    endDate: newEndDate,
    percentage: null,
  }),
}
