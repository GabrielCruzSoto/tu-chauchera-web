import React from 'react'
import { render, screen, fireEvent } from '@testing-library/react'
import { describe, it, expect, beforeEach, vi } from 'vitest'
import { ContactSettingsModal } from './ContactSettingsModal'
import { useObligationsStore } from '../store/obligationsSlice'
import { toMoney } from '@/shared/types/money'

describe('ContactSettingsModal', () => {
  beforeEach(() => {
    useObligationsStore.setState({
      obligations: {},
      installments: {},
      categories: {},
      contacts: {},
      isLoaded: true,
    })
  })

  it('registers a new contact and invokes onContactSelected', () => {
    const onClose = vi.fn()
    const onSelect = vi.fn()
    render(<ContactSettingsModal onClose={onClose} onContactSelected={onSelect} />)

    fireEvent.change(screen.getByLabelText(/Nombre completo \/ Alias/i), {
      target: { value: 'Jonathan Pérez' },
    })
    fireEvent.change(screen.getByLabelText(/Relación \/ Referencia/i), {
      target: { value: 'Hermano' },
    })
    fireEvent.change(screen.getByLabelText(/Notas \/ Datos de transferencia/i), {
      target: { value: 'Cuenta RUT' },
    })

    fireEvent.click(screen.getByRole('button', { name: '+ Registrar Persona' }))

    const contacts = Object.values(useObligationsStore.getState().contacts)
    expect(contacts).toHaveLength(1)
    expect(contacts[0]?.name).toBe('Jonathan Pérez')
    expect(contacts[0]?.relationship).toBe('Hermano')
    expect(onSelect).toHaveBeenCalledWith(contacts[0])
  })

  it('blocks exact normalized duplicates and lets user pick existing contact', () => {
    const existing = useObligationsStore.getState().addContact({ name: 'Jonathan Pérez' })
    const onSelect = vi.fn()
    render(<ContactSettingsModal onClose={vi.fn()} onContactSelected={onSelect} />)

    fireEvent.change(screen.getByLabelText(/Nombre completo \/ Alias/i), {
      target: { value: '  jonáthan   perez ' },
    })

    expect(screen.getByText(/Ya existe un registro con el nombre/i)).toBeInTheDocument()

    // Submitting is blocked
    fireEvent.click(screen.getByRole('button', { name: '+ Registrar Persona' }))
    expect(Object.keys(useObligationsStore.getState().contacts)).toHaveLength(1)

    // Clicking "Usar" selects existing
    fireEvent.click(screen.getByRole('button', { name: 'Usar "Jonathan Pérez"' }))
    expect(onSelect).toHaveBeenCalledWith(existing)
  })

  it('warns on near-duplicate typo ("Jonatan" vs "Jonathan") with 1-click reuse', () => {
    const existing = useObligationsStore.getState().addContact({ name: 'Jonathan' })
    const onSelect = vi.fn()
    render(<ContactSettingsModal onClose={vi.fn()} onContactSelected={onSelect} />)

    fireEvent.change(screen.getByLabelText(/Nombre completo \/ Alias/i), {
      target: { value: 'Jonatan' },
    })

    expect(screen.getByText(/Posible duplicado detectado/i)).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Usar "Jonathan"' }))
    expect(onSelect).toHaveBeenCalledWith(existing)
  })

  it('blocks deletion when a contact is linked to active P2P obligations and supports editing canonical name', () => {
    const contact = useObligationsStore.getState().addContact({ name: 'Jonathan' })
    useObligationsStore.setState({
      obligations: {
        'obl-p2p': {
          id: 'obl-p2p',
          type: 'P2P_DEBT',
          categoryId: 'cat-1',
          subcategory: 'Jonathan',
          detail: 'Préstamo',
          totalAmountCents: toMoney(50000),
          totalInstallments: 1,
          currentInstallment: 1,
          installmentAmountCents: toMoney(50000),
          startDate: '2026-01-01',
          dueDay: 10,
          status: 'PENDING',
          p2pMetadata: {
            role: 'DIRECT_LOAN_TAKEN',
            thirdPartyContactId: contact.id,
            thirdPartyName: 'Jonathan',
            productDescription: 'Préstamo',
            baseInstallmentAmountCents: toMoney(50000),
            totalMonthlyChargeCents: toMoney(50000),
          },
          createdAt: '',
          updatedAt: '',
        },
      },
    })

    render(<ContactSettingsModal onClose={vi.fn()} />)

    fireEvent.click(screen.getByRole('button', { name: 'Eliminar' }))
    expect(screen.getByRole('alert')).toHaveTextContent(/No se puede eliminar/i)
    expect(useObligationsStore.getState().contacts[contact.id]).toBeDefined()

    // Edit propagates canonical name
    fireEvent.click(screen.getByRole('button', { name: 'Editar' }))
    fireEvent.change(screen.getByLabelText(/Nombre completo \/ Alias/i), {
      target: { value: 'Jonathan Soto' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Guardar Cambios' }))

    expect(useObligationsStore.getState().obligations['obl-p2p']?.subcategory).toBe('Jonathan Soto')
    expect(useObligationsStore.getState().obligations['obl-p2p']?.p2pMetadata?.thirdPartyName).toBe(
      'Jonathan Soto',
    )
  })

  it('imports legacy unregistered names from existing P2P obligations', () => {
    useObligationsStore.setState({
      obligations: {
        'obl-legacy': {
          id: 'obl-legacy',
          type: 'P2P_DEBT',
          categoryId: 'cat-1',
          subcategory: 'Camila Rojas',
          detail: 'Préstamo',
          totalAmountCents: toMoney(80000),
          totalInstallments: 1,
          currentInstallment: 1,
          installmentAmountCents: toMoney(80000),
          startDate: '2026-01-01',
          dueDay: 10,
          status: 'PENDING',
          p2pMetadata: {
            role: 'DIRECT_LOAN_TAKEN',
            thirdPartyName: 'Camila Rojas',
            productDescription: 'Préstamo',
            baseInstallmentAmountCents: toMoney(80000),
            totalMonthlyChargeCents: toMoney(80000),
          },
          createdAt: '',
          updatedAt: '',
        },
      },
    })

    render(<ContactSettingsModal onClose={vi.fn()} />)

    fireEvent.click(screen.getByRole('button', { name: /Importar y vincular \(1\)/i }))
    const contacts = Object.values(useObligationsStore.getState().contacts)
    expect(contacts).toHaveLength(1)
    expect(contacts[0]?.name).toBe('Camila Rojas')
    expect(
      useObligationsStore.getState().obligations['obl-legacy']?.p2pMetadata?.thirdPartyContactId,
    ).toBe(contacts[0]?.id)
  })

  it('closes on Escape key and ignores other keys', () => {
    const onClose = vi.fn()
    render(<ContactSettingsModal onClose={onClose} />)

    fireEvent.keyDown(window, { key: 'a' })
    expect(onClose).not.toHaveBeenCalled()

    fireEvent.keyDown(window, { key: 'Escape' })
    expect(onClose).toHaveBeenCalledTimes(1)
  })

  it('sorts contacts alphabetically, adds without callback, validates empty name, and dismisses banners', () => {
    useObligationsStore.getState().addContact({ name: 'Zacarías' })
    useObligationsStore.getState().addContact({ name: 'Ana', relationship: 'Amiga', notes: 'Banco Chile' })

    render(<ContactSettingsModal onClose={vi.fn()} />)

    // Empty name validation error & dismiss
    fireEvent.click(screen.getByRole('button', { name: '+ Registrar Persona' }))
    expect(screen.getByRole('alert')).toHaveTextContent(/no puede estar vacío/i)
    fireEvent.click(screen.getByRole('button', { name: 'Cerrar mensaje de error' }))
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()

    // Register without onContactSelected -> shows success status & dismiss
    fireEvent.change(screen.getByLabelText(/Nombre completo \/ Alias/i), {
      target: { value: 'Bruno' },
    })
    fireEvent.click(screen.getByRole('button', { name: '+ Registrar Persona' }))
    expect(screen.getByRole('status')).toHaveTextContent(/agregado correctamente/i)
    fireEvent.click(screen.getByRole('button', { name: 'Cerrar mensaje de confirmación' }))
    expect(screen.queryByText(/agregado correctamente/i)).not.toBeInTheDocument()

    // Similar contact click without onContactSelected enters edit mode and shows relationship
    fireEvent.change(screen.getByLabelText(/Nombre completo \/ Alias/i), {
      target: { value: 'Anna' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Usar "Ana"' }))
    expect(screen.getByText('Editar Persona / Acreedor')).toBeInTheDocument()
  })

  it('deletes an unused contact including while editing it, and handles legacy import returning empty', () => {
    const c1 = useObligationsStore.getState().addContact({ name: 'Camila', relationship: 'Amiga' })
    const c2 = useObligationsStore.getState().addContact({ name: 'Diego' })

    const onSelect = vi.fn()
    render(<ContactSettingsModal onClose={vi.fn()} onContactSelected={onSelect} />)

    // Select button when onContactSelected is provided
    fireEvent.click(screen.getAllByRole('button', { name: 'Seleccionar' })[0]!)
    expect(onSelect).toHaveBeenCalledWith(c1)

    // Similar contact with relationship shown
    fireEvent.change(screen.getByLabelText(/Nombre completo \/ Alias/i), {
      target: { value: 'Camil' },
    })
    expect(screen.getByText(/Camila \(Amiga\)/)).toBeInTheDocument()

    // Edit c2 then delete c2 -> resets edit form
    fireEvent.click(screen.getAllByRole('button', { name: 'Editar' })[1]!)
    expect(screen.getByText('Editar Persona / Acreedor')).toBeInTheDocument()
    fireEvent.click(screen.getAllByRole('button', { name: 'Eliminar' })[1]!)
    expect(useObligationsStore.getState().contacts[c2.id]).toBeUndefined()
    expect(screen.getByText('Nueva Persona / Acreedor')).toBeInTheDocument()

    // Delete c1 while NOT editing
    fireEvent.click(screen.getByRole('button', { name: 'Eliminar' }))
    expect(useObligationsStore.getState().contacts[c1.id]).toBeUndefined()
  })

  it('shows linked message when importLegacyContacts returns empty array', () => {
    const spy = vi.spyOn(useObligationsStore.getState(), 'importLegacyContacts').mockReturnValue([])
    useObligationsStore.setState({
      obligations: {
        'obl-legacy': {
          id: 'obl-legacy',
          type: 'P2P_DEBT',
          categoryId: 'cat-1',
          subcategory: 'Pedro',
          detail: 'Préstamo',
          totalAmountCents: toMoney(10000),
          totalInstallments: 1,
          currentInstallment: 1,
          installmentAmountCents: toMoney(10000),
          startDate: '2026-01-01',
          dueDay: 10,
          status: 'PENDING',
          p2pMetadata: {
            role: 'DIRECT_LOAN_TAKEN',
            thirdPartyName: 'Pedro',
            productDescription: 'Préstamo',
            baseInstallmentAmountCents: toMoney(10000),
            totalMonthlyChargeCents: toMoney(10000),
          },
          createdAt: '',
          updatedAt: '',
        },
      },
    })

    render(<ContactSettingsModal onClose={vi.fn()} />)
    fireEvent.click(screen.getByRole('button', { name: /Importar y vincular \(1\)/i }))
    expect(screen.getByRole('status')).toHaveTextContent(
      /Se vincularon tus obligaciones previas con los registros existentes/i,
    )
    spy.mockRestore()
  })
})
