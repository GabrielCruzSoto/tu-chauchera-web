import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { getSyncService, useSyncStore } from './syncSlice'
import { DriveStorageQuotaError } from '@/shared/services/driveErrors'
import { DriveClient } from '@/shared/services/driveClient'
import { useAuthStore } from '@/store/authSlice'
import { useSettingsStore } from '@/features/settings/store/settingsSlice'
import { useObligationsStore } from '@/features/obligations/store/obligationsSlice'
import { useIncomeStore } from '@/features/income/store/incomeSlice'
import { useCreditCardStore } from '@/features/credit-cards/store/creditCardSlice'
import { useAccountsStore } from '@/features/accounts/store/accountsSlice'
import { deriveKeyFromPassword, encryptData } from '@/shared/utils/crypto'
import { wrapDomainEnvelope } from '@/shared/migrations/migrate'
import { toMoney } from '@/shared/types/money'

describe('syncSlice', () => {
  beforeEach(() => {
    vi.restoreAllMocks()
    useSyncStore.getState().resetSync()
    useSettingsStore.getState().resetPreferences()
    useObligationsStore.getState().resetObligations()
    useIncomeStore.getState().resetIncomes()
    useCreditCardStore.getState().resetCreditCards()
    useAccountsStore.getState().resetAccounts()
    useAuthStore.setState({
      accessToken: 'mock-token',
      cryptoKey: {} as CryptoKey,
    })
  })

  afterEach(() => {
    useSyncStore.getState().resetSync()
  })

  describe('quota error handling', () => {
    it('has isQuotaExceeded default to false', () => {
      expect(useSyncStore.getState().isQuotaExceeded).toBe(false)
      expect(getSyncService()).toBeNull()
    })

    it('sets isQuotaExceeded to true when setStatus receives DriveStorageQuotaError instance', () => {
      useSyncStore.getState().setStatus('ERROR', new DriveStorageQuotaError())

      const state = useSyncStore.getState()
      expect(state.status).toBe('ERROR')
      expect(state.isQuotaExceeded).toBe(true)
      expect(state.errorMessage).toContain('storage quota has been exceeded')
    })

    it('sets isQuotaExceeded to true when setStatus receives quota error string', () => {
      useSyncStore
        .getState()
        .setStatus('ERROR', "The user's Drive storage quota has been exceeded.")

      const state = useSyncStore.getState()
      expect(state.status).toBe('ERROR')
      expect(state.isQuotaExceeded).toBe(true)
    })

    it('does not set isQuotaExceeded to true when generic error is passed', () => {
      useSyncStore.getState().setStatus('ERROR', new Error('Connection refused'))

      const state = useSyncStore.getState()
      expect(state.status).toBe('ERROR')
      expect(state.isQuotaExceeded).toBe(false)
      expect(state.errorMessage).toBe('Connection refused')
    })

    it('stringifies non-Error truthy error values and preserves lastSyncedAt when not SYNCED', () => {
      useSyncStore.getState().setStatus('SYNCED')
      const syncedAt = useSyncStore.getState().lastSyncedAt
      expect(syncedAt).not.toBeNull()

      useSyncStore.getState().setQuotaExceeded(true)
      useSyncStore.getState().setStatus('ERROR', 42)
      const state = useSyncStore.getState()
      expect(state.errorMessage).toBe('42')
      expect(state.isQuotaExceeded).toBe(true)
      expect(state.lastSyncedAt).toBe(syncedAt)
    })

    it('dismissQuotaModal sets isQuotaExceeded to false', () => {
      useSyncStore.getState().setStatus('ERROR', new DriveStorageQuotaError())
      expect(useSyncStore.getState().isQuotaExceeded).toBe(true)

      useSyncStore.getState().dismissQuotaModal()
      expect(useSyncStore.getState().isQuotaExceeded).toBe(false)
    })

    it('setQuotaExceeded explicitly controls isQuotaExceeded', () => {
      useSyncStore.getState().setQuotaExceeded(true)
      expect(useSyncStore.getState().isQuotaExceeded).toBe(true)

      useSyncStore.getState().setQuotaExceeded(false)
      expect(useSyncStore.getState().isQuotaExceeded).toBe(false)
    })

    it('clears isQuotaExceeded when status becomes SYNCED', () => {
      useSyncStore.getState().setQuotaExceeded(true)
      expect(useSyncStore.getState().isQuotaExceeded).toBe(true)

      useSyncStore.getState().setStatus('SYNCED')
      expect(useSyncStore.getState().isQuotaExceeded).toBe(false)
    })
  })

  describe('online status and sync service lifecycle', () => {
    it('transitions between OFFLINE, SYNCED, and PENDING based on pendingMutations', () => {
      useSyncStore.getState().setOnlineStatus(false)
      expect(useSyncStore.getState().isOnline).toBe(false)
      expect(useSyncStore.getState().status).toBe('OFFLINE')

      useSyncStore.getState().setOnlineStatus(true)
      expect(useSyncStore.getState().isOnline).toBe(true)
      expect(useSyncStore.getState().status).toBe('SYNCED')

      useSyncStore.setState({ pendingMutations: 2 })
      useSyncStore.getState().setOnlineStatus(true)
      expect(useSyncStore.getState().status).toBe('PENDING')
    })

    it('returns early from queueSyncDomain when no accessToken is present', () => {
      useAuthStore.setState({ accessToken: null })
      useSyncStore.getState().queueSyncDomain('obligations')
      expect(getSyncService()).toBeNull()
      expect(useSyncStore.getState().pendingMutations).toBe(0)
    })

    it('returns early from forceResync when syncService is not initialized', async () => {
      await expect(useSyncStore.getState().forceResync()).resolves.toBeUndefined()
    })

    it('builds envelopes for all syncable domains on forceResync and handles unknown domain', async () => {
      const cryptoKey = await deriveKeyFromPassword('sync-slice-test-pass')
      useAuthStore.setState({ accessToken: 'tok', cryptoKey })

      const writeDomainSpy = vi
        .spyOn(DriveClient.prototype, 'writeDomain')
        .mockResolvedValue('file-id')
      const writeMetaSpy = vi
        .spyOn(DriveClient.prototype, 'writeMeta')
        .mockResolvedValue('meta-id')

      useObligationsStore.getState().setObligationsData({
        obligations: {},
        installments: {},
        contacts: {},
      })
      useIncomeStore.getState().setIncomesData({ incomes: {} })
      useCreditCardStore.getState().setCreditCardsData({ accounts: {}, purchases: {} })
      useAccountsStore.getState().setAccountsData({ accounts: {}, goals: {}, transfers: {} })

      useSyncStore.getState().queueSyncDomain('obligations')
      useSyncStore.getState().queueSyncDomain('categories')
      useSyncStore.getState().queueSyncDomain('incomes')
      useSyncStore.getState().queueSyncDomain('credit_cards')
      useSyncStore.getState().queueSyncDomain('preferences')
      useSyncStore.getState().queueSyncDomain('accounts')
      // Trigger unknown domain fallback returning null
      // @ts-expect-error testing defensive default branch
      useSyncStore.getState().queueSyncDomain('unknown_domain')

      const service = getSyncService()
      expect(service).not.toBeNull()
      await useSyncStore.getState().forceResync()

      expect(writeDomainSpy).toHaveBeenCalledTimes(6)
      expect(writeMetaSpy).toHaveBeenCalledTimes(1)
      expect(useSyncStore.getState().status).toBe('SYNCED')
      expect(useSyncStore.getState().pendingMutations).toBe(0)
    })
  })

  describe('hydrateFromDrive', () => {
    it('returns early when accessToken or cryptoKey is missing', async () => {
      const readSpy = vi.spyOn(DriveClient.prototype, 'readDomain')

      useAuthStore.setState({ accessToken: null, cryptoKey: {} as CryptoKey })
      await useSyncStore.getState().hydrateFromDrive()
      expect(readSpy).not.toHaveBeenCalled()

      useAuthStore.setState({ accessToken: 'tok', cryptoKey: null })
      await useSyncStore.getState().hydrateFromDrive()
      expect(readSpy).not.toHaveBeenCalled()
    })

    it('resets stores when Drive domains return null', async () => {
      const cryptoKey = await deriveKeyFromPassword('hydrate-null-pass')
      useAuthStore.setState({ accessToken: 'tok', cryptoKey })
      vi.spyOn(DriveClient.prototype, 'readDomain').mockResolvedValue(null)

      await useSyncStore.getState().hydrateFromDrive()

      expect(useSyncStore.getState().status).toBe('SYNCED')
      expect(useObligationsStore.getState().isLoaded).toBe(false)
      expect(useIncomeStore.getState().isLoaded).toBe(false)
      expect(useCreditCardStore.getState().isLoaded).toBe(false)
    })

    it('hydrates all domains and queues re-sync when legacy v0/v1 payloads are migrated', async () => {
      const cryptoKey = await deriveKeyFromPassword('hydrate-data-pass')
      useAuthStore.setState({ accessToken: 'tok', cryptoKey })

      const oblEnc = await encryptData(
        cryptoKey,
        wrapDomainEnvelope('obligations', { obligations: {}, installments: {} }, 1),
      )
      const catEnc = await encryptData(
        cryptoKey,
        wrapDomainEnvelope(
          'categories',
          {
            categories: {
              'cat-1': {
                id: 'cat-1',
                name: 'Hogar',
                color: 'blue',
                createdAt: '2026-01-01',
                updatedAt: '2026-01-01',
              },
            },
          },
          1,
        ),
      )
      const incEnc = await encryptData(
        cryptoKey,
        wrapDomainEnvelope(
          'incomes',
          {
            incomes: {
              'inc-1': {
                id: 'inc-1',
                description: 'Sueldo',
                amountCents: toMoney(100000),
                type: 'FIXED',
                period: '2026-01',
                createdAt: '2026-01-01',
              },
            },
          },
          1,
        ),
      )
      const ccEnc = await encryptData(
        cryptoKey,
        wrapDomainEnvelope('credit_cards', { accounts: {}, purchases: {} }, 2),
      )
      const prefEnc = await encryptData(
        cryptoKey,
        wrapDomainEnvelope(
          'preferences',
          {
            preferences: {
              currency: 'CLP',
              dateFormat: 'DD/MM/YYYY',
              theme: 'dark',
              updatedAt: '2026-01-01',
            },
          },
          1,
        ),
      )
      const accEnc = await encryptData(
        cryptoKey,
        wrapDomainEnvelope('accounts', { accounts: {}, goals: {}, transfers: {} }, 1),
      )

      const buffers: Record<string, ArrayBuffer> = {
        obligations: oblEnc,
        categories: catEnc,
        incomes: incEnc,
        credit_cards: ccEnc,
        preferences: prefEnc,
        accounts: accEnc,
      }
      vi.spyOn(DriveClient.prototype, 'readDomain').mockImplementation(
        async domain => buffers[domain] ?? null,
      )

      await useSyncStore.getState().hydrateFromDrive()

      expect(useSyncStore.getState().status).toBe('SYNCED')
      expect(useObligationsStore.getState().isLoaded).toBe(true)
      expect(useObligationsStore.getState().categories['cat-1']?.name).toBe('Hogar')
      expect(useIncomeStore.getState().incomes['inc-1']?.description).toBe('Sueldo')
      expect(useCreditCardStore.getState().isLoaded).toBe(true)
      expect(useSettingsStore.getState().preferences.currency).toBe('CLP')
    })

    it('queues re-sync when migrateDomainPayload reports wasMigrated=true', async () => {
      const cryptoKey = await deriveKeyFromPassword('hydrate-mig-pass')
      useAuthStore.setState({ accessToken: 'tok', cryptoKey })
      const migrateMod = await import('@/shared/migrations/migrate')
      vi.spyOn(migrateMod, 'migrateDomainPayload').mockImplementation(domain => {
        if (domain === 'obligations') {
          return {
            data: { obligations: {}, installments: {} },
            wasMigrated: true,
            fromVersion: 1,
            toVersion: 2,
          }
        }
        if (domain === 'categories') {
          return {
            data: { categories: {} },
            wasMigrated: true,
            fromVersion: 1,
            toVersion: 2,
          }
        }
        if (domain === 'incomes') {
          return {
            data: { incomes: {} },
            wasMigrated: true,
            fromVersion: 1,
            toVersion: 2,
          }
        }
        if (domain === 'credit_cards') {
          return {
            data: { accounts: {}, purchases: {} },
            wasMigrated: true,
            fromVersion: 1,
            toVersion: 2,
          }
        }
        if (domain === 'accounts') {
          return {
            data: { accounts: {}, goals: {}, transfers: {} },
            wasMigrated: true,
            fromVersion: 1,
            toVersion: 2,
          }
        }
        return {
          data: {
            preferences: useSettingsStore.getState().preferences,
          },
          wasMigrated: true,
          fromVersion: 1,
          toVersion: 2,
        }
      })

      const dummyEnc = await encryptData(cryptoKey, { ok: true })
      vi.spyOn(DriveClient.prototype, 'readDomain').mockResolvedValue(dummyEnc)

      await useSyncStore.getState().hydrateFromDrive()

      expect(getSyncService()?.getPendingCount()).toBe(6)
      expect(useSyncStore.getState().status).toBe('SYNCED')
    })

    it('sets ERROR status when hydrateFromDrive throws', async () => {
      const cryptoKey = await deriveKeyFromPassword('hydrate-err-pass')
      useAuthStore.setState({ accessToken: 'tok', cryptoKey })
      vi.spyOn(DriveClient.prototype, 'readDomain').mockRejectedValue(new Error('Drive offline'))

      await useSyncStore.getState().hydrateFromDrive()

      expect(useSyncStore.getState().status).toBe('ERROR')
      expect(useSyncStore.getState().errorMessage).toBe('Drive offline')
    })
  })

  describe('vault security and domain protection (settings.enc vs preferences.enc)', () => {
    it("strictly refuses to queue 'settings' domain to avoid corrupting master password sentinel", () => {
      const consoleSpy = vi.spyOn(console, 'error').mockImplementation(() => {})

      // Force invocation with 'settings'
      // @ts-expect-error settings is excluded from SyncableDomain
      useSyncStore.getState().queueSyncDomain('settings')

      expect(useSyncStore.getState().pendingMutations).toBe(0)
      expect(consoleSpy).toHaveBeenCalledWith(
        expect.stringContaining('Refusing to queue "settings" domain'),
      )
      consoleSpy.mockRestore()
    })

    it("queues 'preferences' domain successfully into separate preferences.enc stream", () => {
      useSyncStore.getState().queueSyncDomain('preferences')
      expect(useSyncStore.getState().pendingMutations).toBe(1)
    })
  })
})
