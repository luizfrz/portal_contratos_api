import { dateInBrasilia } from '../../src/domain/dates.ts'
import { requireDatabaseUrl, withClient } from '../database/connect.ts'
import { seed } from '../database/seed.ts'

await withClient(requireDatabaseUrl(), (client) => seed(client, dateInBrasilia(new Date())))
console.log('Dados de exemplo gravados.')
