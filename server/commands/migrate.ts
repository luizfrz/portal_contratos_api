import { requireDatabaseUrl, withClient } from '../database/connect.ts'
import { migrate } from '../database/migrate.ts'

const applied = await withClient(requireDatabaseUrl(), migrate)
console.log(applied.length ? `Migrações aplicadas: ${applied.join(', ')}` : 'O banco já está atualizado.')
