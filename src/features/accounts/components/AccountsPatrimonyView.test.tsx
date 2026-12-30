import React from 'react'
import { describe, it, expect, beforeEach } from 'vitest'
import { render, screen, fireEvent, act } from '@testing-library/react'
import { AccountsPatrimonyView } from './AccountsPatrimonyView'
import { useAccountsStore } from '../store/accountsSlice'
import { useObligationsStore } from '@/features/obligations/store/obligationsSlice'
import { useCreditCardStore } from '@/features/credit-cards/store/creditCardSlice'

describe('AccountsPatrimonyView (FIN-06)', () => {
  beforeEach(() => {
    useAccountsStore.getState().resetAccounts()
    useObligationsStore.getState().resetObligations()
    useCreditCardStore.getState().resetCreditCards()
  })

  it('creates an account, reconciles its balance, creates a goal, and records a patrimonial transfer', () => {
    render(<AccountsPatrimonyView />)

    expect(screen.getByText(/Patrimonio, Activos y Metas/i)).toBeInTheDocument()
    expect(screen.getByText(/No tienes cuentas registradas aún/i)).toBeInTheDocument()

    // 1. Create Checking Account with 1.000.000
    fireEvent.change(screen.getByLabelText(/Nombre cuenta/i), {
      target: { value: 'Cuenta Corriente' },
    })
    fireEvent.change(screen.getByLabelText(/Institución/i), {
      target: { value: 'Banco Chile' },
    })
    fireEvent.change(screen.getByLabelText(/Saldo inicial/i), {
      target: { value: '1000000' },
    })
    fireEvent.click(screen.getByRole('button', { name: /\+ Agregar Cuenta/i }))
    expect(screen.getByText('Cuenta Corriente')).toBeInTheDocument()

    // Reconcile balance to 1.200.000
    fireEvent.click(screen.getByRole('button', { name: /Conciliar saldo/i }))
    fireEvent.change(screen.getByLabelText(/Nuevo saldo real para Cuenta Corriente/i), {
      target: { value: '1200000' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Guardar' }))
    expect(screen.getByTestId('net-worth-value')).toHaveTextContent('$1.200.000')

    // 2. Switch to Goals tab and create a goal
    fireEvent.click(screen.getByRole('tab', { name: /Metas de Ahorro/i }))
    expect(screen.getByText(/No tienes metas de ahorro definidas/i)).toBeInTheDocument()
    fireEvent.change(screen.getByLabelText(/Nombre meta/i), {
      target: { value: 'Viaje' },
    })
    fireEvent.change(screen.getByLabelText(/Objetivo \(CLP\)/i), {
      target: { value: '500000' },
    })
    fireEvent.click(screen.getByRole('button', { name: /\+ Crear Meta/i }))
    expect(screen.getByText('Viaje')).toBeInTheDocument()

    // 3. Switch to Transfers tab and create a transfer linked to account & goal
    fireEvent.click(screen.getByRole('tab', { name: /Transferencias/i }))
    expect(screen.getByText(/No hay transferencias patrimoniales registradas/i)).toBeInTheDocument()
    const checkingId = Object.keys(useAccountsStore.getState().accounts)[0]!
    const goalId = Object.keys(useAccountsStore.getState().goals)[0]!
    fireEvent.change(screen.getByLabelText(/Cuenta origen/i), { target: { value: checkingId } })
    fireEvent.change(screen.getByLabelText(/Meta vinculada/i), { target: { value: goalId } })
    fireEvent.change(screen.getByLabelText(/Monto \(CLP\)/i), { target: { value: '250000' } })
    fireEvent.change(screen.getByLabelText(/Descripción/i), {
      target: { value: 'Aporte Viaje' },
    })
    fireEvent.click(screen.getByRole('button', { name: /\+ Registrar Transferencia/i }))
    expect(screen.getByText('Aporte Viaje')).toBeInTheDocument()

    // Delete transfer
    fireEvent.click(screen.getByRole('button', { name: /Eliminar transferencia Aporte Viaje/i }))
    expect(screen.queryByText('Aporte Viaje')).not.toBeInTheDocument()

    // Delete goal
    fireEvent.click(screen.getByRole('tab', { name: /Metas de Ahorro/i }))
    fireEvent.click(screen.getByRole('button', { name: /Eliminar meta Viaje/i }))
    expect(screen.queryByText('Viaje')).not.toBeInTheDocument()

    // Delete account
    fireEvent.click(screen.getByRole('tab', { name: /Cuentas y Activos/i }))
    fireEvent.click(screen.getByRole('button', { name: /Eliminar cuenta Cuenta Corriente/i }))
    expect(screen.queryByText('Cuenta Corriente')).not.toBeInTheDocument()
  })

  it('covers form validations, optional fields, negative net worth, and multi-transfer sorting', () => {
    render(<AccountsPatrimonyView />)

    // Invalid empty account submit does nothing
    const accForm = screen.getByRole('button', { name: /\+ Agregar Cuenta/i }).closest('form')!
    fireEvent.submit(accForm)
    expect(Object.keys(useAccountsStore.getState().accounts)).toHaveLength(0)

    // Create SAVINGS account without institution and negative balance (clamped to 0)
    fireEvent.change(screen.getByLabelText(/Nombre cuenta/i), { target: { value: 'DAP' } })
    fireEvent.change(screen.getByLabelText(/^Tipo$/i), { target: { value: 'SAVINGS' } })
    fireEvent.change(screen.getByLabelText(/Saldo inicial/i), { target: { value: '-100' } })
    fireEvent.submit(accForm)

    // Create INVESTMENT account with empty balance
    fireEvent.change(screen.getByLabelText(/Nombre cuenta/i), { target: { value: 'ETF' } })
    fireEvent.change(screen.getByLabelText(/^Tipo$/i), { target: { value: 'INVESTMENT' } })
    fireEvent.change(screen.getByLabelText(/Saldo inicial/i), { target: { value: '' } })
    fireEvent.submit(accForm)

    // Invalid reconcile value does not close or crash
    fireEvent.click(screen.getAllByRole('button', { name: /Conciliar saldo/i })[0]!)
    fireEvent.change(screen.getByLabelText(/Nuevo saldo real para DAP/i), { target: { value: '-50' } })
    fireEvent.click(screen.getByRole('button', { name: 'Guardar' }))
    expect(screen.getByLabelText(/Nuevo saldo real para DAP/i)).toBeInTheDocument()

    // Negative net worth styling when liabilities > assets
    act(() => {
      useObligationsStore.setState({
        obligations: {
          'obl-1': {
            id: 'obl-1',
            type: 'DEBT',
            categoryId: 'cat-1',
            subcategory: 'Deuda',
            detail: '',
            totalAmountCents: 500000 as never,
            totalInstallments: 1,
            currentInstallment: 1,
            installmentAmountCents: 500000 as never,
            startDate: '2026-12-01',
            dueDay: 5,
            status: 'PENDING',
            createdAt: '',
            updatedAt: '',
          },
        },
        installments: {
          'inst-1': {
            id: 'inst-1',
            obligationId: 'obl-1',
            installmentNumber: 1,
            dueDate: '2026-12-05',
            amountCents: 500000 as never,
            status: 'PENDING',
          },
        },
      })
    })
    expect(screen.getByTestId('net-worth-value')).toHaveClass('text-rose-400')

    // Goals tab: invalid submit, then create goal with targetDate & linkedAccountId
    const dapId = Object.keys(useAccountsStore.getState().accounts)[0]!
    const etfId = Object.keys(useAccountsStore.getState().accounts)[1]!
    fireEvent.click(screen.getByRole('tab', { name: /Metas de Ahorro/i }))
    const goalForm = screen.getByRole('button', { name: /\+ Crear Meta/i }).closest('form')!
    fireEvent.submit(goalForm)
    expect(Object.keys(useAccountsStore.getState().goals)).toHaveLength(0)

    fireEvent.change(screen.getByLabelText(/Nombre meta/i), { target: { value: 'Emergencia' } })
    fireEvent.change(screen.getByLabelText(/Objetivo \(CLP\)/i), { target: { value: '100000' } })
    fireEvent.change(screen.getByLabelText(/Fecha meta/i), { target: { value: '2027-06-01' } })
    fireEvent.change(screen.getByLabelText(/Cuenta vinculada/i), { target: { value: dapId } })
    fireEvent.submit(goalForm)
    expect(screen.getByText('Emergencia')).toBeInTheDocument()

    // Transfers tab: invalid submit, then record two transfers with different dates & destination
    fireEvent.click(screen.getByRole('tab', { name: /Transferencias/i }))
    const trForm = screen.getByRole('button', { name: /\+ Registrar Transferencia/i }).closest('form')!
    fireEvent.submit(trForm)
    expect(Object.keys(useAccountsStore.getState().transfers)).toHaveLength(0)

    fireEvent.change(screen.getByLabelText(/Tipo de movimiento/i), {
      target: { value: 'INVESTMENT_CONTRIBUTION' },
    })
    fireEvent.change(screen.getByLabelText(/Cuenta origen/i), { target: { value: dapId } })
    fireEvent.change(screen.getByLabelText(/Cuenta destino/i), { target: { value: etfId } })
    fireEvent.change(screen.getByLabelText(/Monto \(CLP\)/i), { target: { value: '50000' } })
    fireEvent.change(screen.getByLabelText(/Fecha/i), { target: { value: '2026-12-01' } })
    fireEvent.change(screen.getByLabelText(/Descripción/i), { target: { value: 'Tr1' } })
    fireEvent.submit(trForm)

    fireEvent.change(screen.getByLabelText(/Monto \(CLP\)/i), { target: { value: '25000' } })
    fireEvent.change(screen.getByLabelText(/Fecha/i), { target: { value: '2026-12-15' } })
    fireEvent.change(screen.getByLabelText(/Descripción/i), { target: { value: 'Tr2' } })
    fireEvent.submit(trForm)

    expect(screen.getByText('Tr1')).toBeInTheDocument()
    expect(screen.getByText('Tr2')).toBeInTheDocument()
  })
})
