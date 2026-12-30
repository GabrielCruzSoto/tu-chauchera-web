import React from 'react'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import { describe, it, expect, beforeEach, vi } from 'vitest'
import { LoginPage } from './LoginPage'
import { useAuthStore } from '@/store/authSlice'

describe('LoginPage Security & Flow', () => {
  beforeEach(() => {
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

  it('renders Google login button when unauthenticated', () => {
    render(<LoginPage />)
    expect(screen.getByRole('heading', { name: 'Acceder a Tu Bóveda' })).toBeInTheDocument()
    expect(screen.getByText('Continuar con Google')).toBeInTheDocument()
  })

  it('renders master password setup when authenticated and first use', () => {
    useAuthStore.setState({
      isAuthenticated: true,
      isUnlocked: false,
      isFirstUse: true,
      user: { sub: 'gabriel-1', email: 'gabrielcruzsoto@gmail.com', name: 'Gabriel Cruz' },
    })

    render(<LoginPage />)
    expect(screen.getByRole('heading', { name: 'Configurar Bóveda' })).toBeInTheDocument()
    expect(screen.getByText('Crear Contraseña Maestra')).toBeInTheDocument()
    expect(screen.getByText('Confirmar Contraseña')).toBeInTheDocument()
  })

  it('renders unlock form when user already has vault on Drive', () => {
    useAuthStore.setState({
      isAuthenticated: true,
      isUnlocked: false,
      isFirstUse: false,
      user: { sub: 'gabriel-1', email: 'gabrielcruzsoto@gmail.com', name: 'Gabriel Cruz' },
    })

    render(<LoginPage />)
    expect(screen.getByRole('heading', { name: 'Desbloquear Bóveda' })).toBeInTheDocument()
    expect(screen.getByPlaceholderText('Ingresa tu contraseña para descifrar')).toBeInTheDocument()
    expect(screen.getByText('gabrielcruzsoto@gmail.com')).toBeInTheDocument()
  })

  it('renders system version and schema version indicators in footer', () => {
    render(<LoginPage />)
    const footer = screen.getByTestId('landing-version-footer')
    expect(footer).toBeInTheDocument()
    expect(footer).toHaveTextContent('Sistema: v0.1.0')
    expect(footer).toHaveTextContent('Schema: v1.1.0')
  })

  it('opens support modal when clicking Ayuda & Soporte in footer', () => {
    render(<LoginPage />)
    const supportBtn = screen.getByRole('button', { name: /ayuda & soporte/i })
    expect(supportBtn).toBeInTheDocument()

    fireEvent.click(supportBtn)
    expect(screen.getByRole('heading', { name: /centro de ayuda & soporte/i })).toBeInTheDocument()
  })

  it('opens support modal when clicking Contactar a soporte link', () => {
    render(<LoginPage />)
    const contactBtn = screen.getByRole('button', { name: /contactar a soporte/i })
    expect(contactBtn).toBeInTheDocument()

    fireEvent.click(contactBtn)
    expect(screen.getByRole('heading', { name: /centro de ayuda & soporte/i })).toBeInTheDocument()
  })

  it('renders privacy policy link in footer and calls onOpenPrivacy when clicked', () => {
    const mockOnOpenPrivacy = vi.fn()
    render(<LoginPage onOpenPrivacy={mockOnOpenPrivacy} />)

    const privacyLink = screen.getByRole('link', { name: /privacidad/i })
    expect(privacyLink).toBeInTheDocument()

    fireEvent.click(privacyLink)
    expect(mockOnOpenPrivacy).toHaveBeenCalledTimes(1)
  })

  it('renders terms of service link in footer and calls onOpenTerms when clicked', () => {
    const mockOnOpenTerms = vi.fn()
    render(<LoginPage onOpenTerms={mockOnOpenTerms} />)

    const termsLink = screen.getByRole('link', { name: /términos/i })
    expect(termsLink).toBeInTheDocument()

    fireEvent.click(termsLink)
    expect(mockOnOpenTerms).toHaveBeenCalledTimes(1)
  })

  it('allows optional custom budget period configuration during vault creation with mirrored closing day', async () => {
    const setupSpy = vi.fn().mockResolvedValue(undefined)
    useAuthStore.setState({
      isAuthenticated: true,
      isUnlocked: false,
      isFirstUse: true,
      user: { sub: 'gabriel-1', email: 'gabrielcruzsoto@gmail.com', name: 'Gabriel Cruz' },
      setupMasterPassword: setupSpy,
    })

    render(<LoginPage />)

    const toggle = screen.getByLabelText(/configurar ciclo de período personalizado/i)
    expect(toggle).not.toBeChecked()

    fireEvent.click(toggle)
    expect(toggle).toBeChecked()

    const startSelect = screen.getByLabelText(/día de apertura del período/i)
    const closingSelect = screen.getByLabelText(/día de cierre/i)
    expect(startSelect).toHaveValue('10')
    expect(closingSelect).toHaveValue('9')

    // Changing closing day mirrors opening day
    fireEvent.change(closingSelect, { target: { value: '24' } })
    expect(startSelect).toHaveValue('25')

    // Quick preset button updates both
    fireEvent.click(screen.getByRole('button', { name: '10 al 9' }))
    expect(startSelect).toHaveValue('10')
    expect(closingSelect).toHaveValue('9')

    fireEvent.change(screen.getByLabelText(/crear contraseña maestra/i), {
      target: { value: 'clave-segura-123' },
    })
    fireEvent.change(screen.getByLabelText(/confirmar contraseña/i), {
      target: { value: 'clave-segura-123' },
    })
    fireEvent.click(screen.getByRole('button', { name: /crear bóveda segura/i }))

    await waitFor(() => {
      expect(setupSpy).toHaveBeenCalledWith('clave-segura-123', {
        mode: 'CUSTOM_DAY',
        startDay: 10,
      })
    })
  })

  it('passes undefined budgetPeriod when user leaves custom cycle unchecked during onboarding', async () => {
    const setupSpy = vi.fn().mockResolvedValue(undefined)
    useAuthStore.setState({
      isAuthenticated: true,
      isUnlocked: false,
      isFirstUse: true,
      user: { sub: 'gabriel-1', email: 'gabrielcruzsoto@gmail.com', name: 'Gabriel Cruz' },
      setupMasterPassword: setupSpy,
    })

    render(<LoginPage />)

    fireEvent.change(screen.getByLabelText(/crear contraseña maestra/i), {
      target: { value: 'clave-segura-123' },
    })
    fireEvent.change(screen.getByLabelText(/confirmar contraseña/i), {
      target: { value: 'clave-segura-123' },
    })
    fireEvent.click(screen.getByRole('button', { name: /crear bóveda segura/i }))

    await waitFor(() => {
      expect(setupSpy).toHaveBeenCalledWith('clave-segura-123', undefined)
    })
  })

  it('validates short password, mismatching passwords, and setup errors during onboarding', async () => {
    const setupSpy = vi.fn().mockRejectedValueOnce(new Error('Setup failed'))
    useAuthStore.setState({
      isAuthenticated: true,
      isUnlocked: false,
      isFirstUse: true,
      user: { sub: 'u1', email: 'u1@example.com', name: 'U1' },
      setupMasterPassword: setupSpy,
    })

    const { container } = render(<LoginPage />)
    const form = container.querySelector('form')!

    // Short password
    fireEvent.change(screen.getByLabelText(/crear contraseña maestra/i), {
      target: { value: 'short' },
    })
    fireEvent.submit(form)
    expect(screen.getByRole('alert')).toHaveTextContent(/al menos 8 caracteres/i)

    // Mismatching passwords
    fireEvent.change(screen.getByLabelText(/crear contraseña maestra/i), {
      target: { value: 'clave-valida-1' },
    })
    fireEvent.change(screen.getByLabelText(/confirmar contraseña/i), {
      target: { value: 'clave-valida-2' },
    })
    fireEvent.submit(form)
    expect(screen.getByRole('alert')).toHaveTextContent(/no coinciden/i)

    // Setup error
    fireEvent.change(screen.getByLabelText(/confirmar contraseña/i), {
      target: { value: 'clave-valida-1' },
    })
    fireEvent.submit(form)
    expect(await screen.findByRole('alert')).toHaveTextContent('Setup failed')
  })

  it('handles unlock wrong password, unlock thrown error, unlocked state, and checking drive', async () => {
    const unlockSpy = vi
      .fn()
      .mockResolvedValueOnce(false)
      .mockRejectedValueOnce('unexpected')
    useAuthStore.setState({
      isAuthenticated: true,
      isUnlocked: false,
      isFirstUse: false,
      user: { sub: 'u1', email: 'u1@example.com', name: 'U1' },
      unlockWithMasterPassword: unlockSpy,
    })

    const { rerender } = render(<LoginPage />)
    fireEvent.change(screen.getByLabelText(/contraseña maestra/i), {
      target: { value: 'wrong-pass' },
    })
    fireEvent.click(screen.getByRole('button', { name: /desbloquear bóveda/i }))
    expect(await screen.findByRole('alert')).toHaveTextContent(/contraseña incorrecta/i)

    fireEvent.click(screen.getByRole('button', { name: /desbloquear bóveda/i }))
    expect(await screen.findByRole('alert')).toHaveTextContent(/error al desbloquear/i)

    // Checking drive spinner
    useAuthStore.setState({ isCheckingDrive: true })
    rerender(<LoginPage />)
    expect(screen.getAllByText(/verificando google drive/i).length).toBeGreaterThanOrEqual(1)

    // Already unlocked state
    useAuthStore.setState({ isCheckingDrive: false, isUnlocked: true })
    rerender(<LoginPage />)
    expect(screen.getByRole('heading', { name: 'Bóveda Activa' })).toBeInTheDocument()
  })

  it('handles Google login missing clientId, success, failure, and fallback legal links', async () => {
    const originalEnv = import.meta.env.VITE_GOOGLE_CLIENT_ID
    const pushSpy = vi.spyOn(window.history, 'pushState')
    const dispatchSpy = vi.spyOn(window, 'dispatchEvent')

    vi.stubEnv('VITE_GOOGLE_CLIENT_ID', '')
    const { unmount } = render(<LoginPage />)
    fireEvent.click(screen.getByRole('button', { name: /continuar con google/i }))
    expect(await screen.findByRole('alert')).toHaveTextContent(/VITE_GOOGLE_CLIENT_ID/i)

    // Fallback privacy & terms links without callbacks
    fireEvent.click(screen.getByRole('link', { name: /privacidad/i }))
    fireEvent.click(screen.getByRole('link', { name: /términos/i }))
    expect(pushSpy).toHaveBeenCalledWith({}, '', '/privacidad')
    expect(pushSpy).toHaveBeenCalledWith({}, '', '/terminos')
    expect(dispatchSpy).toHaveBeenCalledWith(expect.any(PopStateEvent))

    // Close support modal via backdrop
    fireEvent.click(screen.getByRole('button', { name: /ayuda & soporte/i }))
    fireEvent.click(screen.getByRole('button', { name: /cerrar modal de soporte/i }))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    unmount()

    // Google login success & error with clientId configured
    vi.stubEnv('VITE_GOOGLE_CLIENT_ID', 'mock-client-id')
    const oauthMod = await import('@/features/auth/services/googleOAuth')
    const tokenSpy = vi
      .spyOn(oauthMod, 'requestGoogleAccessToken')
      .mockResolvedValueOnce('tok-123')
      .mockRejectedValueOnce(new Error('OAuth denied'))
    const profileSpy = vi.spyOn(oauthMod, 'fetchGoogleUserProfile').mockResolvedValueOnce({
      sub: 'g-1',
      email: 'g@example.com',
      name: 'Google User',
    })
    const setSessionSpy = vi.fn()
    useAuthStore.setState({ setOAuthSession: setSessionSpy })

    render(<LoginPage />)
    fireEvent.click(screen.getByRole('button', { name: /continuar con google/i }))
    await waitFor(() => expect(setSessionSpy).toHaveBeenCalledWith({
      sub: 'g-1',
      email: 'g@example.com',
      name: 'Google User',
    }, 'tok-123'))

    fireEvent.click(screen.getByRole('button', { name: /continuar con google/i }))
    expect(await screen.findByRole('alert')).toHaveTextContent('OAuth denied')

    tokenSpy.mockRestore()
    profileSpy.mockRestore()
    pushSpy.mockRestore()
    dispatchSpy.mockRestore()
    vi.stubEnv('VITE_GOOGLE_CLIENT_ID', originalEnv ?? '')
  })
})
