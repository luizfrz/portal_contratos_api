import { addDays } from '../../src/domain/dates.ts'
import type { ContractPage, ContractSummary, Dashboard, Expiration } from '../../src/domain/types.ts'
import type { Queryable } from '../database/connect.ts'
import type { Conditions } from './contract-filters.ts'
import { CONTRACT_TABLES, SUMMARY_COLUMNS } from './contract-read.ts'

const PAGE_SIZE = 20
const LAST_ALERT_DAY = 90

export async function readPage(database: Queryable, { where, values }: Conditions, requestedPage: number): Promise<ContractPage> {
  const totals = await database.query<Pick<ContractPage, 'totalCount' | 'totalInCents'>>(
    `SELECT count(*) AS "totalCount", coalesce(sum(c.value_in_cents), 0) AS "totalInCents" FROM contracts c WHERE ${where}`,
    values,
  )
  const pageCount = Math.max(1, Math.ceil(totals.rows[0].totalCount / PAGE_SIZE))
  const page = Math.min(requestedPage, pageCount)
  const { rows: items } = await database.query<ContractSummary>(
    `SELECT ${SUMMARY_COLUMNS} FROM ${CONTRACT_TABLES} WHERE ${where}
     ORDER BY (c.closed_at IS NOT NULL), c.end_date, c.id LIMIT ${PAGE_SIZE} OFFSET ${(page - 1) * PAGE_SIZE}`,
    values,
  )
  return { items, ...totals.rows[0], page, pageCount }
}

export async function readDashboard(database: Queryable, { where, values }: Conditions, today: string): Promise<Dashboard> {
  const day = `$${values.length + 1}::date`
  const lastDay = `$${values.length + 2}::date`
  const isActive = `c.end_date >= ${day}`
  const [totals, expirations] = await Promise.all([
    database.query<Omit<Dashboard, 'today' | 'expirations'>>(
      `SELECT count(*) FILTER (WHERE ${isActive}) AS "activeCount",
         coalesce(sum(c.value_in_cents) FILTER (WHERE ${isActive}), 0) AS "activeTotalInCents",
         count(*) FILTER (WHERE NOT ${isActive}) AS "overdueCount"
       FROM contracts c WHERE c.closed_at IS NULL AND ${where}`,
      [...values, today],
    ),
    database.query<Expiration>(
      `SELECT c.end_date AS "endDate", count(*) AS "contractCount", sum(c.value_in_cents) AS "totalInCents"
       FROM contracts c WHERE c.closed_at IS NULL AND c.end_date BETWEEN ${day} AND ${lastDay} AND ${where}
       GROUP BY c.end_date ORDER BY c.end_date`,
      [...values, today, addDays(today, LAST_ALERT_DAY)],
    ),
  ])
  return { today, ...totals.rows[0], expirations: expirations.rows }
}
