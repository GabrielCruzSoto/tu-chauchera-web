import { describe, it, expect, beforeEach } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import { UserProfileTab } from './UserProfileTab'
import { useAuthStore } from '@/store/authSlice'
import { useSettingsStore } from '../store/settingsSlice'

describe('UserProfileTab', () => {
  beforeEach(() => {
    useAuthStore.setState({
      user: {
        sub: 'user-123',
        email: 'test@example.com',
        name: 'Gabriel Soto',
        picture: 'https://example.com/avatar.jpg',
      },
      isUnlocked: true,
      isAuthenticated: true,
    })

    useSettingsStore.getState().resetPreferences()
  })

  it('renders user information from auth store', () => {
    render(<UserProfileTab />)

    expect(screen.getByText('Gabriel Soto')).toBeInTheDocument()
    expect(screen.getByText('test@example.com')).toBeInTheDocument()
    expect(screen.getByText(/Desbloqueada/i)).toBeInTheDocument()
    expect(screen.getByText(/AES-GCM \(256-bit\)/i)).toBeInTheDocument()
  })

  it('displays currency fixed to CLP with domain explanation and does not expose showCents', () => {
    render(<UserProfileTab />)

    const currencySelect = screen.getByLabelText(/moneda principal/i)
    expect(currencySelect).toBeDisabled()
    expect(currencySelect).toHaveValue('CLP')
    expect(screen.getByText(/motor financiero en clp/i)).toBeInTheDocument()

    // showCents must not exist
    expect(screen.queryByLabelText(/mostrar centavos/i)).not.toBeInTheDocument()
    expect(screen.queryByLabelText(/mostrar decimales/i)).not.toBeInTheDocument()
  })

  it('updates user preferences when form is saved', () => {
    render(<UserProfileTab />)

    const dateFormatSelect = screen.getByLabelText(/formato de fecha/i)
    fireEvent.change(dateFormatSelect, { target: { value: 'YYYY-MM-DD' } })

    const themeSelect = screen.getByLabelText(/tema visual/i)
    fireEvent.change(themeSelect, { target: { value: 'light' } })

    const saveBtn = screen.getByRole('button', { name: /guardar preferencias/i })
    fireEvent.click(saveBtn)

    expect(screen.getByText(/preferencias guardadas exitosamente/i)).toBeInTheDocument()

    const updatedState = useSettingsStore.getState().preferences
    expect(updatedState.currency).toBe('CLP')
    expect(updatedState.dateFormat).toBe('YYYY-MM-DD')
    expect(updatedState.theme).toBe('light')
    expect(updatedState.budgetPeriod).toEqual({ mode: 'CALENDAR_MONTH', startDay: 1 })
  })

  it('enables and persists custom budget period cycle in preferences', () => {
    render(<UserProfileTab />)

    const toggle = screen.getByLabelText(/usar ciclo de período personalizado/i)
    fireEvent.click(toggle)

    const startSelect = screen.getByLabelText(/día de apertura del período/i)
    fireEvent.change(startSelect, { target: { value: '15' } })

    const closingSelect = screen.getByLabelText(/día de cierre/i)
    expect(closingSelect).toHaveValue('14')

    const saveBtn = screen.getByRole('button', { name: /guardar preferencias/i })
    fireEvent.click(saveBtn)

    expect(useSettingsStore.getState().preferences.budgetPeriod).toEqual({
      mode: 'CUSTOM_DAY',
      startDay: 15,
    })
  })

  it('handles initials fallbacks, locked vault, missing budgetPeriod, and dismissing feedback', () => {
    useSettingsStore.setState(state => ({
      preferences: { ...state.preferences, budgetPeriod: undefined },
    }))
    useAuthStore.setState({
      user: { sub: 'u1', email: 'uno@chauchera.cl', name: 'Carlos Mendoza' },
      isUnlocked: false,
    })
    const { rerender } = render(<UserProfileTab />)
    expect(screen.getByText('CM')).toBeInTheDocument()
    expect(screen.getByText(/Bloqueada/i)).toBeInTheDocument()

    // Dismiss feedback notification
    fireEvent.click(screen.getByRole('button', { name: /guardar preferencias/i }))
    expect(screen.getByRole('status')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: /cerrar notificación de guardado/i }))
    expect(screen.queryByRole('status')).not.toBeInTheDocument()

    // Single-word name
    useAuthStore.setState({ user: { sub: 'u2', email: 'a@b.cl', name: 'Ana' } })
    rerender(<UserProfileTab />)
    expect(screen.getByText('AN')).toBeInTheDocument()

    // Email only
    useAuthStore.setState({ user: { sub: 'u3', email: 'correo@b.cl', name: '' } })
    rerender(<UserProfileTab />)
    expect(screen.getByText('CO')).toBeInTheDocument()

    // Null user
    useAuthStore.setState({ user: null })
    rerender(<UserProfileTab />)
    expect(screen.getByText('TC')).toBeInTheDocument()
    expect(screen.getByText('Usuario de Tu Chauchera')).toBeInTheDocument()
    expect(screen.getByText('Sin correo disponible')).toBeInTheDocument()
  })
})
