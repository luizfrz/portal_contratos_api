import type { AmendmentChange, Contract, OccurrenceInput } from '@/domain/types'
import { addDays } from '../../domain/dates.ts'
import {
  amendContract,
  buildContract,
  registerOccurrence,
  terminateContract,
  toContractFields,
  type ContractParties,
} from '../../domain/contract-changes.ts'
import { CONTRACTS, MANAGER_ID, SUPPLIERS, USERS, type SeedContract } from './seed.ts'
import type { MockDatabase } from './storage.ts'

const BYTES_PER_SEQUENCE = 9_731
const MINIMUM_DOCUMENT_BYTES = 180_000

type SeedEvent = { daysAgo: number; apply(contract: Contract): Contract }

function findRecord<Item extends { id: number }>(records: Item[], id: number): Item {
  const record = records.find((candidate) => candidate.id === id)
  if (!record) throw new Error(`Seed refers to a missing record: ${id}`)
  return record
}

const manager = findRecord(USERS, MANAGER_ID)
const signOn = (authorName: string, date: string) => ({ authorName, createdAt: `${date}T13:00:00.000Z` })

function toChange(amendment: NonNullable<SeedContract['amendments']>[number], endDate: string): AmendmentChange {
  if (amendment.type !== 'term') return amendment
  return { type: 'term', newEndDate: addDays(endDate, amendment.extensionInDays) }
}

function listEvents(seed: SeedContract, today: string): SeedEvent[] {
  const inspector = findRecord(USERS, seed.inspectorId)
  const amendments = (seed.amendments ?? []).map((amendment) => ({
    daysAgo: amendment.daysAgo,
    apply: (contract: Contract) =>
      amendContract(
        contract,
        { ...toChange(amendment, contract.endDate), justification: amendment.justification },
        signOn(manager.name, addDays(today, -amendment.daysAgo)),
      ),
  }))
  const occurrences = (seed.occurrences ?? []).map(({ daysAgo, severity, description }) => ({
    daysAgo,
    apply: (contract: Contract) => {
      const occurrence: OccurrenceInput = { severity, description, occurredOn: addDays(today, -daysAgo) }
      return registerOccurrence(contract, occurrence, signOn(inspector.name, occurrence.occurredOn))
    },
  }))
  return [...amendments, ...occurrences].toSorted((first, second) => second.daysAgo - first.daysAgo)
}

function registerSeed(seed: SeedContract, id: number, today: string): Contract {
  const parties: ContractParties = {
    supplier: findRecord(SUPPLIERS, seed.supplierId),
    inspector: findRecord(USERS, seed.inspectorId),
  }
  const endDate = addDays(today, seed.initialEndInDays)
  const startDate = addDays(endDate, -seed.durationInDays)
  const number = `${seed.sequence}/${startDate.slice(0, 4)}`
  const input = { ...seed, number, startDate, endDate, supplierCnpj: parties.supplier.cnpj, supplierName: parties.supplier.name }
  const contract = buildContract(id, toContractFields(input, parties), signOn(manager.name, startDate))
  return {
    ...contract,
    document: {
      sha256: seed.sequence.padStart(64, '0'),
      name: `contrato-${number.replace('/', '-')}.pdf`,
      sizeInBytes: MINIMUM_DOCUMENT_BYTES + Number(seed.sequence) * BYTES_PER_SEQUENCE,
    },
  }
}

function buildSeedContract(seed: SeedContract, id: number, today: string): Contract {
  const contract = listEvents(seed, today).reduce((current, event) => event.apply(current), registerSeed(seed, id, today))
  if (!seed.closure) return contract
  return terminateContract(contract, seed.closure.reason, signOn(manager.name, addDays(today, -seed.closure.daysAgo)))
}

export function buildSeed(today: string): MockDatabase {
  return {
    users: USERS,
    suppliers: SUPPLIERS,
    contracts: CONTRACTS.map((seed, index) => buildSeedContract(seed, index + 1, today)),
    currentUserId: null,
  }
}
