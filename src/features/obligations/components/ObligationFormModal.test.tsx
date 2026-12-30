import React from 'react'
import { render, screen, fireEvent, act } from '@testing-library/react'
import { describe, it, expect, beforeEach, vi } from 'vitest'
import { ObligationFormModal } from './ObligationFormModal'
import { useObligationsStore } from '../store/obligationsSlice'
import { toMoney } from '@/shared/types/money'
import type { Obligation } from '@/shared/types/domain'

describe('ObligationFormModal Integration', () => {
  beforeEach(() => {
    useObligationsStore.setState({
      obligations: {},
      installments: {},
      categories: {
        'cat-bancos': {
          id: 'cat-bancos',
          name: 'Bancos & Créditos',
          color: 'emerald',
          createdAt: '',
          updatedAt: '',
        },
      },
      contacts: {},
      isLoaded: true,
    })
  })

  it('allows quick creation of category and selects it without resetting form', () => {
    const onClose = vi.fn()
    render(<ObligationFormModal onClose={onClose} />)

    // Partially fill out the form in DEBT mode (default)
    const subcategoryInput = screen.getByPlaceholderText(/Banco Estado/i)
    fireEvent.change(subcategoryInput, { target: { value: 'Seguro Dental Colectivo' } })

    const totalAmountInput = screen.getByPlaceholderText('Ej. 12000000')
    fireEvent.change(totalAmountInput, { target: { value: '360000' } })

    // Open category creation via dropdown option
    const select = screen.getByRole('combobox', { name: 'Categoría' })
    fireEvent.change(select, { target: { value: '__NEW_CATEGORY__' } })

    // Category modal should be visible
    expect(screen.getByText('Configuración de Categorías')).toBeInTheDocument()

    // Fill in new category
    const catNameInput = screen.getByPlaceholderText(/Nombre de categoría/i)
    fireEvent.change(catNameInput, { target: { value: 'Salud & Dental' } })

    const roseColor = screen.getByTitle('Rosa')
    fireEvent.click(roseColor)

    const addCatBtn = screen.getByRole('button', { name: '+ Agregar Categoría' })
    fireEvent.click(addCatBtn)

    // Check modal closed and category is selected in the form
    expect(screen.queryByText('Configuración de Categorías')).not.toBeInTheDocument()

    // Verify subcategory input is preserved
    expect(subcategoryInput).toHaveValue('Seguro Dental Colectivo')
    expect(totalAmountInput).toHaveValue(360000)

    // Submit obligation form
    const submitBtn = screen.getByRole('button', { name: 'Guardar Obligación' })
    fireEvent.click(submitBtn)

    const state = useObligationsStore.getState()
    const addedObl = Object.values(state.obligations)[0]
    expect(addedObl).toBeDefined()
    expect(addedObl?.type).toBe('DEBT')
    expect(addedObl?.subcategory).toBe('Seguro Dental Colectivo')

    // Category id belongs to the newly added category
    const newCategory = Object.values(state.categories).find(c => c.name === 'Salud & Dental')
    expect(addedObl?.categoryId).toBe(newCategory?.id)
    expect(onClose).toHaveBeenCalled()
  })

  it('creates a Recurring Expense in EXPENSE tab', () => {
    const onClose = vi.fn()
    render(<ObligationFormModal onClose={onClose} />)

    // Select category first (since default is empty)
    const select = screen.getByRole('combobox', { name: 'Categoría' })
    fireEvent.change(select, { target: { value: 'cat-bancos' } })

    // Click Gasto Recurrente tab
    const expenseTab = screen.getByRole('button', { name: /Gasto Recurrente/i })
    fireEvent.click(expenseTab)

    const providerInput = screen.getByPlaceholderText(/Enel, VTR, Netflix/i)
    fireEvent.change(providerInput, { target: { value: 'VTR Internet Fibra' } })

    const monthlyAmountInput = screen.getByPlaceholderText('Ej. 29990')
    fireEvent.change(monthlyAmountInput, { target: { value: '29990' } })

    const submitBtn = screen.getByRole('button', { name: 'Guardar Obligación' })
    fireEvent.click(submitBtn)

    const state = useObligationsStore.getState()
    const addedObl = Object.values(state.obligations)[0]
    expect(addedObl).toBeDefined()
    expect(addedObl?.type).toBe('EXPENSE')
    expect(addedObl?.subcategory).toBe('VTR Internet Fibra')
    expect(addedObl?.installmentAmountCents).toBe(29990)
    expect(addedObl?.isRecurringIndefinite).toBe(true)
    expect(onClose).toHaveBeenCalled()
  })

  it('creates a P2P Debt with card surcharge calculation by registering a contact from the dropdown', () => {
    const onClose = vi.fn()
    render(<ObligationFormModal onClose={onClose} />)

    // Click Entre Personas tab
    const p2pTab = screen.getByRole('button', { name: /Entre Personas/i })
    fireEvent.click(p2pTab)

    // Fill Card Issuer, Product, Base installment first to verify state survives contact creation
    const cardInput = screen.getByPlaceholderText(/CMR Falabella, Santander/i)
    fireEvent.change(cardInput, { target: { value: 'CMR Falabella' } })

    const prodInput = screen.getByPlaceholderText(/Smart TV Samsung/i)
    fireEvent.change(prodInput, { target: { value: 'PlayStation 5' } })

    const amountInput = screen.getByPlaceholderText(/209998|45000/i)
    fireEvent.change(amountInput, { target: { value: '50000' } })

    // Open ContactSettingsModal via dropdown __NEW_CONTACT__ option
    const personSelect = screen.getByLabelText('¿Quién te debe?')
    fireEvent.change(personSelect, { target: { value: '__NEW_CONTACT__' } })

    expect(screen.getByText('Registro de Personas y Acreedores')).toBeInTheDocument()
    fireEvent.change(screen.getByLabelText(/Nombre completo \/ Alias/i), {
      target: { value: 'Carlos Soto' },
    })
    fireEvent.click(screen.getByRole('button', { name: '+ Registrar Persona' }))

    expect(screen.queryByText('Registro de Personas y Acreedores')).not.toBeInTheDocument()
    expect(cardInput).toHaveValue('CMR Falabella')
    expect(prodInput).toHaveValue('PlayStation 5')

    // Check maintenance fee
    const maintenanceCheckbox = screen.getByLabelText(/Traspasar Mantención/i)
    fireEvent.click(maintenanceCheckbox)

    const submitBtn = screen.getByRole('button', { name: 'Guardar Obligación' })
    fireEvent.click(submitBtn)

    const state = useObligationsStore.getState()
    const addedObl = Object.values(state.obligations)[0]
    const contact = Object.values(state.contacts).find(c => c.name === 'Carlos Soto')
    expect(contact).toBeDefined()
    expect(addedObl).toBeDefined()
    expect(addedObl?.type).toBe('P2P_DEBT')
    expect(addedObl?.subcategory).toBe('Carlos Soto')
    expect(addedObl?.p2pMetadata?.thirdPartyContactId).toBe(contact?.id)
    expect(addedObl?.p2pMetadata?.thirdPartyName).toBe('Carlos Soto')
    expect(addedObl?.p2pMetadata?.cardIssuer).toBe('CMR Falabella')
    // Base 50000 + maintenance 3500 = 53500
    expect(addedObl?.installmentAmountCents).toBe(53500)
    expect(onClose).toHaveBeenCalled()
  })

  it('populates and updates an existing obligation when obligationToEdit is provided', () => {
    const onClose = vi.fn()
    const existingObl = {
      id: 'obl-to-edit',
      type: 'DEBT' as const,
      categoryId: 'cat-bancos',
      subcategory: 'Banco Chile Crédito',
      detail: 'Cuota original',
      totalAmountCents: toMoney(1200000),
      totalInstallments: 12,
      currentInstallment: 1,
      installmentAmountCents: toMoney(100000),
      startDate: '2024-01-10',
      dueDay: 10,
      status: 'PENDING' as const,
      createdAt: '',
      updatedAt: '',
    }

    useObligationsStore.setState({
      obligations: { [existingObl.id]: existingObl },
      installments: {},
      categories: {
        'cat-bancos': {
          id: 'cat-bancos',
          name: 'Bancos & Créditos',
          color: 'emerald',
          createdAt: '',
          updatedAt: '',
        },
      },
      contacts: {},
      isLoaded: true,
    })

    render(<ObligationFormModal obligationToEdit={existingObl} onClose={onClose} />)

    expect(screen.getByText('Editar Obligación Financiera')).toBeInTheDocument()

    const subcategoryInput = screen.getByDisplayValue('Banco Chile Crédito')
    fireEvent.change(subcategoryInput, { target: { value: 'Banco Chile Crédito Modificado' } })

    const saveChangesBtn = screen.getByRole('button', { name: 'Guardar Cambios' })
    fireEvent.click(saveChangesBtn)

    const state = useObligationsStore.getState()
    expect(state.obligations['obl-to-edit']?.subcategory).toBe('Banco Chile Crédito Modificado')
    expect(onClose).toHaveBeenCalled()
  })

  it("automatically creates/selects 'Deudas con terceros' category when switching to Entre Personas tab", () => {
    const onClose = vi.fn()
    render(<ObligationFormModal onClose={onClose} />)

    // Initially in DEBT mode, category is unselected ("")
    const select = screen.getByRole('combobox', { name: 'Categoría' })
    expect(select).toHaveValue('')

    // Click Entre Personas tab
    const p2pTab = screen.getByRole('button', { name: /Entre Personas/i })
    fireEvent.click(p2pTab)

    // Category should now be automatically set to "Deudas con terceros"
    const state = useObligationsStore.getState()
    const tercerosCat = Object.values(state.categories).find(c =>
      c.name.toLowerCase().includes('deudas con terceros'),
    )
    expect(tercerosCat).toBeDefined()
    expect(select).toHaveValue(tercerosCat?.id)
  })

  it('pre-populates form when obligationToClone is provided and creates a new obligation', () => {
    const onClose = vi.fn()
    const existingObl: Obligation = {
      id: 'obl-to-clone',
      categoryId: 'cat-bancos',
      subcategory: 'Crédito Scotiabank',
      detail: 'Cuota 10',
      totalAmountCents: toMoney(1200000),
      totalInstallments: 12,
      currentInstallment: 4,
      installmentAmountCents: toMoney(100000),
      startDate: '2024-03-01',
      dueDay: 5,
      status: 'PENDING',
      type: 'DEBT',
      createdAt: '',
      updatedAt: '',
    }

    render(<ObligationFormModal obligationToClone={existingObl} onClose={onClose} />)

    expect(screen.getByText('Clonar Obligación Financiera')).toBeInTheDocument()
    expect(screen.getByDisplayValue('Crédito Scotiabank (Copia)')).toBeInTheDocument()

    const cloneSubmitBtn = screen.getByRole('button', { name: 'Clonar y Crear Obligación' })
    fireEvent.click(cloneSubmitBtn)

    const state = useObligationsStore.getState()
    const clonedObl = Object.values(state.obligations).find(
      o => o.subcategory === 'Crédito Scotiabank (Copia)',
    )
    expect(clonedObl).toBeDefined()
    expect(clonedObl?.id).not.toBe('obl-to-clone')
    expect(clonedObl?.installmentAmountCents).toBe(toMoney(100000))
    expect(onClose).toHaveBeenCalled()
  })

  it('creates a momentary / one-off expense when selecting Momentáneo mode', () => {
    const onClose = vi.fn()
    render(<ObligationFormModal onClose={onClose} />)

    // Select category first
    const select = screen.getByRole('combobox', { name: 'Categoría' })
    fireEvent.change(select, { target: { value: 'cat-bancos' } })

    // Click Gasto Recurrente & Puntual tab
    const expenseTab = screen.getByRole('button', { name: /Gasto Recurrente/i })
    fireEvent.click(expenseTab)

    // Select Momentáneo / Puntual cadence
    const momentaryBtn = screen.getByRole('button', { name: /Momentáneo \/ Puntual/i })
    fireEvent.click(momentaryBtn)

    const providerInput = screen.getByPlaceholderText(/Enel, VTR, Netflix/i)
    fireEvent.change(providerInput, { target: { value: 'ENEL - 3439789-9' } })

    const detailInput = screen.getByPlaceholderText(/Luz periodo agosto pendiente de pago/i)
    fireEvent.change(detailInput, { target: { value: 'LUZ - PERIODO AGOSTO' } })

    const amountInput = screen.getByPlaceholderText('Ej. 29990')
    fireEvent.change(amountInput, { target: { value: '199861' } })

    const submitBtn = screen.getByRole('button', { name: 'Guardar Obligación' })
    fireEvent.click(submitBtn)

    const state = useObligationsStore.getState()
    const addedObl = Object.values(state.obligations).find(
      o => o.subcategory === 'ENEL - 3439789-9',
    )
    expect(addedObl).toBeDefined()
    expect(addedObl?.type).toBe('EXPENSE')
    expect(addedObl?.totalInstallments).toBe(1)
    expect(addedObl?.isRecurringIndefinite).toBe(false)
    expect(addedObl?.installmentAmountCents).toBe(199861)
    expect(addedObl?.totalAmountCents).toBe(199861)
    expect(onClose).toHaveBeenCalled()
  })

  it('blocks submission if category is not selected', () => {
    const onClose = vi.fn()
    render(<ObligationFormModal onClose={onClose} />)

    const subcategoryInput = screen.getByPlaceholderText(/Banco Estado/i)
    fireEvent.change(subcategoryInput, { target: { value: 'Préstamo Personal' } })

    const totalAmountInput = screen.getByPlaceholderText('Ej. 12000000')
    fireEvent.change(totalAmountInput, { target: { value: '500000' } })

    const submitBtn = screen.getByRole('button', { name: 'Guardar Obligación' })
    fireEvent.click(submitBtn)

    // Obligation store should remain empty because categoryId was ""
    const state = useObligationsStore.getState()
    expect(Object.keys(state.obligations)).toHaveLength(0)
    expect(onClose).not.toHaveBeenCalled()
  })

  it('creates a DIRECT_LOAN_TAKEN ("Me prestaron dinero") payable obligation with "¿A quién le debes?" select and no card surcharges', () => {
    const contact = useObligationsStore.getState().addContact({
      name: 'María González',
      relationship: 'Tía',
    })
    const onClose = vi.fn()
    render(<ObligationFormModal onClose={onClose} />)

    fireEvent.click(screen.getByRole('button', { name: /Entre Personas/i }))
    fireEvent.click(screen.getByRole('button', { name: /Me prestaron dinero/i }))

    expect(screen.getByLabelText('¿A quién le debes?')).toBeInTheDocument()
    expect(screen.queryByText(/Traspaso de Costos de Tarjeta/i)).not.toBeInTheDocument()
    expect(screen.getByText(/Proyección de Deuda \(A quién le debo\)/i)).toBeInTheDocument()

    fireEvent.change(screen.getByLabelText('¿A quién le debes?'), {
      target: { value: contact.id },
    })
    fireEvent.change(screen.getByLabelText(/Medio \/ Cuenta/i), {
      target: { value: 'Transferencia Cuenta RUT' },
    })
    fireEvent.change(screen.getByLabelText(/Motivo \/ Concepto del préstamo/i), {
      target: { value: 'Arreglo del auto' },
    })
    fireEvent.change(screen.getByLabelText(/Monto Total del Préstamo/i), {
      target: { value: '600000' },
    })
    fireEvent.change(screen.getByLabelText(/Total Cuotas/i), {
      target: { value: '6' },
    })

    fireEvent.click(screen.getByRole('button', { name: 'Guardar Obligación' }))

    const state = useObligationsStore.getState()
    const addedObl = Object.values(state.obligations)[0]
    expect(addedObl).toBeDefined()
    expect(addedObl?.type).toBe('P2P_DEBT')
    expect(addedObl?.subcategory).toBe('María González')
    expect(addedObl?.p2pMetadata?.role).toBe('DIRECT_LOAN_TAKEN')
    expect(addedObl?.p2pMetadata?.thirdPartyContactId).toBe(contact.id)
    expect(addedObl?.p2pMetadata?.thirdPartyName).toBe('María González')
    expect(addedObl?.p2pMetadata?.cardIssuer).toBe('Transferencia Cuenta RUT')
    expect(addedObl?.p2pMetadata?.productDescription).toBe('Arreglo del auto')
    expect(addedObl?.installmentAmountCents).toBe(100000)
    expect(onClose).toHaveBeenCalled()
  })

  it('creates a USED_THEIR_CARD payable obligation with card fields and no surcharge section', () => {
    const contact = useObligationsStore.getState().addContact({ name: 'Pedro Díaz' })
    const onClose = vi.fn()
    render(<ObligationFormModal onClose={onClose} />)

    fireEvent.click(screen.getByRole('button', { name: /Entre Personas/i }))
    fireEvent.click(screen.getByRole('button', { name: /Usé tarjeta ajena/i }))

    expect(screen.getByLabelText('¿A quién le debes?')).toBeInTheDocument()
    expect(screen.getByLabelText('Tarjeta de origen del titular')).toBeInTheDocument()
    expect(screen.queryByText(/Traspaso de Costos de Tarjeta/i)).not.toBeInTheDocument()

    fireEvent.change(screen.getByLabelText('¿A quién le debes?'), {
      target: { value: contact.id },
    })
    fireEvent.change(screen.getByLabelText('Tarjeta de origen del titular'), {
      target: { value: 'Visa Santander' },
    })
    fireEvent.change(screen.getByLabelText(/Producto \/ Descripción de la compra/i), {
      target: { value: 'Notebook' },
    })
    fireEvent.change(screen.getByLabelText(/Monto Total Producto \/ Compra/i), {
      target: { value: '900000' },
    })
    fireEvent.change(screen.getByLabelText(/Total Cuotas/i), {
      target: { value: '3' },
    })

    fireEvent.click(screen.getByRole('button', { name: 'Guardar Obligación' }))

    const state = useObligationsStore.getState()
    const addedObl = Object.values(state.obligations)[0]
    expect(addedObl?.type).toBe('P2P_DEBT')
    expect(addedObl?.p2pMetadata?.role).toBe('USED_THEIR_CARD')
    expect(addedObl?.p2pMetadata?.thirdPartyContactId).toBe(contact.id)
    expect(addedObl?.p2pMetadata?.thirdPartyName).toBe('Pedro Díaz')
    expect(addedObl?.p2pMetadata?.cardIssuer).toBe('Visa Santander')
    expect(addedObl?.installmentAmountCents).toBe(300000)
    expect(onClose).toHaveBeenCalled()
  })

  it('creates a DIRECT_LOAN_GIVEN receivable obligation without card surcharges', () => {
    const contact = useObligationsStore.getState().addContact({ name: 'Ana Morales' })
    const onClose = vi.fn()
    render(<ObligationFormModal onClose={onClose} />)

    fireEvent.click(screen.getByRole('button', { name: /Entre Personas/i }))
    fireEvent.click(screen.getByRole('button', { name: /Presté dinero/i }))

    expect(screen.getByLabelText('¿Quién te debe?')).toBeInTheDocument()
    expect(screen.queryByText(/Traspaso de Costos de Tarjeta/i)).not.toBeInTheDocument()

    fireEvent.change(screen.getByLabelText('¿Quién te debe?'), {
      target: { value: contact.id },
    })
    fireEvent.change(screen.getByLabelText(/Motivo \/ Concepto del préstamo/i), {
      target: { value: 'Ayuda arriendo' },
    })
    fireEvent.change(screen.getByLabelText(/Monto Total del Préstamo/i), {
      target: { value: '200000' },
    })
    fireEvent.change(screen.getByLabelText(/Total Cuotas/i), {
      target: { value: '2' },
    })

    fireEvent.click(screen.getByRole('button', { name: 'Guardar Obligación' }))

    const state = useObligationsStore.getState()
    const addedObl = Object.values(state.obligations)[0]
    expect(addedObl?.type).toBe('P2P_DEBT')
    expect(addedObl?.p2pMetadata?.role).toBe('DIRECT_LOAN_GIVEN')
    expect(addedObl?.p2pMetadata?.thirdPartyContactId).toBe(contact.id)
    expect(addedObl?.p2pMetadata?.thirdPartyName).toBe('Ana Morales')
    expect(addedObl?.installmentAmountCents).toBe(100000)
    expect(onClose).toHaveBeenCalled()
  })

  it('edits an existing linked and legacy DIRECT_LOAN_TAKEN obligation preserving state', () => {
    const contactA = useObligationsStore.getState().addContact({ name: 'Luis Rojas' })
    const contactB = useObligationsStore.getState().addContact({ name: 'Luis Rojas (Primo)' })
    const onClose = vi.fn()
    const existingLoan: Obligation = {
      id: 'p2p-loan-edit',
      type: 'P2P_DEBT',
      categoryId: 'cat-bancos',
      subcategory: 'Luis Rojas',
      detail: 'Préstamo mudanza',
      totalAmountCents: toMoney(300000),
      totalInstallments: 3,
      currentInstallment: 1,
      installmentAmountCents: toMoney(100000),
      startDate: '2026-01-10',
      dueDay: 10,
      status: 'PENDING',
      p2pMetadata: {
        role: 'DIRECT_LOAN_TAKEN',
        thirdPartyContactId: contactA.id,
        thirdPartyName: 'Luis Rojas',
        cardIssuer: 'Efectivo',
        productDescription: 'Préstamo mudanza',
        baseInstallmentAmountCents: toMoney(100000),
        totalMonthlyChargeCents: toMoney(100000),
      },
      createdAt: '',
      updatedAt: '',
    }

    useObligationsStore.setState({
      obligations: { [existingLoan.id]: existingLoan },
    })

    const { unmount } = render(
      <ObligationFormModal obligationToEdit={existingLoan} onClose={onClose} />,
    )

    expect(screen.getByRole('button', { name: /Me prestaron dinero/i })).toHaveAttribute(
      'aria-pressed',
      'true',
    )
    expect(screen.getByLabelText('¿A quién le debes?')).toHaveValue(contactA.id)

    fireEvent.change(screen.getByLabelText('¿A quién le debes?'), {
      target: { value: contactB.id },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Guardar Cambios' }))

    const updated = useObligationsStore.getState().obligations['p2p-loan-edit']
    expect(updated?.subcategory).toBe('Luis Rojas (Primo)')
    expect(updated?.p2pMetadata?.role).toBe('DIRECT_LOAN_TAKEN')
    expect(updated?.p2pMetadata?.thirdPartyContactId).toBe(contactB.id)
    expect(updated?.p2pMetadata?.thirdPartyName).toBe('Luis Rojas (Primo)')
    expect(onClose).toHaveBeenCalledTimes(1)
    unmount()

    // Legacy unlinked obligation displays "(sin registrar)" option and preserves its name
    const legacyLoan: Obligation = {
      ...existingLoan,
      id: 'p2p-legacy',
      subcategory: 'Tío Jorge',
      p2pMetadata: {
        ...existingLoan.p2pMetadata!,
        thirdPartyContactId: undefined,
        thirdPartyName: 'Tío Jorge',
      },
    }
    useObligationsStore.setState(prev => ({
      obligations: { ...prev.obligations, [legacyLoan.id]: legacyLoan },
    }))
    render(<ObligationFormModal obligationToEdit={legacyLoan} onClose={onClose} />)
    expect(screen.getByLabelText('¿A quién le debes?')).toHaveValue('__LEGACY__')
    expect(screen.getByRole('option', { name: 'Tío Jorge (sin registrar)' })).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Guardar Cambios' }))
    expect(useObligationsStore.getState().obligations['p2p-legacy']?.p2pMetadata?.thirdPartyName).toBe(
      'Tío Jorge',
    )
  })

  it('creates a DIRECT_LOAN_TAKEN with principal + interest and variable installments (500k + 300k = 800k in 250k, 250k, 300k)', () => {
    const contact = useObligationsStore.getState().addContact({ name: 'Jonathan' })
    const onClose = vi.fn()
    render(<ObligationFormModal onClose={onClose} />)

    fireEvent.click(screen.getByRole('button', { name: /Entre Personas/i }))
    fireEvent.click(screen.getByRole('button', { name: /Me prestaron dinero/i }))

    fireEvent.change(screen.getByLabelText('¿A quién le debes?'), {
      target: { value: contact.id },
    })
    fireEvent.change(screen.getByLabelText(/Motivo \/ Concepto del préstamo/i), {
      target: { value: 'Préstamo personal con interés' },
    })
    fireEvent.change(screen.getByLabelText(/Capital \/ Monto Prestado/i), {
      target: { value: '500000' },
    })
    fireEvent.change(screen.getByLabelText(/Intereses Acordados/i), {
      target: { value: '300000' },
    })

    // Auto-calculated total = 800.000
    expect(screen.getByLabelText(/Monto Total del Préstamo/i)).toHaveValue(800000)

    fireEvent.change(screen.getByLabelText(/Total Cuotas/i), {
      target: { value: '3' },
    })

    fireEvent.click(screen.getByRole('button', { name: /Cuotas Variables/i }))

    fireEvent.change(screen.getByLabelText('Cuota #1'), { target: { value: '250000' } })
    fireEvent.change(screen.getByLabelText('Cuota #2'), { target: { value: '250000' } })

    // Rebalance last installment to match 800.000
    fireEvent.click(screen.getByRole('button', { name: 'Ajustar última cuota' }))
    expect(screen.getByLabelText('Cuota #3')).toHaveValue(300000)
    expect(screen.getByText('✓ Cuotas cuadradas')).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Guardar Obligación' }))

    const state = useObligationsStore.getState()
    const addedObl = Object.values(state.obligations)[0]
    expect(addedObl).toBeDefined()
    expect(addedObl?.totalAmountCents).toBe(800000)
    expect(addedObl?.p2pMetadata?.principalAmountCents).toBe(500000)
    expect(addedObl?.p2pMetadata?.interestAmountCents).toBe(300000)
    expect(addedObl?.p2pMetadata?.installmentScheduleMode).toBe('VARIABLE')
    expect(addedObl?.p2pMetadata?.customInstallmentAmountsCents).toEqual([250000, 250000, 300000])

    const generatedInstallments = Object.values(state.installments)
      .filter(i => i.obligationId === addedObl?.id)
      .sort((a, b) => a.installmentNumber - b.installmentNumber)
    expect(generatedInstallments.map(i => i.amountCents)).toEqual([250000, 250000, 300000])
    expect(onClose).toHaveBeenCalled()
  })

  it('blocks submission when variable installments sum does not match loan total', () => {
    const contact = useObligationsStore.getState().addContact({ name: 'Jonathan' })
    const onClose = vi.fn()
    render(<ObligationFormModal onClose={onClose} />)

    fireEvent.click(screen.getByRole('button', { name: /Entre Personas/i }))
    fireEvent.click(screen.getByRole('button', { name: /Me prestaron dinero/i }))

    fireEvent.change(screen.getByLabelText('¿A quién le debes?'), {
      target: { value: contact.id },
    })
    fireEvent.change(screen.getByLabelText(/Motivo \/ Concepto del préstamo/i), {
      target: { value: 'Préstamo descuadrado' },
    })
    fireEvent.change(screen.getByLabelText(/Capital \/ Monto Prestado/i), {
      target: { value: '500000' },
    })
    fireEvent.change(screen.getByLabelText(/Intereses Acordados/i), {
      target: { value: '300000' },
    })
    fireEvent.change(screen.getByLabelText(/Total Cuotas/i), {
      target: { value: '3' },
    })

    fireEvent.click(screen.getByRole('button', { name: /Cuotas Variables/i }))
    fireEvent.change(screen.getByLabelText('Cuota #1'), { target: { value: '200000' } })
    fireEvent.change(screen.getByLabelText('Cuota #2'), { target: { value: '200000' } })
    fireEvent.change(screen.getByLabelText('Cuota #3'), { target: { value: '200000' } })

    fireEvent.click(screen.getByRole('button', { name: 'Guardar Obligación' }))

    expect(screen.getByRole('alert')).toHaveTextContent(/menor al total del préstamo/i)
    expect(Object.keys(useObligationsStore.getState().obligations)).toHaveLength(0)
    expect(onClose).not.toHaveBeenCalled()
  })

  it('edits an existing variable-schedule P2P loan restoring custom amounts and updating pending installments', () => {
    const contact = useObligationsStore.getState().addContact({ name: 'Jonathan' })
    const obl = useObligationsStore.getState().addObligation({
      type: 'P2P_DEBT',
      categoryId: 'cat-bancos',
      subcategory: 'Jonathan',
      detail: 'Préstamo variable',
      totalAmountCents: toMoney(800000),
      totalInstallments: 3,
      currentInstallment: 1,
      installmentAmountCents: toMoney(250000),
      startDate: '2026-06-10',
      dueDay: 10,
      p2pMetadata: {
        role: 'DIRECT_LOAN_TAKEN',
        thirdPartyContactId: contact.id,
        thirdPartyName: 'Jonathan',
        productDescription: 'Préstamo variable',
        baseInstallmentAmountCents: toMoney(250000),
        principalAmountCents: toMoney(500000),
        interestAmountCents: toMoney(300000),
        installmentScheduleMode: 'VARIABLE',
        customInstallmentAmountsCents: [toMoney(250000), toMoney(250000), toMoney(300000)],
        totalMonthlyChargeCents: toMoney(250000),
      },
    })

    const onClose = vi.fn()
    render(<ObligationFormModal obligationToEdit={obl} onClose={onClose} />)

    expect(screen.getByLabelText('Cuota #1')).toHaveValue(250000)
    expect(screen.getByLabelText('Cuota #2')).toHaveValue(250000)
    expect(screen.getByLabelText('Cuota #3')).toHaveValue(300000)

    fireEvent.change(screen.getByLabelText('Cuota #1'), { target: { value: '200000' } })
    fireEvent.change(screen.getByLabelText('Cuota #2'), { target: { value: '300000' } })
    fireEvent.click(screen.getByRole('button', { name: 'Guardar Cambios' }))

    const updatedInsts = Object.values(useObligationsStore.getState().installments)
      .filter(i => i.obligationId === obl.id)
      .sort((a, b) => a.installmentNumber - b.installmentNumber)
    expect(updatedInsts.map(i => i.amountCents)).toEqual([200000, 300000, 300000])
    expect(onClose).toHaveBeenCalled()
  })

  it('covers EXPENSE cadences (FIXED_MONTHS, INDEFINITE), due rules, editing, and modal Escape handling', () => {
    const onClose = vi.fn()
    const { rerender } = render(<ObligationFormModal onClose={onClose} />)

    // Switch to Expense, then back to Debt, then Expense
    fireEvent.click(screen.getByRole('button', { name: /Gasto Recurrente/i }))
    fireEvent.click(screen.getByRole('button', { name: /Deuda Financiera/i }))
    fireEvent.click(screen.getByRole('button', { name: /Gasto Recurrente/i }))

    fireEvent.change(screen.getByRole('combobox', { name: 'Categoría' }), {
      target: { value: 'cat-bancos' },
    })
    fireEvent.change(screen.getByPlaceholderText(/Enel, VTR, Netflix/i), {
      target: { value: 'Gimnasio' },
    })
    fireEvent.change(screen.getByPlaceholderText('Ej. 29990'), {
      target: { value: '30000' },
    })

    // FIXED_MONTHS cadence and change months count
    fireEvent.click(screen.getByRole('button', { name: /Plazo Acotado/i }))
    fireEvent.change(screen.getByLabelText(/Cantidad de Meses/i), { target: { value: '6' } })
    fireEvent.change(screen.getByLabelText(/Cantidad de Meses/i), { target: { value: '0' } }) // falls back to 2

    // Switch back to INDEFINITE, then FIXED_MONTHS
    fireEvent.click(screen.getByRole('button', { name: /Recurrente Continuo/i }))
    fireEvent.click(screen.getByRole('button', { name: /Plazo Acotado/i }))
    fireEvent.change(screen.getByLabelText(/Cantidad de Meses/i), { target: { value: '4' } })

    // Change dueDay, dueRuleShift, startDate, then dueRuleKind to LAST_BUSINESS_DAY
    fireEvent.change(screen.getByLabelText(/Día de Pago Mensual/i), { target: { value: '15' } })
    fireEvent.change(screen.getByLabelText(/Ajuste por fin de semana o feriado/i), {
      target: { value: 'NEXT_BUSINESS' },
    })
    fireEvent.change(screen.getByLabelText(/Fecha Inicio/i), { target: { value: '2026-07-01' } })
    fireEvent.change(screen.getByLabelText(/Regla de día de pago/i), {
      target: { value: 'LAST_BUSINESS_DAY' },
    })

    fireEvent.click(screen.getByRole('button', { name: 'Guardar Obligación' }))
    const created = Object.values(useObligationsStore.getState().obligations)[0]!
    expect(created.totalInstallments).toBe(4)
    expect(created.totalAmountCents).toBe(120000)
    expect(created.dueRule).toEqual({ kind: 'LAST_BUSINESS_DAY' })
    expect(onClose).toHaveBeenCalledTimes(1)

    // Edit existing EXPENSE
    const expEdit: Obligation = {
      ...created,
      dueRule: { kind: 'FIXED_DAY', day: 12, shift: 'PREV_BUSINESS' },
      type: undefined as unknown as Obligation['type'],
      isRecurringIndefinite: true,
    }
    rerender(<ObligationFormModal obligationToEdit={expEdit} onClose={onClose} />)

    // Open + Nueva categoría button and close via Escape/Cancelar (does not close parent)
    fireEvent.click(screen.getByRole('button', { name: /\+ Nueva categoría/i }))
    expect(screen.getByText('Configuración de Categorías')).toBeInTheDocument()
    fireEvent.keyDown(document, { key: 'Escape' })
    expect(onClose).toHaveBeenCalledTimes(1)
    fireEvent.click(screen.getByRole('button', { name: 'Cerrar' }))

    // Save edited expense
    fireEvent.click(screen.getByRole('button', { name: 'Guardar Cambios' }))
    expect(onClose).toHaveBeenCalledTimes(2)

    // Pressing Escape on parent closes it
    fireEvent.keyDown(document, { key: 'Escape' })
    expect(onClose).toHaveBeenCalledTimes(3)
  })

  it('covers DEBT inputs: detail, installmentAmount, annualRate, paid/current sync, dueRule, startDate', () => {
    const onClose = vi.fn()
    render(<ObligationFormModal onClose={onClose} />)

    fireEvent.change(screen.getByRole('combobox', { name: 'Categoría' }), {
      target: { value: 'cat-bancos' },
    })
    fireEvent.change(screen.getByPlaceholderText(/Banco Estado/i), {
      target: { value: 'Hipotecario' },
    })
    fireEvent.change(screen.getByLabelText(/Detalle \/ Descripción/i), {
      target: { value: 'Depto centro' },
    })
    fireEvent.change(screen.getByLabelText(/Monto Total Deuda/i), {
      target: { value: '1200000' },
    })
    fireEvent.change(screen.getByLabelText(/Monto por Cuota/i), {
      target: { value: '110000' },
    })
    fireEvent.change(screen.getByLabelText(/Tasa Anual \/ CAE/i), {
      target: { value: '14.5' },
    })
    fireEvent.change(screen.getByLabelText(/Tasa Anual \/ CAE/i), {
      target: { value: '' },
    })
    fireEvent.change(screen.getByLabelText(/Tasa Anual \/ CAE/i), {
      target: { value: '12.3' },
    })

    // Paid / Current installment sync & reducing total below current
    fireEvent.change(screen.getByLabelText(/Total Cuotas/i), { target: { value: '10' } })
    fireEvent.change(screen.getByLabelText(/Cuotas Pagadas/i), { target: { value: '4' } })
    expect(screen.getByLabelText(/Próxima Cuota/i)).toHaveValue(5)
    fireEvent.change(screen.getByLabelText(/Próxima Cuota/i), { target: { value: '7' } })
    expect(screen.getByLabelText(/Cuotas Pagadas/i)).toHaveValue(6)
    fireEvent.change(screen.getByLabelText(/Total Cuotas/i), { target: { value: '5' } })
    expect(screen.getByLabelText(/Próxima Cuota/i)).toHaveValue(5)

    // Due day, shift, start date, LAST_BUSINESS_DAY
    fireEvent.change(screen.getByLabelText('Día de Pago'), { target: { value: '20' } })
    fireEvent.change(screen.getByLabelText(/Ajuste por fin de semana o feriado/i), {
      target: { value: 'NEXT_BUSINESS' },
    })
    fireEvent.change(screen.getByLabelText(/Fecha Inicio/i), { target: { value: '2026-05-01' } })
    fireEvent.change(screen.getByLabelText(/Regla de día de pago/i), {
      target: { value: 'LAST_BUSINESS_DAY' },
    })

    fireEvent.click(screen.getByRole('button', { name: 'Guardar Obligación' }))
    const added = Object.values(useObligationsStore.getState().obligations)[0]!
    expect(added.annualRatePercentage).toBe(12.3)
    expect(added.currentInstallment).toBe(5)
    expect(added.totalInstallments).toBe(5)
    expect(added.dueRule).toEqual({ kind: 'LAST_BUSINESS_DAY' })
    expect(onClose).toHaveBeenCalledTimes(1)
  })

  it('covers P2P surcharges (maintenance split modes, custom amount, commission modes) and cloning P2P productDescription', () => {
    useObligationsStore.setState(prev => ({
      categories: {
        ...prev.categories,
        'cat-terceros': {
          id: 'cat-terceros',
          name: 'Deudas con terceros',
          color: 'amber',
          createdAt: '',
          updatedAt: '',
        },
      },
    }))
    const contact = useObligationsStore.getState().addContact({ name: 'Sofía' })

    const p2pSource: Obligation = {
      id: 'p2p-src',
      categoryId: '',
      subcategory: 'Sofía',
      detail: 'iPhone',
      totalAmountCents: toMoney(600000),
      totalInstallments: 6,
      currentInstallment: 1,
      installmentAmountCents: toMoney(100000),
      startDate: '2026-01-10',
      dueDay: 10,
      status: 'PENDING',
      type: 'P2P_DEBT',
      p2pMetadata: {
        role: 'LENT_MY_CARD',
        thirdPartyContactId: contact.id,
        thirdPartyName: 'Sofía',
        cardIssuer: 'CMR',
        productDescription: 'iPhone',
        baseInstallmentAmountCents: toMoney(100000),
        totalMonthlyChargeCents: toMoney(100000),
      },
      createdAt: '',
      updatedAt: '',
    }

    const onClose = vi.fn()
    render(<ObligationFormModal obligationToClone={p2pSource} onClose={onClose} />)

    expect(screen.getByDisplayValue('iPhone (Copia)')).toBeInTheDocument()

    // Base installment two-way update
    fireEvent.change(screen.getByLabelText(/Cuota Base Producto/i), { target: { value: '120000' } })
    expect(screen.getByLabelText(/Monto Total Producto/i)).toHaveValue(720000)

    // P2P paid/current/dueDay/startDate
    fireEvent.change(screen.getByLabelText(/Cuotas Cobradas/i), { target: { value: '2' } })
    fireEvent.change(screen.getByLabelText(/Próxima Cuota/i), { target: { value: '2' } })
    fireEvent.change(screen.getByLabelText(/Día de Cobro/i), { target: { value: '15' } })
    fireEvent.change(screen.getByLabelText(/Fecha Inicio/i), { target: { value: '2026-08-01' } })

    // Open + Nuevo acreedor / persona and close
    fireEvent.click(screen.getByRole('button', { name: /\+ Nuevo acreedor \/ persona/i }))
    expect(screen.getByText('Registro de Personas y Acreedores')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Cerrar' }))

    // Maintenance fee: FULL -> SPLIT_50_50 -> CUSTOM_AMOUNT
    fireEvent.click(screen.getByLabelText(/Traspasar Mantención/i))
    fireEvent.change(screen.getByLabelText(/Monto Mantención/i), { target: { value: '4000' } })
    fireEvent.change(screen.getByLabelText(/Modo de cobro/i), { target: { value: 'SPLIT_50_50' } })
    fireEvent.change(screen.getByLabelText(/Modo de cobro/i), { target: { value: 'CUSTOM_AMOUNT' } })
    const customMaintInput = screen.getByText(/Monto personalizado a traspasar/i).closest('div')!
      .parentElement!.querySelector('input')!
    fireEvent.change(customMaintInput, { target: { value: '1500' } })

    // Commission: SPREAD -> FIRST_INSTALLMENT_ONLY
    fireEvent.click(screen.getByLabelText(/Traspasar Impuestos/i))
    const commInput = screen.getByPlaceholderText('Ej. 6000')
    fireEvent.change(commInput, { target: { value: '6000' } })
    fireEvent.change(screen.getByLabelText(/Cómo cobrarlo/i), {
      target: { value: 'FIRST_INSTALLMENT_ONLY' },
    })

    fireEvent.click(screen.getByRole('button', { name: 'Clonar y Crear Obligación' }))
    const cloned = Object.values(useObligationsStore.getState().obligations)[0]!
    expect(cloned.p2pMetadata?.surcharges?.maintenanceSplitMode).toBe('CUSTOM_AMOUNT')
    expect(cloned.p2pMetadata?.surcharges?.customMaintenanceCents).toBe(1500)
    expect(cloned.p2pMetadata?.surcharges?.commissionCollectionMode).toBe('FIRST_INSTALLMENT_ONLY')
    expect(onClose).toHaveBeenCalledTimes(1)
  })

  it('infers P2P_DEBT type when source obligation lacks explicit type but has p2pMetadata', () => {
    const contact = useObligationsStore.getState().addContact({ name: 'Sofía' })
    const untypedP2p: Obligation = {
      id: 'p2p-untyped',
      categoryId: 'cat-bancos',
      subcategory: 'Sofía',
      detail: 'Auriculares',
      totalAmountCents: toMoney(100000),
      totalInstallments: 2,
      currentInstallment: 1,
      installmentAmountCents: toMoney(50000),
      startDate: '2026-01-10',
      dueDay: 10,
      status: 'PENDING',
      type: undefined as unknown as Obligation['type'],
      p2pMetadata: {
        role: 'LENT_MY_CARD',
        thirdPartyContactId: contact.id,
        thirdPartyName: 'Sofía',
        productDescription: 'Auriculares',
        baseInstallmentAmountCents: toMoney(50000),
        totalMonthlyChargeCents: toMoney(50000),
      },
      createdAt: '',
      updatedAt: '',
    }
    render(<ObligationFormModal obligationToEdit={untypedP2p} onClose={vi.fn()} />)
    expect(screen.getByRole('button', { name: /Presté mi tarjeta/i })).toHaveAttribute(
      'aria-pressed',
      'true',
    )
  })

  it('covers P2P variable schedule split equally, use sum as total (with/without principal), exceed banner, legacy select, and empty contact submit block', () => {
    const onClose = vi.fn()
    const { container, rerender } = render(<ObligationFormModal onClose={onClose} />)

    // Switch to Entre Personas with zero contacts -> Registrar ahora opens modal
    fireEvent.click(screen.getByRole('button', { name: /Entre Personas/i }))
    fireEvent.click(screen.getByRole('button', { name: 'Registrar ahora' }))
    expect(screen.getByText('Registro de Personas y Acreedores')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Cerrar' }))

    // Submitting P2P with no contact selected returns early
    fireEvent.submit(container.querySelector('form')!)
    expect(Object.keys(useObligationsStore.getState().obligations)).toHaveLength(0)

    // Switch to Direct Loan Given -> Variable mode with total 0
    fireEvent.click(screen.getByRole('button', { name: /Presté dinero/i }))
    fireEvent.click(screen.getByRole('button', { name: /Cuotas Variables/i }))
    fireEvent.change(screen.getByLabelText(/Total Cuotas/i), { target: { value: '3' } })
    fireEvent.change(screen.getByLabelText('Cuota #1'), { target: { value: '100000' } })
    fireEvent.change(screen.getByLabelText('Cuota #2'), { target: { value: '100000' } })
    fireEvent.change(screen.getByLabelText('Cuota #3'), { target: { value: '100000' } })

    // Exceeds total (totalAmount = 0 < 300000) -> red banner + Usar suma como total (principalAmount === 0 branch)
    expect(screen.getByText(/Excede por/i)).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Usar suma como total' }))
    expect(screen.getByLabelText(/Monto Total del Préstamo/i)).toHaveValue(300000)

    // Change cuota #1 higher so it exceeds again, with principalAmount > 0 branch
    fireEvent.change(screen.getByLabelText('Cuota #1'), { target: { value: '200000' } })
    fireEvent.click(screen.getByRole('button', { name: 'Usar suma como total' }))
    expect(screen.getByLabelText(/Monto Total del Préstamo/i)).toHaveValue(400000)

    // Repartir en partes iguales & toggle back to FIXED
    fireEvent.click(screen.getByRole('button', { name: 'Repartir en partes iguales' }))
    fireEvent.click(screen.getByRole('button', { name: /Cuotas Fijas/i }))

    // Legacy contact switch to registered contact and back to __LEGACY__
    let cId = ''
    act(() => {
      cId = useObligationsStore.getState().addContact({ name: 'Otro' }).id
    })
    const legacyObl: Obligation = {
      id: 'obl-leg-switch',
      categoryId: '',
      subcategory: 'Tío Memo',
      detail: 'Préstamo',
      totalAmountCents: toMoney(100000),
      totalInstallments: 2,
      currentInstallment: 1,
      installmentAmountCents: toMoney(50000),
      startDate: '2026-01-10',
      dueDay: 10,
      status: 'PENDING',
      type: 'P2P_DEBT',
      p2pMetadata: {
        role: 'DIRECT_LOAN_TAKEN',
        thirdPartyName: 'Tío Memo',
        productDescription: 'Préstamo',
        baseInstallmentAmountCents: toMoney(50000),
        totalMonthlyChargeCents: toMoney(50000),
      },
      createdAt: '',
      updatedAt: '',
    }
    rerender(<ObligationFormModal key="legacy-obl" obligationToEdit={legacyObl} onClose={onClose} />)
    const sel = screen.getByLabelText('¿A quién le debes?')
    fireEvent.change(sel, { target: { value: cId } })
    expect(sel).toHaveValue(cId)
    // Calling change with __LEGACY__ exercises the legacy branch in handler
    fireEvent.change(sel, { target: { value: '__LEGACY__' } })
  })
})
