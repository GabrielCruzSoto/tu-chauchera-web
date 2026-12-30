import React from 'react'
import { render, screen, fireEvent } from '@testing-library/react'
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { SupportTab } from './SupportTab'
import { useAuthStore } from '@/store/authSlice'
import { useSyncStore } from '@/features/sync/store/syncSlice'
import { SUPPORT_EMAIL } from '@/shared/constants/support'

describe('SupportTab', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    useAuthStore.setState({
      isUnlocked: true,
      user: { sub: 'u1', email: 'user@chauchera.cl', name: 'Test' },
    })
    useSyncStore.setState({
      status: 'SYNCED',
      lastSyncedAt: '2026-10-01T12:00:00.000Z',
    })
    Object.assign(navigator, {
      clipboard: {
        writeText: vi.fn().mockResolvedValue(undefined),
      },
    })
  })

  it('copies email and diagnostics with unlocked state and synced timestamp', async () => {
    render(<SupportTab />)

    fireEvent.click(screen.getByRole('button', { name: /Copiar Correo/i }))
    expect(navigator.clipboard.writeText).toHaveBeenCalledWith(SUPPORT_EMAIL)
    expect(await screen.findByText('✓ Copiado')).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: /Copiar diagnóstico/i }))
    expect(await screen.findByText('✓ ¡Diagnóstico copiado!')).toBeInTheDocument()
    const diagArg = vi.mocked(navigator.clipboard.writeText).mock.calls[1]?.[0] ?? ''
    expect(diagArg).toContain('Bóveda Desbloqueada: Sí')
    expect(diagArg).toContain('user@chauchera.cl')
    expect(diagArg).toContain('2026-10-01T12:00:00.000Z')
  })

  it('renders locked vault, missing lastSyncedAt, and handles clipboard errors', async () => {
    useAuthStore.setState({ isUnlocked: false, user: null })
    useSyncStore.setState({ status: 'OFFLINE', lastSyncedAt: null })
    Object.assign(navigator, {
      clipboard: {
        writeText: vi.fn().mockRejectedValue(new Error('denied')),
      },
    })

    render(<SupportTab />)
    expect(screen.getByText('Bloqueada')).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: /Copiar Correo/i }))
    fireEvent.click(screen.getByRole('button', { name: /Copiar diagnóstico/i }))
    await Promise.resolve()

    expect(screen.queryByText('✓ Copiado')).not.toBeInTheDocument()
    expect(screen.queryByText('✓ ¡Diagnóstico copiado!')).not.toBeInTheDocument()
  })

  it('triggers provided privacy and terms callbacks when clicking links', () => {
    const onOpenPrivacy = vi.fn()
    const onOpenTerms = vi.fn()
    render(<SupportTab onOpenPrivacy={onOpenPrivacy} onOpenTerms={onOpenTerms} />)

    fireEvent.click(screen.getByRole('link', { name: /Ver Política/i }))
    fireEvent.click(screen.getByRole('link', { name: /Ver Términos/i }))

    expect(onOpenPrivacy).toHaveBeenCalledTimes(1)
    expect(onOpenTerms).toHaveBeenCalledTimes(1)
  })

  it('falls back to history pushState when privacy and terms callbacks are omitted', () => {
    const pushSpy = vi.spyOn(window.history, 'pushState')
    const dispatchSpy = vi.spyOn(window, 'dispatchEvent')

    render(<SupportTab />)
    fireEvent.click(screen.getByRole('link', { name: /Ver Política/i }))
    fireEvent.click(screen.getByRole('link', { name: /Ver Términos/i }))

    expect(pushSpy).toHaveBeenCalledWith({}, '', '/privacidad')
    expect(pushSpy).toHaveBeenCalledWith({}, '', '/terminos')
    expect(dispatchSpy).toHaveBeenCalledWith(expect.any(PopStateEvent))

    pushSpy.mockRestore()
    dispatchSpy.mockRestore()
  })
})
