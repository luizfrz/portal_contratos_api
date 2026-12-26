import type { Contract, Supplier, User } from '@/domain/types'
import { dateInBrasilia } from '../../domain/dates.ts'
import { buildSeed } from './build-seed.ts'

const STORAGE_KEY = 'portal-demo'

export type MockDatabase = {
  users: User[]
  suppliers: Supplier[]
  contracts: Contract[]
  currentUserId: number | null
  // shortcut: plain text and only for registered users, because this sign-in is a simulation; the API must hash.
  passwords?: Record<number, string>
  provisionalUserIds?: number[]
}
export type DatabaseStorage = Pick<Storage, 'getItem' | 'setItem'>
export type DatabaseStore = { read(): MockDatabase; write(database: MockDatabase): void }

export function createDatabaseStore(getStorage: () => DatabaseStorage, now: () => Date): DatabaseStore {
  return {
    read() {
      const saved = getStorage().getItem(STORAGE_KEY)
      return saved ? (JSON.parse(saved) as MockDatabase) : buildSeed(dateInBrasilia(now()))
    },
    write(database) {
      getStorage().setItem(STORAGE_KEY, JSON.stringify(database))
    },
  }
}
