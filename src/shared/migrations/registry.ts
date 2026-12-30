/**
 * Migration Registry defining current schema versions and migration chains per domain.
 */
import type { DataDomain } from '@/shared/types/domain'
import type { DomainMigrationStep, SchemaVersion } from './types'

export const DEFAULT_LEGACY_VERSION: SchemaVersion = 1

export const CURRENT_SCHEMA_VERSIONS: Record<DataDomain, SchemaVersion> = {
  obligations: 1,
  categories: 1,
  incomes: 1,
  settings: 1,
  credit_cards: 2,
  preferences: 1,
  accounts: 1,
}

interface LegacyCreditCardsStoreV1 {
  accounts?: Record<string, unknown>
  purchases?: Record<string, Record<string, unknown>>
  schemaVersion?: string
}

/**
 * Non-destructive v1 -> v2 migration for credit_cards:
 * preserves all accounts and purchases verbatim and defaults missing purchase currency to 'CLP'.
 */
export function migrateCreditCardsV1ToV2(rawData: unknown): Record<string, unknown> {
  const data = (rawData ?? {}) as LegacyCreditCardsStoreV1
  const purchases: Record<string, Record<string, unknown>> = {}
  for (const [id, purchase] of Object.entries(data.purchases ?? {})) {
    purchases[id] = {
      ...purchase,
      currency: purchase.currency ?? 'CLP',
    }
  }
  return {
    ...data,
    accounts: data.accounts ?? {},
    purchases,
  }
}

/**
 * Ordered list of migrations per domain.
 * When a domain schema evolves (e.g. 1 -> 2 -> 3), register the step here.
 */
export const DOMAIN_MIGRATIONS: Record<DataDomain, DomainMigrationStep[]> = {
  obligations: [],
  categories: [],
  incomes: [],
  settings: [],
  credit_cards: [
    {
      fromVersion: 1,
      toVersion: 2,
      migrate: migrateCreditCardsV1ToV2,
    },
  ],
  preferences: [],
  accounts: [],
}

/**
 * Register a new migration step for a domain.
 */
export function registerMigration(domain: DataDomain, step: DomainMigrationStep): void {
  DOMAIN_MIGRATIONS[domain].push(step)
}
