import { addDays } from '../../src/domain/dates.ts'
import { parseQuery } from '../../src/domain/search.ts'
import type { ContractFilters, ContractStatus, ExpiryRange, User } from '../../src/domain/types.ts'
import { inspectorScope } from './contract-read.ts'

const RANGE_SIZE = 30

export type Conditions = { where: string; values: unknown[] }
export type AddValue = (value: unknown) => string

export const containsText = (text: string) => `%${text.replace(/[\\%_]/g, '\\$&')}%`

const STATUS_CONDITIONS: Record<ContractStatus, (today: string) => string> = {
  active: (today) => `c.closed_at IS NULL AND c.end_date >= ${today}`,
  overdue: (today) => `c.closed_at IS NULL AND c.end_date < ${today}`,
  closed: () => 'c.closed_at IS NOT NULL',
}

function isInRange(range: ExpiryRange, today: string, add: AddValue): string {
  const firstDay = range === RANGE_SIZE ? 0 : range - RANGE_SIZE + 1
  return `c.closed_at IS NULL AND c.end_date BETWEEN ${add(addDays(today, firstDay))} AND ${add(addDays(today, range))}`
}

function matchesWords(query: string, add: AddValue): string[] {
  return parseQuery(query).map(({ text, cnpjPart }) => {
    const inText = `c.search_text LIKE ${add(containsText(text))}`
    if (cnpjPart === null) return inText
    return `(${inText} OR c.supplier_id = ANY (ARRAY(SELECT id FROM suppliers WHERE lower(cnpj) LIKE ${add(containsText(cnpjPart))})))`
  })
}

export function buildConditions(filters: ContractFilters, user: User, today: string): Conditions {
  const values: unknown[] = []
  const add: AddValue = (value) => `$${values.push(value)}`
  const equals = (column: string, value: number | null | undefined) => value != null && `${column} = ${add(value)}`
  const conditions = [
    equals('c.inspector_id', inspectorScope(user)),
    equals('c.supplier_id', filters.supplierId),
    equals('c.inspector_id', filters.inspectorId),
    filters.status && STATUS_CONDITIONS[filters.status](filters.status === 'closed' ? '' : `${add(today)}::date`),
    filters.expiryRange && isInRange(filters.expiryRange, today, add),
    ...matchesWords(filters.query ?? '', add),
  ]
  return { where: conditions.filter(Boolean).join(' AND ') || 'true', values }
}
