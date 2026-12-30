import { describe, it, expect, beforeEach, vi } from 'vitest'
import { registerLogoutListener, useAuthStore } from './authSlice'
import { DriveClient } from '@/shared/services/driveClient'
import {
  bufferToBase64,
  createPasswordSentinel,
  deriveKeyFromPassword,
  encryptData,
} from '@/shared/utils/crypto'
import { CURRENT_SCHEMA_VERSION } from '@/shared/constants/version'
import { useSettingsStore } from '@/features/settings/store/settingsSlice'

const mockUser = {
  sub: 'user-1',
  email: 'test@example.com',
  name: 'Test User',
}

describe('authSlice', () => {
  beforeEach(() => {
    vi.restoreAllMocks()
    useSettingsStore.getState().resetPreferences()
    useAuthStore.setState({
      user: null,
      accessToken: null,
      cryptoKey: null,
      isAuthenticated: false,
      isUnlocked: false,
      isFirstUse: null,
      authError: null,
      isCheckingDrive: false,
    })
  })

  describe('setOAuthSession and checkDriveStatus', () => {
    it('returns early from checkDriveStatus when there is no accessToken', async () => {
      const readSpy = vi.spyOn(DriveClient.prototype, 'readDomain')
      await useAuthStore.getState().checkDriveStatus()
      expect(readSpy).not.toHaveBeenCalled()
    })

    it('sets isFirstUse=true when settings.enc does not exist on Drive', async () => {
      vi.spyOn(DriveClient.prototype, 'readDomain').mockResolvedValue(null)
      useAuthStore.getState().setOAuthSession(mockUser, 'tok-123')

      await vi.waitFor(() => {
        expect(useAuthStore.getState().isCheckingDrive).toBe(false)
        expect(useAuthStore.getState().isFirstUse).toBe(true)
      })
      expect(useAuthStore.getState().isAuthenticated).toBe(true)
      expect(useAuthStore.getState().user).toEqual(mockUser)
    })

    it('sets isFirstUse=false when settings.enc exists on Drive', async () => {
      vi.spyOn(DriveClient.prototype, 'readDomain').mockResolvedValue(new ArrayBuffer(8))
      useAuthStore.setState({ accessToken: 'tok-123' })

      await useAuthStore.getState().checkDriveStatus()
      expect(useAuthStore.getState().isFirstUse).toBe(false)
      expect(useAuthStore.getState().isCheckingDrive).toBe(false)
    })

    it('records authError on Drive failure (Error and non-Error)', async () => {
      vi.spyOn(DriveClient.prototype, 'readDomain').mockRejectedValueOnce(new Error('Network down'))
      useAuthStore.setState({ accessToken: 'tok-123' })

      await useAuthStore.getState().checkDriveStatus()
      expect(useAuthStore.getState().authError).toBe('Network down')
      expect(useAuthStore.getState().isCheckingDrive).toBe(false)

      vi.spyOn(DriveClient.prototype, 'readDomain').mockRejectedValueOnce('raw-failure')
      await useAuthStore.getState().checkDriveStatus()
      expect(useAuthStore.getState().authError).toBe('Error checking Drive storage')
    })
  })

  describe('setupMasterPassword', () => {
    it('throws when no OAuth session is present', async () => {
      await expect(useAuthStore.getState().setupMasterPassword('pw123')).rejects.toThrow(
        'OAuth session required',
      )
    })

    it('writes settings.enc and skips preferences.enc when budget period is default', async () => {
      const writeSpy = vi.spyOn(DriveClient.prototype, 'writeDomain').mockResolvedValue('file-id')
      useAuthStore.setState({ accessToken: 'tok-123' })

      await useAuthStore.getState().setupMasterPassword('master-pass', {
        mode: 'CALENDAR_MONTH',
        startDay: 1,
      })

      expect(writeSpy).toHaveBeenCalledTimes(1)
      expect(writeSpy).toHaveBeenCalledWith('settings', expect.any(ArrayBuffer))
      expect(useAuthStore.getState().isUnlocked).toBe(true)
      expect(useAuthStore.getState().isFirstUse).toBe(false)
      expect(useAuthStore.getState().cryptoKey).not.toBeNull()
    })

    it('writes preferences.enc when a custom budget period is provided', async () => {
      const writeSpy = vi.spyOn(DriveClient.prototype, 'writeDomain').mockResolvedValue('file-id')
      useAuthStore.setState({ accessToken: 'tok-123' })

      await useAuthStore.getState().setupMasterPassword('master-pass', {
        mode: 'CUSTOM_DAY',
        startDay: 10,
      })

      expect(writeSpy).toHaveBeenCalledTimes(2)
      expect(writeSpy).toHaveBeenNthCalledWith(1, 'settings', expect.any(ArrayBuffer))
      expect(writeSpy).toHaveBeenNthCalledWith(2, 'preferences', expect.any(ArrayBuffer))
      expect(useSettingsStore.getState().preferences.budgetPeriod).toEqual({
        mode: 'CUSTOM_DAY',
        startDay: 10,
      })
    })

    it('stores authError and rethrows on write failure (Error and non-Error)', async () => {
      useAuthStore.setState({ accessToken: 'tok-123' })
      vi.spyOn(DriveClient.prototype, 'writeDomain').mockRejectedValueOnce(new Error('Quota full'))

      await expect(useAuthStore.getState().setupMasterPassword('master-pass')).rejects.toThrow(
        'Quota full',
      )
      expect(useAuthStore.getState().authError).toBe('Quota full')

      vi.spyOn(DriveClient.prototype, 'writeDomain').mockRejectedValueOnce('string-fail')
      await expect(useAuthStore.getState().setupMasterPassword('master-pass')).rejects.toBe(
        'string-fail',
      )
      expect(useAuthStore.getState().authError).toBe('Failed to set up master password')
    })
  })

  describe('unlockWithMasterPassword', () => {
    it('throws when no OAuth session is present', async () => {
      await expect(useAuthStore.getState().unlockWithMasterPassword('pw123')).rejects.toThrow(
        'OAuth session required',
      )
    })

    it('returns false with error when settings.enc is missing', async () => {
      useAuthStore.setState({ accessToken: 'tok-123' })
      vi.spyOn(DriveClient.prototype, 'readDomain').mockResolvedValue(null)

      const ok = await useAuthStore.getState().unlockWithMasterPassword('pw123')
      expect(ok).toBe(false)
      expect(useAuthStore.getState().authError).toBe(
        'Contraseña maestra incorrecta o datos corruptos',
      )
    })

    it('returns false when sentinel verification fails', async () => {
      useAuthStore.setState({ accessToken: 'tok-123' })
      const key = await deriveKeyFromPassword('real-pass')
      const badSentinel = bufferToBase64(new Uint8Array([1, 2, 3, 4]).buffer)
      const encrypted = await encryptData(key, {
        passwordSentinel: badSentinel,
        schemaVersion: CURRENT_SCHEMA_VERSION,
        createdAt: '2026-01-01',
      })
      vi.spyOn(DriveClient.prototype, 'readDomain').mockResolvedValue(encrypted)

      const ok = await useAuthStore.getState().unlockWithMasterPassword('real-pass')
      expect(ok).toBe(false)
      expect(useAuthStore.getState().authError).toBe('Contraseña maestra incorrecta')
    })

    it('unlocks vault with matching password and sentinel', async () => {
      useAuthStore.setState({ accessToken: 'tok-123' })
      const key = await deriveKeyFromPassword('correct-pass')
      const sentinel = await createPasswordSentinel(key)
      const encrypted = await encryptData(key, {
        passwordSentinel: bufferToBase64(sentinel),
        schemaVersion: CURRENT_SCHEMA_VERSION,
        createdAt: '2026-01-01',
      })
      vi.spyOn(DriveClient.prototype, 'readDomain').mockResolvedValue(encrypted)

      const ok = await useAuthStore.getState().unlockWithMasterPassword('correct-pass')
      expect(ok).toBe(true)
      expect(useAuthStore.getState().isUnlocked).toBe(true)
      expect(useAuthStore.getState().cryptoKey).not.toBeNull()
      expect(useAuthStore.getState().authError).toBeNull()
    })
  })

  describe('logout and listeners', () => {
    it('invokes listeners, tolerates throwing listeners, supports unsubscribe, and clears state', () => {
      const consoleSpy = vi.spyOn(console, 'error').mockImplementation(() => {})
      const good = vi.fn()
      const unsubed = vi.fn()
      const bad = vi.fn(() => {
        throw new Error('listener boom')
      })

      const unsubGood = registerLogoutListener(good)
      const unsubTemp = registerLogoutListener(unsubed)
      const unsubBad = registerLogoutListener(bad)
      unsubTemp()

      useAuthStore.setState({
        user: mockUser,
        accessToken: 'tok-123',
        cryptoKey: {} as CryptoKey,
        isAuthenticated: true,
        isUnlocked: true,
        isFirstUse: false,
        authError: 'old',
      })

      useAuthStore.getState().logout()

      expect(good).toHaveBeenCalledTimes(1)
      expect(bad).toHaveBeenCalledTimes(1)
      expect(unsubed).not.toHaveBeenCalled()
      expect(consoleSpy).toHaveBeenCalled()
      expect(useAuthStore.getState()).toMatchObject({
        user: null,
        accessToken: null,
        cryptoKey: null,
        isAuthenticated: false,
        isUnlocked: false,
        isFirstUse: null,
        authError: null,
      })

      unsubGood()
      unsubBad()
    })
  })
})
