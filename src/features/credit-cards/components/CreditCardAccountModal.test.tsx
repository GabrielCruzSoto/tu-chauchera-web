import { describe, it, expect, beforeEach, vi } from 'vitest'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import React from 'react'
import { CreditCardAccountModal } from './CreditCardAccountModal'
import { useCreditCardStore } from '../store/creditCardSlice'
import { toMoney } from '@/shared/types/money'
import type { CreditCardAccount } from '@/shared/types/domain'

vi.mock('@/shared/services/economicIndicatorService', () => ({
  economicIndicatorService: {
    getDolarObserved: vi.fn(),
    getUfObserved: vi.fn(),
  },
}))

import { economicIndicatorService } from '@/shared/services/economicIndicatorService'

const mockGetDolar = vi.mocked(economicIndicatorService.getDolarObserved)
const mockGetUf = vi.mocked(economicIndicatorService.getUfObserved)

describe('CreditCardAccountModal', () => {
  const existingAccount: CreditCardAccount = {
    id: 'acc-1',
    institution: 'Banco Santander Chile',
    accountName: 'WorldMember',
    creditLimitCents: toMoney(4000000),
    hasInternationalLimit: true,
    internationalCreditLimitUSD: 2000,
    monthlyMaintenanceFeeCurrency: 'UF',
    monthlyMaintenanceFeeAmount: 0.25,
    monthlyMaintenanceFeeCents: toMoney(9500),
    maintenanceFeeWaiverThresholdCents: toMoney(300000),
    closingDay: 18,
    dueDay: 4,
    plastics: [
      {
        id: 'p-titular',
        accountId: 'acc-1',
        holderName: 'Gabriel Cruz',
        lastFourDigits: '1111',
        type: 'TITULAR',
        createdAt: '2026-01-01',
        updatedAt: '2026-01-01',
      },
      {
        id: 'p-add-1',
        accountId: 'acc-1',
        holderName: 'María Soto',
        lastFourDigits: '2222',
        type: 'ADICIONAL',
        createdAt: '2026-01-01',
        updatedAt: '2026-01-01',
      },
    ],
    paidPeriods: [],
    createdAt: '2026-01-01',
    updatedAt: '2026-01-01',
  }

  beforeEach(() => {
    vi.clearAllMocks()
    mockGetDolar.mockResolvedValue(950.5)
    mockGetUf.mockResolvedValue(38000)
    document.body.style.overflow = ''
    useCreditCardStore.setState({
      accounts: {},
      purchases: {},
      isLoaded: true,
    })
  })

  it('returns null when isOpen is false', () => {
    const { container } = render(<CreditCardAccountModal isOpen={false} onClose={vi.fn()} />)
    expect(container.firstChild).toBeNull()
    expect(mockGetDolar).not.toHaveBeenCalled()
  })

  it('locks body scroll, closes on Escape, and ignores other keys', async () => {
    const onClose = vi.fn()
    const { unmount } = render(<CreditCardAccountModal isOpen={true} onClose={onClose} />)

    expect(document.body.style.overflow).toBe('hidden')
    fireEvent.keyDown(document, { key: 'Enter' })
    expect(onClose).not.toHaveBeenCalled()

    fireEvent.keyDown(document, { key: 'Escape' })
    expect(onClose).toHaveBeenCalledTimes(1)

    await waitFor(() => {
      expect(mockGetUf).toHaveBeenCalled()
    })
    unmount()
    expect(document.body.style.overflow).toBe('')
  })

  it('does not update state after unmounting while indicators are loading', async () => {
    let resolveDolar!: (v: number | null) => void
    let resolveUf!: (v: number | null) => void
    mockGetDolar.mockImplementationOnce(() => new Promise(r => (resolveDolar = r)))
    mockGetUf.mockImplementationOnce(() => new Promise(r => (resolveUf = r)))

    const { unmount } = render(<CreditCardAccountModal isOpen={true} onClose={vi.fn()} />)
    unmount()
    resolveDolar(900)
    resolveUf(37000)
    await Promise.resolve()
    expect(mockGetDolar).toHaveBeenCalledTimes(1)
  })

  it('creates a new account with CLP maintenance fee, international USD limit, and additional plastics', async () => {
    const onClose = vi.fn()
    render(<CreditCardAccountModal isOpen={true} onClose={onClose} />)

    await waitFor(() => {
      expect(mockGetDolar).toHaveBeenCalled()
    })

    fireEvent.change(screen.getByLabelText(/Institución \/ Banco/i), {
      target: { value: 'Banco BCI' },
    })
    fireEvent.change(screen.getByLabelText(/Nombre Tarjeta/i), {
      target: { value: 'Visa Platinum' },
    })
    fireEvent.change(screen.getByLabelText(/Límite Total de Crédito/i), {
      target: { value: '3000000' },
    })
    fireEvent.change(screen.getByLabelText(/Mantención Mensual/i), {
      target: { value: '3500' },
    })
    fireEvent.change(screen.getByLabelText(/Eximir si gasto mensual/i), {
      target: { value: '500000' },
    })
    fireEvent.change(screen.getByLabelText(/Día de Cierre/i), {
      target: { value: '22' },
    })
    fireEvent.change(screen.getByLabelText(/Día de Vencimiento/i), {
      target: { value: '7' },
    })
    fireEvent.change(screen.getByLabelText(/Nombre del Titular$/i), {
      target: { value: 'Gabriel Cruz' },
    })
    fireEvent.change(screen.getByLabelText(/Últimos 4 dígitos del Titular/i), {
      target: { value: '4321' },
    })

    // Enable international limit and enter USD amount
    fireEvent.click(screen.getByLabelText(/Habilitar cupo internacional/i))
    fireEvent.change(screen.getByLabelText(/Límite Internacional \(USD\)/i), {
      target: { value: '1000' },
    })
    expect(screen.getByText(/Equivalente aproximado en CLP/i)).toBeInTheDocument()
    expect(screen.getByText(/\$950\.500/)).toBeInTheDocument()

    // Ignore empty additional plastic click
    fireEvent.click(screen.getByRole('button', { name: /Agregar tarjeta adicional/i }))
    expect(screen.getByText(/0 agregada\(s\)/i)).toBeInTheDocument()

    // Add two additional plastics, remove one
    const addHolderInput = screen.getByLabelText(/Nombre del titular adicional/i)
    const addLastFourInput = screen.getByLabelText(/Últimos 4 dígitos de la tarjeta adicional/i)

    fireEvent.change(addHolderInput, { target: { value: 'Laura Soto' } })
    fireEvent.change(addLastFourInput, { target: { value: '8888' } })
    fireEvent.click(screen.getByRole('button', { name: /Agregar tarjeta adicional/i }))

    fireEvent.change(addHolderInput, { target: { value: 'Pedro Díaz' } })
    fireEvent.change(addLastFourInput, { target: { value: '7777' } })
    fireEvent.click(screen.getByRole('button', { name: /Agregar tarjeta adicional/i }))

    expect(screen.getByText(/2 agregada\(s\)/i)).toBeInTheDocument()

    const removeButtons = screen.getAllByTitle('Quitar adicional')
    fireEvent.click(removeButtons[1]!)
    expect(screen.getByText(/1 agregada\(s\)/i)).toBeInTheDocument()

    // Submit form
    fireEvent.click(screen.getByRole('button', { name: 'Guardar Tarjeta' }))
    expect(onClose).toHaveBeenCalledTimes(1)

    const saved = Object.values(useCreditCardStore.getState().accounts)[0]
    expect(saved?.institution).toBe('Banco BCI')
    expect(saved?.accountName).toBe('Visa Platinum')
    expect(saved?.creditLimitCents).toBe(3000000)
    expect(saved?.monthlyMaintenanceFeeCurrency).toBe('CLP')
    expect(saved?.monthlyMaintenanceFeeCents).toBe(3500)
    expect(saved?.maintenanceFeeWaiverThresholdCents).toBe(500000)
    expect(saved?.hasInternationalLimit).toBe(true)
    expect(saved?.internationalCreditLimitUSD).toBe(1000)
    expect(saved?.closingDay).toBe(22)
    expect(saved?.dueDay).toBe(7)
    expect(saved?.plastics).toHaveLength(2)
    expect(saved?.plastics[1]?.holderName).toBe('Laura Soto')
  })

  it('handles UF maintenance fee conversion, CLP/UF toggle, and unavailable indicators', async () => {
    mockGetDolar.mockResolvedValueOnce(null)
    mockGetUf.mockResolvedValueOnce(null)

    const onClose = vi.fn()
    const { rerender } = render(<CreditCardAccountModal isOpen={true} onClose={onClose} />)

    // Loading state for dollar
    fireEvent.click(screen.getByLabelText(/Habilitar cupo internacional/i))
    expect(screen.getByText('Cargando...')).toBeInTheDocument()

    await waitFor(() => {
      expect(screen.getByText('No disponible')).toBeInTheDocument()
    })

    // Switch maintenance fee to UF with null ufObserved
    fireEvent.click(screen.getByRole('button', { name: 'UF' }))
    const feeInput = screen.getByLabelText(/Mantención Mensual/i)
    fireEvent.change(feeInput, { target: { value: '0.15' } })
    expect(screen.getByText(/UF actual:\s*Cargando\.\.\./i)).toBeInTheDocument()

    // Submit with null ufObserved -> feeCents is undefined
    fireEvent.change(screen.getByLabelText(/Institución \/ Banco/i), {
      target: { value: 'Tenpo' },
    })
    fireEvent.change(screen.getByLabelText(/Nombre Tarjeta/i), {
      target: { value: 'Tenpo Card' },
    })
    fireEvent.change(screen.getByLabelText(/Límite Total de Crédito/i), {
      target: { value: '500000' },
    })
    fireEvent.change(screen.getByLabelText(/Nombre del Titular$/i), {
      target: { value: 'Gabriel' },
    })
    fireEvent.change(screen.getByLabelText(/Últimos 4 dígitos del Titular/i), {
      target: { value: '5555' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Guardar Tarjeta' }))

    const saved = Object.values(useCreditCardStore.getState().accounts)[0]
    expect(saved?.monthlyMaintenanceFeeCurrency).toBe('UF')
    expect(saved?.monthlyMaintenanceFeeCents).toBeUndefined()
    expect(saved?.internationalCreditLimitUSD).toBeUndefined()

    // Reopen with available UF rate, toggle UF -> CLP -> UF
    mockGetDolar.mockResolvedValueOnce(950)
    mockGetUf.mockResolvedValueOnce(38000)
    rerender(<CreditCardAccountModal isOpen={false} onClose={onClose} />)
    rerender(<CreditCardAccountModal isOpen={true} onClose={onClose} />)

    await waitFor(() => {
      expect(mockGetUf).toHaveBeenCalledTimes(2)
    })

    fireEvent.click(screen.getByRole('button', { name: 'UF' }))
    fireEvent.change(screen.getByLabelText(/Mantención Mensual/i), { target: { value: '0.1' } })
    expect(screen.getByText(/≈ \$3\.800/)).toBeInTheDocument()

    // Switch back to CLP
    fireEvent.click(screen.getByRole('button', { name: 'CLP' }))
    expect(screen.queryByText(/UF actual:/i)).not.toBeInTheDocument()
  })

  it('ignores submit when required fields are missing', () => {
    const onClose = vi.fn()
    render(<CreditCardAccountModal isOpen={true} onClose={onClose} />)

    const form = screen.getByRole('button', { name: 'Guardar Tarjeta' }).closest('form')!
    fireEvent.submit(form)
    expect(onClose).not.toHaveBeenCalled()
    expect(Object.keys(useCreditCardStore.getState().accounts)).toHaveLength(0)
  })

  it('supports edit mode: pre-fills UF/intl fields, adds and removes plastics, and updates account', async () => {
    useCreditCardStore.setState({
      accounts: { [existingAccount.id]: existingAccount },
      purchases: {},
      isLoaded: true,
    })

    const onClose = vi.fn()
    const { rerender } = render(
      <CreditCardAccountModal
        isOpen={true}
        editingAccount={existingAccount}
        onClose={onClose}
      />,
    )

    await waitFor(() => {
      expect(mockGetUf).toHaveBeenCalled()
    })

    expect(screen.getByText(/Modificar Tarjeta de Crédito/i)).toBeInTheDocument()
    expect(screen.getByLabelText(/Institución \/ Banco/i)).toHaveValue('Banco Santander Chile')
    expect(screen.getByLabelText(/Límite Internacional \(USD\)/i)).toHaveValue(2000)
    expect(screen.getByText('María Soto (•••• 2222)')).toBeInTheDocument()

    // Add additional plastic in edit mode -> persists directly to store
    fireEvent.change(screen.getByLabelText(/Nombre del titular adicional/i), {
      target: { value: 'Nuevo Adicional' },
    })
    fireEvent.change(screen.getByLabelText(/Últimos 4 dígitos de la tarjeta adicional/i), {
      target: { value: '3333' },
    })
    fireEvent.click(screen.getByRole('button', { name: /Agregar tarjeta adicional/i }))

    expect(
      useCreditCardStore.getState().accounts['acc-1']?.plastics.some(
        p => p.holderName === 'Nuevo Adicional',
      ),
    ).toBe(true)

    // Remove existing additional plastic in edit mode
    fireEvent.click(screen.getByTitle('Eliminar adicional'))
    expect(
      useCreditCardStore.getState().accounts['acc-1']?.plastics.some(p => p.id === 'p-add-1'),
    ).toBe(false)

    // Submit update with UF fee computed using ufObserved
    fireEvent.click(screen.getByRole('button', { name: 'Guardar Tarjeta' }))
    expect(onClose).toHaveBeenCalledTimes(1)

    const updated = useCreditCardStore.getState().accounts['acc-1']
    expect(updated?.monthlyMaintenanceFeeCents).toBe(9500)

    // Test edit mode with legacy monthlyMaintenanceFeeCents only, no primary plastic, and inferred hasInternationalLimit
    const legacyAccount: CreditCardAccount = {
      id: 'acc-legacy',
      institution: 'Banco Estado',
      accountName: 'Visa Legacy',
      creditLimitCents: toMoney(1000000),
      hasInternationalLimit: undefined as unknown as boolean,
      internationalCreditLimitUSD: 500,
      monthlyMaintenanceFeeCents: toMoney(2500),
      closingDay: 15,
      dueDay: 1,
      plastics: [],
      paidPeriods: [],
      createdAt: '2026-01-01',
      updatedAt: '2026-01-01',
    }
    useCreditCardStore.setState({
      accounts: { [legacyAccount.id]: legacyAccount },
      purchases: {},
      isLoaded: true,
    })
    rerender(
      <CreditCardAccountModal isOpen={true} editingAccount={legacyAccount} onClose={onClose} />,
    )
    expect(screen.getByLabelText(/Mantención Mensual/i)).toHaveValue(2500)
    expect(screen.getByLabelText(/Nombre del Titular$/i)).toHaveValue('')

    // Switch editingAccount to null resets form to create mode
    rerender(<CreditCardAccountModal isOpen={true} editingAccount={null} onClose={onClose} />)
    expect(screen.getByLabelText(/Institución \/ Banco/i)).toHaveValue('')
    expect(screen.getByLabelText(/Mantención Mensual/i)).toHaveValue(null)
  })

  it('closes via X and Cancelar buttons', () => {
    const onClose = vi.fn()
    render(<CreditCardAccountModal isOpen={true} onClose={onClose} />)

    fireEvent.click(screen.getByRole('button', { name: /Cerrar modal de tarjeta/i }))
    expect(onClose).toHaveBeenCalledTimes(1)

    fireEvent.click(screen.getByRole('button', { name: 'Cancelar' }))
    expect(onClose).toHaveBeenCalledTimes(2)
  })
})
