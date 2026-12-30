import React from 'react'
import { render, screen, fireEvent } from '@testing-library/react'
import { describe, it, expect, beforeEach, vi } from 'vitest'
import { RenegotiationModal } from './RenegotiationModal'
import { usePaymentsStore } from '../store/paymentsSlice'
import { toMoney } from '@/shared/types/money'
import type { Obligation } from '@/shared/types/domain'

describe('RenegotiationModal', () => {
  const sampleObligation: Obligation = {
    id: 'obl-old-1',
    categoryId: 'cat-credito',
    subcategory: 'Crédito Consumo',
    detail: 'Banco Estado',
    totalAmountCents: toMoney(1200000),
    totalInstallments: 12,
    currentInstallment: 4,
    installmentAmountCents: toMoney(100000),
    startDate: '2026-01-10',
    dueDay: 15,
    status: 'PENDING',
    type: 'DEBT',
    createdAt: '',
    updatedAt: '',
  }

  beforeEach(() => {
    vi.restoreAllMocks()
  })

  it('renders prefilled values and closes via close icon or Cancelar', () => {
    const onClose = vi.fn()
    render(
      <RenegotiationModal
        oldObligation={sampleObligation}
        fromInstallmentNumber={5}
        onClose={onClose}
      />,
    )

    expect(screen.getByRole('heading', { name: /Refinanciar \/ Repactar Deuda/i })).toBeInTheDocument()
    expect(screen.getByText('#5')).toBeInTheDocument()
    expect(screen.getByLabelText(/Nombre Nuevo Plan/i)).toHaveValue('Crédito Consumo (Refinanciado)')
    expect(screen.getByLabelText(/Cant\. Cuotas/i)).toHaveValue(24)
    expect(screen.getByLabelText(/Día de Pago/i)).toHaveValue(15)

    fireEvent.click(screen.getByRole('button', { name: /Cerrar modal/i }))
    expect(onClose).toHaveBeenCalledTimes(1)

    fireEvent.click(screen.getByRole('button', { name: 'Cancelar' }))
    expect(onClose).toHaveBeenCalledTimes(2)
  })

  it('recalculates installment amount when total or installments change', () => {
    render(
      <RenegotiationModal
        oldObligation={sampleObligation}
        fromInstallmentNumber={3}
        onClose={vi.fn()}
      />,
    )

    const totalInput = screen.getByLabelText(/Nuevo Total/i)
    const installmentsInput = screen.getByLabelText(/Cant\. Cuotas/i)
    const installmentAmountInput = screen.getByLabelText(/Nueva Cuota/i)

    // Change installments while total is still 0 (should not overwrite installment amount)
    fireEvent.change(installmentsInput, { target: { value: '12' } })
    expect(installmentAmountInput).toHaveValue(null)

    // Change total with installments > 0
    fireEvent.change(totalInput, { target: { value: '600000' } })
    expect(installmentAmountInput).toHaveValue(50000)

    // Change installments while total > 0
    fireEvent.change(installmentsInput, { target: { value: '6' } })
    expect(installmentAmountInput).toHaveValue(100000)

    // Change installments to 0, then change total (skips division)
    fireEvent.change(installmentsInput, { target: { value: '0' } })
    fireEvent.change(totalInput, { target: { value: '900000' } })
    expect(installmentAmountInput).toHaveValue(100000)

    // Manually override installment amount
    fireEvent.change(installmentAmountInput, { target: { value: '110000' } })
    expect(installmentAmountInput).toHaveValue(110000)
  })

  it('does not submit when plan name is empty or whitespace', () => {
    const markRenegotiatedSpy = vi.spyOn(usePaymentsStore.getState(), 'markRenegotiated')
    const onClose = vi.fn()

    const { container } = render(
      <RenegotiationModal
        oldObligation={sampleObligation}
        fromInstallmentNumber={4}
        onClose={onClose}
      />,
    )

    fireEvent.change(screen.getByLabelText(/Nombre Nuevo Plan/i), { target: { value: '   ' } })
    const form = container.querySelector('form')!
    fireEvent.submit(form)

    expect(markRenegotiatedSpy).not.toHaveBeenCalled()
    expect(onClose).not.toHaveBeenCalled()
  })

  it('submits valid renegotiation payload and calls markRenegotiated and onClose', () => {
    const markRenegotiatedSpy = vi.spyOn(usePaymentsStore.getState(), 'markRenegotiated').mockImplementation(() => {})
    const onClose = vi.fn()

    render(
      <RenegotiationModal
        oldObligation={sampleObligation}
        fromInstallmentNumber={5}
        onClose={onClose}
      />,
    )

    fireEvent.change(screen.getByLabelText(/Nombre Nuevo Plan/i), {
      target: { value: '  Crédito Repactado 2026  ' },
    })
    fireEvent.change(screen.getByLabelText(/Nuevo Total/i), { target: { value: '1000000' } })
    fireEvent.change(screen.getByLabelText(/Cant\. Cuotas/i), { target: { value: '20' } })
    fireEvent.change(screen.getByLabelText(/Día de Pago/i), { target: { value: '25' } })
    fireEvent.change(screen.getByLabelText(/Fecha Inicio/i), { target: { value: '2026-06-01' } })

    fireEvent.click(screen.getByRole('button', { name: /Aplicar Renegociación/i }))

    expect(markRenegotiatedSpy).toHaveBeenCalledWith('obl-old-1', 5, {
      categoryId: 'cat-credito',
      subcategory: 'Crédito Repactado 2026',
      detail: 'Repactación desde cuota #5',
      totalAmountCents: toMoney(1000000),
      totalInstallments: 20,
      currentInstallment: 1,
      installmentAmountCents: toMoney(50000),
      startDate: '2026-06-01',
      dueDay: 25,
    })
    expect(onClose).toHaveBeenCalledTimes(1)
  })
})
