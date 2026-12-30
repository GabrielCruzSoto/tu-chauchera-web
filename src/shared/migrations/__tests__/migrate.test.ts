import { describe, it, expect, beforeEach } from 'vitest'
import type { ObligationsStore, CategoriesStore, CreditCardsStore } from '@/shared/types/domain'
import {
  migrateDomainPayload,
  unwrapDomainEnvelope,
  wrapDomainEnvelope,
  validateDomainPayload,
} from '../migrate'
import {
  DOMAIN_MIGRATIONS,
  registerMigration,
  CURRENT_SCHEMA_VERSIONS,
  migrateCreditCardsV1ToV2,
} from '../registry'

describe('Envelope & Migration Engine with Runtime Zod Validation', () => {
  beforeEach(() => {
    DOMAIN_MIGRATIONS.obligations = []
    DOMAIN_MIGRATIONS.categories = []
    DOMAIN_MIGRATIONS.incomes = []
    DOMAIN_MIGRATIONS.settings = []
    DOMAIN_MIGRATIONS.credit_cards = [{ fromVersion: 1, toVersion: 2, migrate: migrateCreditCardsV1ToV2 }]
    DOMAIN_MIGRATIONS.preferences = []
    DOMAIN_MIGRATIONS.accounts = []
    CURRENT_SCHEMA_VERSIONS.obligations = 1
    CURRENT_SCHEMA_VERSIONS.categories = 1
    CURRENT_SCHEMA_VERSIONS.incomes = 1
    CURRENT_SCHEMA_VERSIONS.settings = 1
    CURRENT_SCHEMA_VERSIONS.credit_cards = 2
    CURRENT_SCHEMA_VERSIONS.preferences = 1
    CURRENT_SCHEMA_VERSIONS.accounts = 1
  })

  describe('Envelope Wrapping & Unwrapping', () => {
    it('wraps payload into standard versioned envelope', () => {
      const payload = { categories: {} }
      const envelope = wrapDomainEnvelope('categories', payload, 1)

      expect(envelope).toMatchObject({
        schemaVersion: 1,
        domain: 'categories',
        payload: { categories: {} },
      })
      expect(typeof envelope.updatedAt).toBe('string')
    })

    it('unwraps standard envelope extracting version and inner payload', () => {
      const envelope = {
        schemaVersion: 2,
        domain: 'categories',
        updatedAt: '2026-08-31T20:00:00Z',
        payload: { categories: {} },
      }

      const { schemaVersion, payload } = unwrapDomainEnvelope('categories', envelope)
      expect(schemaVersion).toBe(2)
      expect(payload).toEqual({ categories: {} })
    })

    it('unwraps legacy unwrapped payload and defaults version to 1', () => {
      const legacy = {
        categories: {},
      }

      const { schemaVersion, payload } = unwrapDomainEnvelope('categories', legacy)
      expect(schemaVersion).toBe(1)
      expect(payload).toEqual(legacy)
    })
  })

  describe('Zod Runtime Validation', () => {
    it('validates a valid categories store schema', () => {
      const validStore = {
        categories: {
          'cat-1': {
            id: 'cat-1',
            name: 'Servicios',
            color: 'blue-500',
            createdAt: '2026-08-31',
            updatedAt: '2026-08-31',
          },
        },
      }

      expect(() => validateDomainPayload('categories', validStore)).not.toThrow()
    })

    it('validates a valid credit_cards store schema', () => {
      const validCcStore = {
        accounts: {
          'acc-1': {
            id: 'acc-1',
            institution: 'Banco Santander',
            accountName: 'Visa Signature',
            creditLimitCents: 2000000,
            closingDay: 20,
            dueDay: 5,
            plastics: [
              {
                id: 'plas-1',
                accountId: 'acc-1',
                holderName: 'Gabriel Cruz',
                lastFourDigits: '1234',
                type: 'TITULAR',
                createdAt: '2026-09-01',
                updatedAt: '2026-09-01',
              },
            ],
            createdAt: '2026-09-01',
            updatedAt: '2026-09-01',
          },
        },
        purchases: {},
      }

      expect(() => validateDomainPayload('credit_cards', validCcStore)).not.toThrow()
    })

    it('validates a valid preferences store schema', () => {
      const validPrefStore = {
        preferences: {
          currency: 'CLP',
          dateFormat: 'DD/MM/YYYY',
          theme: 'dark',
          updatedAt: '2026-09-01T10:00:00.000Z',
        },
      }

      expect(() => validateDomainPayload('preferences', validPrefStore)).not.toThrow()
    })

    it('validates and preserves type, isRecurringIndefinite and p2pMetadata in obligations store schema', () => {
      const validOblStore = {
        obligations: {
          'exp-1': {
            id: 'exp-1',
            type: 'EXPENSE',
            categoryId: 'cat-servicios',
            subcategory: 'Enel Luz',
            detail: 'Luz mes',
            totalAmountCents: 1200000,
            totalInstallments: 60,
            currentInstallment: 1,
            installmentAmountCents: 20000,
            isRecurringIndefinite: true,
            startDate: '2026-09-01',
            dueDay: 15,
            status: 'PENDING',
            createdAt: '2026-09-01',
            updatedAt: '2026-09-01',
          },
          'p2p-1': {
            id: 'p2p-1',
            type: 'P2P_DEBT',
            categoryId: 'cat-terceros',
            subcategory: 'Isis Paris',
            detail: 'Préstamo',
            totalAmountCents: 500000,
            totalInstallments: 5,
            currentInstallment: 1,
            installmentAmountCents: 100000,
            startDate: '2026-09-01',
            dueDay: 30,
            status: 'PENDING',
            createdAt: '2026-09-01',
            updatedAt: '2026-09-01',
            p2pMetadata: {
              role: 'LENT_MY_CARD',
              thirdPartyContactId: 'contact-1',
              thirdPartyName: 'Isis Paris',
              productDescription: 'Préstamo',
              baseInstallmentAmountCents: 100000,
              principalAmountCents: 500000,
              interestAmountCents: 300000,
              installmentScheduleMode: 'VARIABLE',
              customInstallmentAmountsCents: [250000, 250000, 300000],
              totalMonthlyChargeCents: 100000,
            },
          },
        },
        contacts: {
          'contact-1': {
            id: 'contact-1',
            name: 'Isis Paris',
            relationship: 'Amiga',
            notes: 'Cuenta RUT',
            createdAt: '2026-09-01',
            updatedAt: '2026-09-01',
          },
        },
        installments: {
          'inst-1': {
            id: 'inst-1',
            obligationId: 'exp-1',
            installmentNumber: 1,
            dueDate: '2026-09-15',
            amountCents: 20000,
            status: 'PENDING',
            originalDueDate: '2026-09-15',
            isOverdueRollover: false,
          },
        },
      }

      const validated = validateDomainPayload<ObligationsStore>('obligations', validOblStore)
      expect(validated.obligations['exp-1']?.type).toBe('EXPENSE')
      expect(validated.obligations['exp-1']?.isRecurringIndefinite).toBe(true)
      expect(validated.obligations['p2p-1']?.type).toBe('P2P_DEBT')
      expect(validated.obligations['p2p-1']?.p2pMetadata?.thirdPartyContactId).toBe('contact-1')
      expect(validated.obligations['p2p-1']?.p2pMetadata?.thirdPartyName).toBe('Isis Paris')
      expect(validated.obligations['p2p-1']?.p2pMetadata?.principalAmountCents).toBe(500000)
      expect(validated.obligations['p2p-1']?.p2pMetadata?.interestAmountCents).toBe(300000)
      expect(validated.obligations['p2p-1']?.p2pMetadata?.installmentScheduleMode).toBe('VARIABLE')
      expect(validated.obligations['p2p-1']?.p2pMetadata?.customInstallmentAmountsCents).toEqual([
        250000, 250000, 300000,
      ])
      expect(validated.contacts?.['contact-1']?.name).toBe('Isis Paris')
      expect(validated.installments['inst-1']?.originalDueDate).toBe('2026-09-15')
    })

    it('auto-heals legacy obligations where type was missing but characteristics match recurring expense', () => {
      const legacyStore = {
        obligations: {
          'legacy-exp': {
            id: 'legacy-exp',
            categoryId: 'cat-servicios',
            subcategory: 'Aguas Andina',
            detail: 'Agua potable',
            totalAmountCents: 1689000,
            totalInstallments: 60,
            currentInstallment: 1,
            installmentAmountCents: 28150,
            startDate: '2026-09-01',
            dueDay: 30,
            status: 'PENDING',
            createdAt: '2026-09-01',
            updatedAt: '2026-09-01',
          },
        },
        installments: {},
      }

      const validated = validateDomainPayload<ObligationsStore>('obligations', legacyStore)
      expect(validated.obligations['legacy-exp']?.type).toBe('EXPENSE')
      expect(validated.obligations['legacy-exp']?.isRecurringIndefinite).toBe(true)
    })

    it('throws ZodError on corrupted or invalid payload shape', () => {
      const corruptedStore = {
        categories: {
          'cat-1': {
            id: 'cat-1',
            // missing 'name' and 'color'
          },
        },
      }

      expect(() => validateDomainPayload('categories', corruptedStore)).toThrow()
    })
  })

  describe('Sequential Migrations Pipeline', () => {
    it('returns unchanged payload if already on target version and valid', () => {
      const payload = {
        categories: {},
      }
      const envelope = wrapDomainEnvelope('categories', payload, 1)

      const result = migrateDomainPayload('categories', envelope)
      expect(result.wasMigrated).toBe(false)
      expect(result.fromVersion).toBe(1)
      expect(result.toVersion).toBe(1)
      expect(result.data).toEqual(payload)
    })

    it('applies sequential migrations across multiple versions (v1 -> v2 -> v3)', () => {
      CURRENT_SCHEMA_VERSIONS.categories = 3

      interface LegacyCategoryItem {
        id?: string
        name?: string
        color?: string
        createdAt?: string
        updatedAt?: string
      }
      interface LegacyCategoriesStore {
        categories?: Record<string, LegacyCategoryItem>
      }

      // v1 -> v2: Add default color if missing
      registerMigration('categories', {
        fromVersion: 1,
        toVersion: 2,
        migrate: (rawData: unknown) => {
          const data = rawData as LegacyCategoriesStore
          const updatedCategories: Record<string, LegacyCategoryItem> = {}
          for (const [id, cat] of Object.entries(data.categories ?? {})) {
            updatedCategories[id] = {
              ...cat,
              color: cat.color ?? 'gray-500',
            }
          }
          return { categories: updatedCategories }
        },
      })

      // v2 -> v3: Add timestamps if missing
      registerMigration('categories', {
        fromVersion: 2,
        toVersion: 3,
        migrate: (rawData: unknown) => {
          const data = rawData as LegacyCategoriesStore
          const updatedCategories: Record<string, LegacyCategoryItem> = {}
          for (const [id, cat] of Object.entries(data.categories ?? {})) {
            updatedCategories[id] = {
              ...cat,
              createdAt: cat.createdAt ?? '2026-08-31',
              updatedAt: cat.updatedAt ?? '2026-08-31',
            }
          }
          return { categories: updatedCategories }
        },
      })

      // Legacy v1 payload (without envelope or timestamps or color)
      const legacyPayload = {
        categories: {
          'cat-1': {
            id: 'cat-1',
            name: 'Supermercado',
          },
        },
      }

      const result = migrateDomainPayload<CategoriesStore>('categories', legacyPayload)
      expect(result.wasMigrated).toBe(true)
      expect(result.fromVersion).toBe(1)
      expect(result.toVersion).toBe(3)
      expect(result.data.categories['cat-1']).toEqual({
        id: 'cat-1',
        name: 'Supermercado',
        color: 'gray-500',
        createdAt: '2026-08-31',
        updatedAt: '2026-08-31',
      })
    })

    it('prevents execution and throws if payload is from a newer unsupported version', () => {
      CURRENT_SCHEMA_VERSIONS.categories = 1
      const futureEnvelope = wrapDomainEnvelope('categories', { categories: {} }, 3)

      expect(() => {
        migrateDomainPayload('categories', futureEnvelope)
      }).toThrow(/newer than the app's supported version/)
    })

    it('throws when a migration step is missing between versions', () => {
      CURRENT_SCHEMA_VERSIONS.categories = 3
      const v1Envelope = wrapDomainEnvelope('categories', { categories: {} }, 1)

      expect(() => migrateDomainPayload('categories', v1Envelope)).toThrow(
        /missing migration step at version 1/,
      )
    })
  })

  describe('Additional unwrap, validate, and schema auto-heal branches', () => {
    it('throws on null or primitive raw content', () => {
      expect(() => unwrapDomainEnvelope('categories', null)).toThrow(/expected object/)
      expect(() => unwrapDomainEnvelope('categories', 'invalid')).toThrow(/expected object/)
    })

    it('handles non-numeric envelope schemaVersion and legacy schemaVersion', () => {
      const badEnv = unwrapDomainEnvelope('categories', {
        schemaVersion: 'abc',
        domain: 'categories',
        payload: { categories: {} },
      })
      expect(badEnv.schemaVersion).toBe(1)

      const strEnv = unwrapDomainEnvelope('categories', {
        schemaVersion: '2',
        domain: 'categories',
        payload: { categories: {} },
      })
      expect(strEnv.schemaVersion).toBe(2)

      const legacyNum = unwrapDomainEnvelope('categories', {
        schemaVersion: 2,
        categories: {},
      })
      expect(legacyNum.schemaVersion).toBe(2)

      const legacyStr = unwrapDomainEnvelope('categories', {
        schemaVersion: '3',
        categories: {},
      })
      expect(legacyStr.schemaVersion).toBe(3)

      const legacyBad = unwrapDomainEnvelope('categories', {
        schemaVersion: 'not-a-num',
        categories: {},
      })
      expect(legacyBad.schemaVersion).toBe(1)
    })

    it('validates incomes, settings, and falls through unknown domain', () => {
      expect(() =>
        validateDomainPayload('incomes', {
          incomes: {
            'inc-1': {
              id: 'inc-1',
              description: 'Sueldo',
              amountCents: 100000,
              type: 'FIXED',
              period: '2026-01',
              createdAt: '2026-01-01',
            },
          },
        }),
      ).not.toThrow()

      expect(() =>
        validateDomainPayload('settings', {
          passwordSentinel: 'abc',
          createdAt: '2026-01-01',
        }),
      ).not.toThrow()

      const custom = { any: true }
      // @ts-expect-error testing default branch
      expect(validateDomainPayload('custom_unknown', custom)).toBe(custom)
    })

    it('auto-heals obligations missing type using p2pMetadata, isRecurringIndefinite, and cat-suscrip', () => {
      const store = {
        obligations: {
          'obl-p2p': {
            id: 'obl-p2p',
            categoryId: 'cat-other',
            subcategory: 'Amigo',
            detail: 'Préstamo',
            totalAmountCents: 10000,
            totalInstallments: 1,
            currentInstallment: 1,
            installmentAmountCents: 10000,
            startDate: '2026-01-01',
            dueDay: 10,
            status: 'PENDING',
            createdAt: '',
            updatedAt: '',
            p2pMetadata: {
              role: 'DIRECT_LOAN_GIVEN',
              thirdPartyName: 'Amigo',
              productDescription: 'Préstamo',
              baseInstallmentAmountCents: 10000,
              totalMonthlyChargeCents: 10000,
            },
          },
          'obl-rec': {
            id: 'obl-rec',
            categoryId: 'cat-other',
            subcategory: 'Gym',
            detail: 'Mensual',
            totalAmountCents: 30000,
            totalInstallments: 1,
            currentInstallment: 1,
            installmentAmountCents: 30000,
            isRecurringIndefinite: true,
            startDate: '2026-01-01',
            dueDay: 5,
            status: 'PENDING',
            createdAt: '',
            updatedAt: '',
          },
          'obl-sub': {
            id: 'obl-sub',
            categoryId: 'cat-suscrip',
            subcategory: 'Stream',
            detail: 'Plan',
            totalAmountCents: 120000,
            totalInstallments: 12,
            currentInstallment: 1,
            installmentAmountCents: 10000,
            startDate: '2026-01-01',
            dueDay: 1,
            status: 'PENDING',
            createdAt: '',
            updatedAt: '',
          },
          'obl-plain': {
            id: 'obl-plain',
            categoryId: 'cat-other',
            subcategory: 'Otro',
            detail: 'Simple',
            totalAmountCents: 50000,
            totalInstallments: 5,
            currentInstallment: 1,
            installmentAmountCents: 10000,
            startDate: '2026-01-01',
            dueDay: 1,
            status: 'PENDING',
            createdAt: '',
            updatedAt: '',
          },
        },
        installments: {},
      }

      const validated = validateDomainPayload<ObligationsStore>('obligations', store)
      expect(validated.obligations['obl-p2p']?.type).toBe('P2P_DEBT')
      expect(validated.obligations['obl-rec']?.type).toBe('EXPENSE')
      expect(validated.obligations['obl-sub']?.type).toBe('EXPENSE')
      expect(validated.obligations['obl-sub']?.isRecurringIndefinite).toBe(true)
      expect(validated.obligations['obl-plain']?.type).toBeUndefined()
    })

    it('migrates legacy v1 credit_cards payload to v2 non-destructively defaulting currency to CLP', () => {
      const legacyV1 = {
        accounts: {
          'acc-1': {
            id: 'acc-1',
            institution: 'Banco Estado',
            accountName: 'Visa',
            creditLimitCents: 1000000,
            closingDay: 20,
            dueDay: 5,
            plastics: [],
            createdAt: '2026-01-01',
            updatedAt: '2026-01-01',
          },
        },
        purchases: {
          'p-1': {
            id: 'p-1',
            accountId: 'acc-1',
            plasticId: 'pl-1',
            description: 'Supermercado',
            purchaseDate: '2026-01-10',
            totalAmountCents: 50000,
            totalInstallments: 1,
            firstInstallmentPeriod: '2026-02',
            payerType: 'PROPIO',
            createdAt: '2026-01-10',
            updatedAt: '2026-01-10',
          },
        },
      }
      const result = migrateDomainPayload<CreditCardsStore>('credit_cards', legacyV1)
      expect(result.wasMigrated).toBe(true)
      expect(result.fromVersion).toBe(1)
      expect(result.toVersion).toBe(2)
      expect(result.data.purchases['p-1']?.currency).toBe('CLP')
      expect(result.data.purchases['p-1']?.totalAmountCents).toBe(50000)

      // Also handles empty/undefined payload safely
      expect(migrateCreditCardsV1ToV2(undefined)).toEqual({ accounts: {}, purchases: {} })
    })

    it('validates accounts store schema with accounts, goals, and transfers', () => {
      expect(() =>
        validateDomainPayload('accounts', {
          accounts: {
            'a-1': {
              id: 'a-1',
              name: 'Cuenta Corriente',
              type: 'BANK_CHECKING',
              initialBalanceCents: 500000,
              reconciledAt: '2026-12-01',
              createdAt: '2026-12-01',
              updatedAt: '2026-12-01',
            },
          },
          goals: {
            'g-1': {
              id: 'g-1',
              name: 'Fondo Emergencia',
              targetAmountCents: 2000000,
              currentAmountCents: 300000,
              status: 'ACTIVE',
              createdAt: '2026-12-01',
              updatedAt: '2026-12-01',
            },
          },
          transfers: {
            't-1': {
              id: 't-1',
              fromAccountId: 'a-1',
              amountCents: 200000,
              transferDate: '2026-12-05',
              period: '2026-12',
              type: 'SAVINGS_CONTRIBUTION',
              description: 'Ahorro mensual',
              createdAt: '2026-12-05',
            },
          },
        }),
      ).not.toThrow()
    })
  })
})
