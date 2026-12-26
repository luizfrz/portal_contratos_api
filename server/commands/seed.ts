import { dateInBrasilia } from '../../src/domain/dates.ts'
import { requireEnv, withClient } from '../database/connect.ts'
import { seed } from '../database/seed.ts'

const password = requireEnv('SEED_PASSWORD')
await withClient(requireEnv('DATABASE_URL'), (client) => seed(client, dateInBrasilia(new Date()), password))
console.log('Dados de exemplo gravados.')
