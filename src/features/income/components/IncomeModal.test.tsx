import React from 'react'
import { render, screen, fireEvent } from '@testing-library/react'
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { IncomeModal } from './IncomeModal'
import { useIncomeStore } from '../store/incomeSlice'
import { toMoney } from '@/shared/types/money'
import type { Income } from '@/shared/types/domain'

describe('IncomeModal', () => {
  const mockOnClose = vi.fn()

  beforeEach(() => {
    vi.clearAllMocks()
    useIncomeStore.setState({ incomes: {}, isLoaded: true })
  })

  it('closes on Escape key and ignores other keys', () => {
    render(<IncomeModal initialPeriod="2026-10" onClose={mockOnClose} />)

    fireEvent.keyDown(document, { key: 'Enter' })
    expect(mockOnClose).not.toHaveBeenCalled()

    fireEvent.keyDown(document, { key: 'Escape' })
    expect(mockOnClose).toHaveBeenCalledTimes(1)
  })

  it('submits a single FIXED income with LAST_BUSINESS_DAY rule', () => {
    const addSpy = vi.spyOn(useIncomeStore.getState(), 'addIncome')
    render(<IncomeModal initialPeriod="2026-10" onClose={mockOnClose} />)

    fireEvent.change(screen.getByLabelText(/Descripción/i), { target: { value: 'Sueldo' } })
    fireEvent.change(screen.getByLabelText(/Monto \(CLP\)/i), { target: { value: '1200000' } })
    fireEvent.change(screen.getByLabelText(/Período \/ Mes/i), { target: { value: '2026-11' } })

    fireEvent.click(screen.getByRole('button', { name: /Guardar Ingreso/i }))

    expect(mockOnClose).toHaveBeenCalledTimes(1)
    expect(addSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        description: 'Sueldo',
        amountCents: toMoney(1200000),
        period: '2026-11',
        payRule: { kind: 'LAST_BUSINESS_DAY' },
      }),
    )
    addSpy.mockRestore()
  })

  it('submits a FIXED_DAY recurring income with ESTIMATED status', () => {
    const addRecurringSpy = vi.spyOn(useIncomeStore.getState(), 'addRecurringIncome')
    render(<IncomeModal initialPeriod="2026-10" onClose={mockOnClose} />)

    fireEvent.change(screen.getByLabelText(/Descripción/i), { target: { value: 'Arriendo' } })
    fireEvent.change(screen.getByLabelText(/Monto \(CLP\)/i), { target: { value: '450000' } })
    fireEvent.change(screen.getByLabelText(/Día en que Cobras/i), {
      target: { value: 'FIXED_DAY' },
    })
    fireEvent.change(screen.getByLabelText(/Día del mes:/i), { target: { value: '15' } })
    fireEvent.click(screen.getByRole('button', { name: /Estimado \/ Proyectado/i }))
    fireEvent.click(screen.getByLabelText(/Repetir automáticamente/i))
    fireEvent.change(screen.getByLabelText(/Cantidad de meses a proyectar/i), {
      target: { value: '3' },
    })

    fireEvent.click(screen.getByRole('button', { name: /Guardar Ingreso/i }))

    expect(mockOnClose).toHaveBeenCalledTimes(1)
    expect(addRecurringSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        description: 'Arriendo',
        status: 'ESTIMATED',
        payRule: { kind: 'FIXED_DAY', day: 15 },
      }),
      3,
    )
    addRecurringSpy.mockRestore()
  })

  it('submits a VARIABLE income without payRule and ignores invalid submit', () => {
    const { container } = render(<IncomeModal initialPeriod="2026-10" onClose={mockOnClose} />)
    const form = container.querySelector('form')!
    fireEvent.submit(form)
    expect(mockOnClose).not.toHaveBeenCalled()

    fireEvent.change(screen.getByLabelText(/Descripción/i), { target: { value: 'Freelance' } })
    fireEvent.change(screen.getByLabelText(/Monto \(CLP\)/i), { target: { value: '300000' } })
    fireEvent.change(screen.getByLabelText(/Tipo de Ingreso/i), { target: { value: 'VARIABLE' } })
    fireEvent.click(screen.getByRole('button', { name: /Guardar Ingreso/i }))

    const incomes = Object.values(useIncomeStore.getState().incomes)
    expect(incomes).toHaveLength(1)
    expect(incomes[0]?.type).toBe('VARIABLE')
    expect(incomes[0]?.payRule).toBeUndefined()
  })

  it('edits an existing income initialized with FIXED_DAY payRule', () => {
    const existing: Income = {
      id: 'inc-edit-1',
      description: 'Bono Mensual',
      amountCents: toMoney(250000),
      type: 'FIXED',
      status: 'ESTIMATED',
      period: '2026-10',
      payRule: { kind: 'FIXED_DAY', day: 12 },
      createdAt: '2026-10-01T00:00:00.000Z',
    }
    useIncomeStore.setState({ incomes: { [existing.id]: existing }, isLoaded: true })

    render(<IncomeModal initialPeriod="2026-10" incomeToEdit={existing} onClose={mockOnClose} />)

    expect(screen.getByText('Editar Ingreso')).toBeInTheDocument()
    expect(screen.getByLabelText(/Día del mes:/i)).toHaveValue(12)

    fireEvent.change(screen.getByLabelText(/Descripción/i), {
      target: { value: 'Bono Actualizado' },
    })
    fireEvent.click(screen.getByRole('button', { name: /Ingreso Real/i }))
    fireEvent.click(screen.getByRole('button', { name: /Guardar Cambios/i }))

    expect(mockOnClose).toHaveBeenCalledTimes(1)
    const updated = useIncomeStore.getState().incomes[existing.id]
    expect(updated?.description).toBe('Bono Actualizado')
    expect(updated?.status).toBe('REAL')
    expect(updated?.payRule).toEqual({ kind: 'FIXED_DAY', day: 12 })
  })
})
