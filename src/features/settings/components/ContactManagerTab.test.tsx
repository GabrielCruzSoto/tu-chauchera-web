import { describe, it, expect, beforeEach } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import { ContactManagerTab } from './ContactManagerTab'
import { useObligationsStore } from '@/features/obligations/store/obligationsSlice'
import { toMoney } from '@/shared/types/money'

describe('ContactManagerTab', () => {
  beforeEach(() => {
    useObligationsStore.setState({
      obligations: {},
      installments: {},
      categories: {},
      contacts: {},
      isLoaded: true,
    })
  })

  it('creates, detects similar names, edits, and deletes contacts', () => {
    render(<ContactManagerTab />)

    expect(screen.getByText('No hay personas ni acreedores registrados aún.')).toBeInTheDocument()

    // Create Jonathan
    fireEvent.change(screen.getByLabelText(/Nombre completo \/ Alias/i), {
      target: { value: 'Jonathan' },
    })
    fireEvent.change(screen.getByLabelText(/Relación \/ Referencia/i), {
      target: { value: 'Amigo' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Agregar' }))

    expect(screen.getByText(/registrada exitosamente/i)).toBeInTheDocument()
    expect(screen.getByText('Jonathan')).toBeInTheDocument()
    expect(screen.getByText('Amigo')).toBeInTheDocument()

    // Typing near-duplicate shows warning
    fireEvent.change(screen.getByLabelText(/Nombre completo \/ Alias/i), {
      target: { value: 'Jonatan' },
    })
    expect(screen.getByText(/Posible duplicado detectado/i)).toBeInTheDocument()

    // Click "Usar" to edit existing
    fireEvent.click(screen.getByRole('button', { name: 'Usar "Jonathan"' }))
    expect(screen.getByRole('button', { name: 'Guardar' })).toBeInTheDocument()

    fireEvent.change(screen.getByLabelText(/Nombre completo \/ Alias/i), {
      target: { value: 'Jonathan Pérez' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Guardar' }))
    expect(screen.getByText('Jonathan Pérez')).toBeInTheDocument()

    // Delete unused contact
    fireEvent.click(screen.getByRole('button', { name: 'Eliminar' }))
    expect(screen.getByText('No hay personas ni acreedores registrados aún.')).toBeInTheDocument()
  })

  it('validates empty name, exact duplicate, notes, and dismisses alerts', () => {
    render(<ContactManagerTab />)

    // Empty name
    fireEvent.click(screen.getByRole('button', { name: 'Agregar' }))
    expect(screen.getByRole('alert')).toHaveTextContent(/no puede estar vacío/i)
    fireEvent.click(screen.getByRole('button', { name: /cerrar mensaje de error/i }))
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()

    // Add with notes
    fireEvent.change(screen.getByLabelText(/Nombre completo \/ Alias/i), {
      target: { value: 'Camila' },
    })
    fireEvent.change(screen.getByLabelText(/Notas \/ Datos de transferencia/i), {
      target: { value: 'Cuenta RUT 1234' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Agregar' }))
    expect(screen.getByText('Cuenta RUT 1234')).toBeInTheDocument()

    // Dismiss success message
    fireEvent.click(screen.getByRole('button', { name: /cerrar mensaje de confirmación/i }))
    expect(screen.queryByRole('status')).not.toBeInTheDocument()

    // Exact duplicate
    fireEvent.change(screen.getByLabelText(/Nombre completo \/ Alias/i), {
      target: { value: 'camila' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Agregar' }))
    expect(screen.getAllByRole('alert').length).toBeGreaterThanOrEqual(1)

    // Click edit button directly then delete while editing
    const row = screen.getByTestId(
      `contact-row-${Object.keys(useObligationsStore.getState().contacts)[0]}`,
    )
    fireEvent.click(row.querySelector('button:first-child')!)
    fireEvent.click(row.querySelector('button:last-child')!)
    expect(screen.getByText(/eliminado exitosamente/i)).toBeInTheDocument()
  })

  it('blocks deletion when contact is used and imports legacy contacts', () => {
    useObligationsStore.setState({
      contacts: {
        'ct-1': {
          id: 'ct-1',
          name: 'Pedro',
          createdAt: '2026-01-01T00:00:00.000Z',
          updatedAt: '2026-01-01T00:00:00.000Z',
        },
      },
      obligations: {
        'ob-p2p': {
          id: 'ob-p2p',
          categoryId: 'cat-1',
          subcategory: 'Préstamo',
          detail: 'P2P',
          type: 'P2P_DEBT',
          p2pMetadata: {
            role: 'DIRECT_LOAN_TAKEN',
            thirdPartyContactId: 'ct-1',
            thirdPartyName: 'Pedro',
            productDescription: 'Préstamo efectivo',
            baseInstallmentAmountCents: toMoney(100000),
            totalMonthlyChargeCents: toMoney(100000),
          },
          totalAmountCents: toMoney(100000),
          totalInstallments: 1,
          currentInstallment: 1,
          installmentAmountCents: toMoney(100000),
          startDate: '2026-01-01',
          dueDay: 10,
          status: 'PENDING',
          createdAt: '2026-01-01T00:00:00.000Z',
          updatedAt: '2026-01-01T00:00:00.000Z',
        },
        'ob-legacy': {
          id: 'ob-legacy',
          categoryId: 'cat-1',
          subcategory: 'Préstamo',
          detail: 'Legacy',
          type: 'P2P_DEBT',
          p2pMetadata: {
            role: 'DIRECT_LOAN_GIVEN',
            thirdPartyName: 'Diego Legacy',
            productDescription: 'Préstamo legacy',
            baseInstallmentAmountCents: toMoney(50000),
            totalMonthlyChargeCents: toMoney(50000),
          },
          totalAmountCents: toMoney(50000),
          totalInstallments: 1,
          currentInstallment: 1,
          installmentAmountCents: toMoney(50000),
          startDate: '2026-01-01',
          dueDay: 15,
          status: 'PENDING',
          createdAt: '2026-01-01T00:00:00.000Z',
          updatedAt: '2026-01-01T00:00:00.000Z',
        },
      },
    })

    render(<ContactManagerTab />)

    // Block deletion
    const pedroRow = screen.getByTestId('contact-row-ct-1')
    fireEvent.click(pedroRow.querySelector('button:last-child')!)
    expect(screen.getByRole('alert')).toHaveTextContent(/no se puede eliminar/i)

    // Import legacy
    fireEvent.click(screen.getByRole('button', { name: /Importar y vincular/i }))
    expect(screen.getByText(/se importaron y vincularon/i)).toBeInTheDocument()
    expect(screen.getByText('Diego Legacy')).toBeInTheDocument()
  })
})
