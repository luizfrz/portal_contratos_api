import type { Pool } from 'pg'

export type Context = { pool: Pool; now: () => Date; portalSecret?: string; hasSignInLimit?: boolean }
