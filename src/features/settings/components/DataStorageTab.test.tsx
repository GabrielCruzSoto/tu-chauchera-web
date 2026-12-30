import React from 'react'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { DataStorageTab } from './DataStorageTab'
import { useAuthStore } from '@/store/authSlice'
import * as backupService from '@/shared/services/backupService'
import * as appReset from '@/store/appReset'

const mockGetStorageStats = vi.fn()
const mockReadMeta = vi.fn()
const mockWipeAllAppData = vi.fn()

vi.mock('@/shared/services/driveClient', () => ({
  DriveClient: vi.fn().mockImplementation(function (this: Record<string, unknown>) {
    this.getStorageStats = mockGetStorageStats
    this.readMeta = mockReadMeta
    this.wipeAllAppData = mockWipeAllAppData
  }),
}))

describe('DataStorageTab', () => {
  let consoleErrorSpy: ReturnType<typeof vi.spyOn>

  beforeEach(() => {
    vi.clearAllMocks()
    consoleErrorSpy = vi.spyOn(console, 'error').mockImplementation(() => {})
    useAuthStore.setState({ accessToken: 'test-token' })
    mockGetStorageStats.mockResolvedValue({
      totalBytes: 2048,
      files: [{ name: 'obligations.enc', sizeBytes: 2048, modifiedTime: '2026-10-01T00:00:00Z' }],
    })
    mockReadMeta.mockResolvedValue({ schemaVersion: 2 })
    mockWipeAllAppData.mockResolvedValue(undefined)
  })

  afterEach(() => {
    consoleErrorSpy.mockRestore()
  })

  it('skips fetching metrics when accessToken is missing', () => {
    useAuthStore.setState({ accessToken: null })
    render(<DataStorageTab />)
    expect(mockGetStorageStats).not.toHaveBeenCalled()
  })

  it('loads metrics and falls back cleanly when remote metrics fail', async () => {
    render(<DataStorageTab />)
    await waitFor(() => expect(mockGetStorageStats).toHaveBeenCalledTimes(1))

    mockGetStorageStats.mockRejectedValueOnce(new Error('network error'))
    fireEvent.click(screen.getByRole('button', { name: /Actualizar/i }))
    await waitFor(() => expect(mockGetStorageStats).toHaveBeenCalledTimes(2))
    expect(consoleErrorSpy).toHaveBeenCalled()
  })

  it('exports backup JSON, displays toast, and allows dismissing toast', async () => {
    const downloadSpy = vi.spyOn(backupService, 'triggerBackupDownload').mockImplementation(() => {})
    render(<DataStorageTab />)
    await waitFor(() => expect(mockGetStorageStats).toHaveBeenCalled())

    fireEvent.click(screen.getByRole('button', { name: /Exportar Respaldo JSON/i }))
    expect(downloadSpy).toHaveBeenCalledTimes(1)
    expect(
      screen.getByText('Respaldo JSON generado y descargado correctamente.'),
    ).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: /Cerrar notificación de respaldo/i }))
    expect(
      screen.queryByText('Respaldo JSON generado y descargado correctamente.'),
    ).not.toBeInTheDocument()

    downloadSpy.mockRestore()
  })

  it('handles export backup failure gracefully', async () => {
    const downloadSpy = vi
      .spyOn(backupService, 'triggerBackupDownload')
      .mockImplementation(() => {
        throw new Error('export boom')
      })
    render(<DataStorageTab />)
    await waitFor(() => expect(mockGetStorageStats).toHaveBeenCalled())

    fireEvent.click(screen.getByRole('button', { name: /Exportar Respaldo JSON/i }))
    expect(screen.getByText('Error al generar el archivo de respaldo.')).toBeInTheDocument()
    downloadSpy.mockRestore()
  })

  it('opens wipe modal, cancels it, and executes wipe success and error paths', async () => {
    const resetSpy = vi.spyOn(appReset, 'resetAllAppData').mockImplementation(() => {})
    render(<DataStorageTab />)
    await waitFor(() => expect(mockGetStorageStats).toHaveBeenCalled())

    // Open and cancel
    fireEvent.click(screen.getByRole('button', { name: /Borrar Bóveda y Resetear/i }))
    expect(screen.getByRole('dialog')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: /Cancelar/i }))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()

    // Open and confirm success
    fireEvent.click(screen.getByRole('button', { name: /Borrar Bóveda y Resetear/i }))
    fireEvent.change(screen.getByRole('textbox'), { target: { value: 'ELIMINAR MIS DATOS' } })
    fireEvent.click(screen.getByRole('button', { name: /Eliminar Bóveda y Resetear/i }))

    await waitFor(() => expect(mockWipeAllAppData).toHaveBeenCalledTimes(1))
    expect(resetSpy).toHaveBeenCalledTimes(1)

    // Open and confirm failure
    mockWipeAllAppData.mockRejectedValueOnce(new Error('wipe failed'))
    fireEvent.click(screen.getByRole('button', { name: /Borrar Bóveda y Resetear/i }))
    fireEvent.change(screen.getByRole('textbox'), { target: { value: 'ELIMINAR MIS DATOS' } })
    fireEvent.click(screen.getByRole('button', { name: /Eliminar Bóveda y Resetear/i }))

    await waitFor(() => expect(mockWipeAllAppData).toHaveBeenCalledTimes(2))
    expect(resetSpy).toHaveBeenCalledTimes(2)
    resetSpy.mockRestore()
  })
})
