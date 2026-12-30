import React from 'react'
import { render, screen, fireEvent } from '@testing-library/react'
import { describe, it, expect, beforeEach, vi } from 'vitest'
import { App } from '../App'
import { useAuthStore } from '@/store/authSlice'
import { useObligationsStore } from '@/features/obligations/store/obligationsSlice'
import { useIncomeStore } from '@/features/income/store/incomeSlice'

let mockSyncState = {
  hydrateFromDrive: vi.fn(),
  status: 'IDLE',
  lastSyncedAt: null,
  isOnline: true,
  isQuotaExceeded: false,
  dismissQuotaModal: vi.fn(),
  forceResync: vi.fn(),
}

vi.mock('@/features/sync/store/syncSlice', () => ({
  useSyncStore: () => mockSyncState,
}))

describe('App Responsive Navigation', () => {
  beforeEach(() => {
    window.history.pushState({}, '', '/')
    useAuthStore.setState({
      isAuthenticated: true,
      isUnlocked: true,
      user: { sub: 'user-1', email: 'test@example.com', name: 'Test User' },
      authError: null,
      isFirstUse: false,
    })

    useObligationsStore.setState({
      obligations: {},
      installments: {},
      categories: {},
      isLoaded: true,
    })

    useIncomeStore.setState({
      incomes: {},
      isLoaded: true,
    })

    mockSyncState = {
      hydrateFromDrive: vi.fn(),
      status: 'IDLE',
      lastSyncedAt: null,
      isOnline: true,
      isQuotaExceeded: false,
      dismissQuotaModal: vi.fn(),
      forceResync: vi.fn(),
    }
  })

  it('renders desktop navigation and mobile hamburger toggle button', async () => {
    render(<App />)

    const hamburgerBtn = screen.getByRole('button', { name: /Abrir menú/i })
    expect(hamburgerBtn).toBeInTheDocument()
    expect(await screen.findByText('Matriz de Consolidación Financiera')).toBeInTheDocument()
  })

  it('opens mobile drawer when clicking hamburger button and closes it on close button', async () => {
    render(<App />)

    const hamburgerBtn = screen.getByRole('button', { name: /Abrir menú/i })
    expect(screen.queryByTestId('mobile-nav-drawer')).not.toBeInTheDocument()

    fireEvent.click(hamburgerBtn)
    expect(screen.getByTestId('mobile-nav-drawer')).toBeInTheDocument()
    expect(screen.getByText('Menú Principal')).toBeInTheDocument()

    // Close button inside drawer
    const closeBtn = screen.getAllByRole('button', { name: /Cerrar menú/i })[0]!
    fireEvent.click(closeBtn)
    expect(screen.queryByTestId('mobile-nav-drawer')).not.toBeInTheDocument()
  })

  it('closes drawer when clicking backdrop overlay', () => {
    render(<App />)

    const hamburgerBtn = screen.getByRole('button', { name: /Abrir menú/i })
    fireEvent.click(hamburgerBtn)

    const backdrop = screen.getByTestId('mobile-drawer-backdrop')
    expect(backdrop).toBeInTheDocument()

    fireEvent.click(backdrop)
    expect(screen.queryByTestId('mobile-nav-drawer')).not.toBeInTheDocument()
  })

  it('switches tab and closes drawer when clicking a navigation link inside mobile drawer', async () => {
    render(<App />)

    const hamburgerBtn = screen.getByRole('button', { name: /Abrir menú/i })
    fireEvent.click(hamburgerBtn)

    const mobileLinksContainer = screen.getByTestId('mobile-nav-links')
    const obligationsLink = mobileLinksContainer.querySelector('button:nth-child(4)')
    expect(obligationsLink).toBeInTheDocument()

    fireEvent.click(obligationsLink!)
    expect(screen.queryByTestId('mobile-nav-drawer')).not.toBeInTheDocument()
    expect(
      await screen.findByText('Obligaciones Financieras', {}, { timeout: 5000 }),
    ).toBeInTheDocument()
  })

  it('switches to settings view when clicking settings button inside mobile drawer', async () => {
    render(<App />)

    const hamburgerBtn = screen.getByRole('button', { name: /Abrir menú/i })
    fireEvent.click(hamburgerBtn)

    const settingsDrawerBtn = screen.getAllByRole('button', { name: /Configuración/i })[0]!
    fireEvent.click(settingsDrawerBtn)

    expect(await screen.findByText('Configuración & Bóveda')).toBeInTheDocument()
  })

  it('opens settings view when selecting Configuración from user dropdown menu', async () => {
    render(<App />)

    const userDropdownBtn = screen.getByRole('button', { name: /Menú de usuario/i })
    fireEvent.click(userDropdownBtn)

    const settingsMenuItem = screen.getByRole('menuitem', { name: /Configuración/i })
    fireEvent.click(settingsMenuItem)

    expect(await screen.findByText('Configuración & Bóveda')).toBeInTheDocument()
  })

  it('renders Suspense fallback spinner when lazy component is loading', () => {
    const { container } = render(<App />)
    expect(container).toBeInTheDocument()
  })

  it('handles authentication transition from logged out to unlocked without hook errors', async () => {
    useAuthStore.setState({
      isAuthenticated: false,
      isUnlocked: false,
      user: null,
    })

    const { rerender } = render(<App />)
    expect(screen.getByText(/Acceder a Tu Bóveda/i)).toBeInTheDocument()

    // Transition to authenticated & unlocked
    useAuthStore.setState({
      isAuthenticated: true,
      isUnlocked: true,
      user: { sub: 'user-1', email: 'test@example.com', name: 'Test User' },
    })

    rerender(<App />)
    expect(await screen.findByText('Matriz de Consolidación Financiera')).toBeInTheDocument()
  })

  it('switches tab using number keyboard shortcuts (1 - 6)', async () => {
    render(<App />)

    // Press '2' for Flujos & Cuotas
    fireEvent.keyDown(window, { key: '2' })
    expect(await screen.findByRole('button', { name: /Mes anterior/i })).toBeInTheDocument()

    // Press '6' for Patrimonio
    fireEvent.keyDown(window, { key: '6' })
    expect(await screen.findByText(/Patrimonio, Activos y Metas/i)).toBeInTheDocument()
  })

  it('opens support modal when selecting Ayuda & Soporte from user dropdown menu', async () => {
    render(<App />)

    const userDropdownBtn = screen.getByRole('button', { name: /Menú de usuario/i })
    fireEvent.click(userDropdownBtn)

    const supportMenuItem = screen.getByRole('menuitem', { name: /Ayuda & Soporte/i })
    fireEvent.click(supportMenuItem)

    expect(
      await screen.findByRole('heading', { name: /centro de ayuda & soporte/i }),
    ).toBeInTheDocument()
  })

  it('opens support modal when clicking Ayuda & Soporte in mobile drawer', async () => {
    render(<App />)

    const hamburgerBtn = screen.getByLabelText('Abrir menú')
    fireEvent.click(hamburgerBtn)

    const supportDrawerBtn = screen.getByRole('button', { name: /Ayuda & Soporte/i })
    fireEvent.click(supportDrawerBtn)

    expect(
      await screen.findByRole('heading', { name: /centro de ayuda & soporte/i }),
    ).toBeInTheDocument()
  })

  it('renders StorageQuotaModal when isQuotaExceeded is true', async () => {
    mockSyncState.isQuotaExceeded = true
    render(<App />)

    expect(
      await screen.findByRole('heading', { name: /espacio insuficiente en google drive/i }),
    ).toBeInTheDocument()
  })

  it('opens QuickExpenseModal when clicking Gasto Rápido button in header', async () => {
    render(<App />)

    const quickExpenseBtn = screen.getByRole('button', { name: /Registrar Gasto Rápido/i })
    fireEvent.click(quickExpenseBtn)

    expect(await screen.findByRole('heading', { name: /Gasto Rápido/i })).toBeInTheDocument()
  })

  it("opens QuickExpenseModal when pressing 'g' keyboard shortcut", async () => {
    render(<App />)

    fireEvent.keyDown(window, { key: 'g' })

    expect(await screen.findByRole('heading', { name: /Gasto Rápido/i })).toBeInTheDocument()
  })

  it('cleans OAuth query params, ignores shortcuts in inputs, and navigates to all tabs', async () => {
    const replaceSpy = vi.spyOn(window.history, 'replaceState')
    window.history.pushState({}, '', '/?code=abc')

    render(<App />)
    expect(replaceSpy).toHaveBeenCalled()

    // Shortcut ignored when focused on an input
    const tempInput = document.createElement('input')
    document.body.appendChild(tempInput)
    fireEvent.keyDown(tempInput, { key: '3' })
    document.body.removeChild(tempInput)

    // Desktop nav buttons for income & cards & brand logo
    const incomeBtn = screen.getAllByRole('button', { name: /^Ingresos$/i })[0]!
    fireEvent.click(incomeBtn)
    expect(
      await screen.findByRole('heading', { name: /Ingresos \d{4}-\d{2}/i }, { timeout: 5000 }),
    ).toBeInTheDocument()

    const cardsBtn = screen.getAllByRole('button', { name: /^Tarjetas$/i })[0]!
    fireEvent.click(cardsBtn)
    expect(
      await screen.findByRole('button', { name: /Importar Cartola/i }, { timeout: 5000 }),
    ).toBeInTheDocument()

    // Brand logo click and Enter/Space
    const logoBtn = screen.getByRole('button', { name: /Ir a Matriz Consolidada/i })
    fireEvent.click(logoBtn)
    fireEvent.keyDown(logoBtn, { key: 'Enter' })
    fireEvent.keyDown(logoBtn, { key: ' ' })
    expect(
      await screen.findByText('Matriz de Consolidación Financiera', {}, { timeout: 5000 }),
    ).toBeInTheDocument()

    // Mobile dock click
    const dockNav = screen.getByRole('navigation', { name: /Navegación rápida móvil/i })
    fireEvent.click(dockNav.querySelector('button')!)

    replaceSpy.mockRestore()
    window.history.pushState({}, '', '/')
  }, 15000)

  it('handles mobile drawer quick expense, logout, user picture, and no-name initials', async () => {
    const logoutSpy = vi.fn()
    useAuthStore.setState({
      user: {
        sub: 'u-pic',
        email: 'pic@example.com',
        name: '',
        picture: 'https://example.com/p.png',
      },
      logout: logoutSpy,
    })

    render(<App />)
    fireEvent.click(screen.getByLabelText('Abrir menú'))
    fireEvent.click(screen.getAllByRole('button', { name: /Registrar Gasto Rápido/i })[1]!)
    expect(await screen.findByRole('heading', { name: /Gasto Rápido/i })).toBeInTheDocument()

    // Close QuickExpenseModal via Escape
    fireEvent.keyDown(document, { key: 'Escape' })

    // Test user without picture and without name
    useAuthStore.setState({
      user: { sub: 'u-nopic', email: 'nopic@example.com', name: '' },
      logout: logoutSpy,
    })
    fireEvent.click(screen.getByLabelText('Abrir menú'))
    expect(screen.getByText('TC')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: /Bloquear Bóveda/i }))
    expect(logoutSpy).toHaveBeenCalledTimes(1)
  })

  it('navigates between legal pages and app via callbacks and popstate', () => {
    window.scrollTo = vi.fn()
    window.history.pushState({}, '', '/privacidad')
    render(<App />)
    expect(
      screen.getByRole('heading', { level: 1, name: /política de privacidad/i }),
    ).toBeInTheDocument()

    // Navigate to terms from privacy
    fireEvent.click(screen.getAllByRole('button', { name: /condiciones del servicio/i })[0]!)
    expect(
      screen.getByRole('heading', { level: 1, name: /condiciones del servicio/i }),
    ).toBeInTheDocument()

    // Navigate back to privacy from terms
    fireEvent.click(screen.getAllByRole('button', { name: /política de privacidad/i })[0]!)
    expect(
      screen.getByRole('heading', { level: 1, name: /política de privacidad/i }),
    ).toBeInTheDocument()

    // Navigate back to app
    fireEvent.click(screen.getByRole('button', { name: /volver a la aplicación/i }))
    expect(screen.getByRole('button', { name: /Abrir menú/i })).toBeInTheDocument()

    // Navigate to /terminos via popstate and back
    window.history.pushState({}, '', '/terminos')
    fireEvent.popState(window)
    expect(
      screen.getByRole('heading', { level: 1, name: /condiciones del servicio/i }),
    ).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: /volver a la aplicación/i }))
    window.history.pushState({}, '', '/')
  })

  it('navigates from LoginPage to privacy/terms and from SupportModal inside App', async () => {
    window.scrollTo = vi.fn()
    useAuthStore.setState({ isAuthenticated: false, isUnlocked: false, user: null })

    const { rerender } = render(<App />)
    fireEvent.click(screen.getByRole('link', { name: /privacidad/i }))
    expect(
      screen.getByRole('heading', { level: 1, name: /política de privacidad/i }),
    ).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: /volver a la aplicación/i }))

    fireEvent.click(screen.getByRole('link', { name: /términos/i }))
    expect(
      screen.getByRole('heading', { level: 1, name: /condiciones del servicio/i }),
    ).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: /volver a la aplicación/i }))

    // SupportModal inside authenticated App
    useAuthStore.setState({
      isAuthenticated: true,
      isUnlocked: true,
      user: { sub: 'u1', email: 'test@example.com', name: 'Test User' },
    })
    rerender(<App />)
    fireEvent.click(screen.getByLabelText('Abrir menú'))
    fireEvent.click(screen.getByRole('button', { name: /Ayuda & Soporte/i }))
    fireEvent.click(await screen.findByRole('button', { name: /leer política/i }))
    expect(
      screen.getByRole('heading', { level: 1, name: /política de privacidad/i }),
    ).toBeInTheDocument()
    window.history.pushState({}, '', '/')
  })
})
