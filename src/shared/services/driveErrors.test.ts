import { describe, it, expect } from 'vitest'
import { DriveStorageQuotaError, isDriveStorageQuotaError } from './driveErrors'

describe('driveErrors', () => {
  it('constructs DriveStorageQuotaError with defaults and custom message', () => {
    const defaultErr = new DriveStorageQuotaError()
    expect(defaultErr).toBeInstanceOf(Error)
    expect(defaultErr).toBeInstanceOf(DriveStorageQuotaError)
    expect(defaultErr.name).toBe('DriveStorageQuotaError')
    expect(defaultErr.code).toBe(403)
    expect(defaultErr.reason).toBe('storageQuotaExceeded')
    expect(defaultErr.message).toContain('storage quota has been exceeded')

    const customErr = new DriveStorageQuotaError('Custom quota message')
    expect(customErr.message).toBe('Custom quota message')
  })

  it('detects all quota error shapes and rejects unrelated values', () => {
    expect(isDriveStorageQuotaError(null)).toBe(false)
    expect(isDriveStorageQuotaError(undefined)).toBe(false)
    expect(isDriveStorageQuotaError(0)).toBe(false)
    expect(isDriveStorageQuotaError(123)).toBe(false)
    expect(isDriveStorageQuotaError('random error')).toBe(false)
    expect(isDriveStorageQuotaError({ message: 'other' })).toBe(false)

    expect(isDriveStorageQuotaError(new DriveStorageQuotaError())).toBe(true)
    expect(isDriveStorageQuotaError({ name: 'DriveStorageQuotaError' })).toBe(true)
    expect(isDriveStorageQuotaError({ reason: 'storageQuotaExceeded' })).toBe(true)
    expect(isDriveStorageQuotaError({ message: 'storageQuotaExceeded' })).toBe(true)
    expect(isDriveStorageQuotaError({ message: 'Drive storage quota has been exceeded.' })).toBe(
      true,
    )
    expect(
      isDriveStorageQuotaError({
        error: { message: "The user's Drive storage quota has been exceeded." },
      }),
    ).toBe(true)
    expect(
      isDriveStorageQuotaError({
        error: { errors: [null, { reason: 'other' }, { reason: 'storageQuotaExceeded' }] },
      }),
    ).toBe(true)
    expect(
      isDriveStorageQuotaError({
        error: { errors: [{ reason: 'rateLimitExceeded' }] },
      }),
    ).toBe(false)
    expect(isDriveStorageQuotaError({ error: { errors: 'not-an-array' } })).toBe(false)
    expect(isDriveStorageQuotaError('error: storageQuotaExceeded')).toBe(true)
    expect(isDriveStorageQuotaError('storage quota has been exceeded')).toBe(true)
  })
})
