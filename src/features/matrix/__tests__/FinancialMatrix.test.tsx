import React from 'react'
import { render, screen, fireEvent, within } from '@testing-library/react'
import { describe, it, expect, beforeEach } from 'vitest'
import { FinancialMatrix } from '../components/FinancialMatrix'
import { useObligationsStore } from '@/features/obligations/store/obligationsSlice'
import { useIncomeStore } from '@/features/income/store/incomeSlice'
import { useAccountsStore } from '@/features/accounts/store/accountsSlice'
import { useSettingsStore } from '@/features/settings/store/settingsSlice'
import { toMoney } from '@/shared/types/money'
import { getLocalPeriod } from '@/shared/utils/date'

describe('FinancialMatrix Component & Responsive Toggle', () => {
  beforeEach(() => {
    useObligationsStore.setState({
      categories: {
        'cat-1': { id: 'cat-1', name: 'Créditos', color: 'rose', createdAt: '', updatedAt: '' },
        'cat-2': { id: 'cat-2', name: 'Servicios', color: 'sky', createdAt: '', updatedAt: '' },
      },
      obligations: {
        'obl-1': {
          id: 'obl-1',
          categoryId: 'cat-1',
          subcategory: 'Banco',
          detail: 'Cuota',
          totalAmountCents: toMoney(1200000),
          totalInstallments: 12,
          currentInstallment: 1,
          installmentAmountCents: toMoney(100000),
          startDate: '2026-01-01',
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
          amountCents: toMoney(100000),
          dueDate: '2026-01-05',
          status: 'PENDING',
        },
      },
      isLoaded: true,
    })

    useIncomeStore.setState({
      incomes: {
        'inc-1': {
          id: 'inc-1',
          description: 'Sueldo',
          amountCents: toMoney(1500000),
          type: 'FIXED',
          period: '2026-01',
          createdAt: '',
        },
      },
      isLoaded: true,
    })
  })

  it('renders table view by default with sticky category headers and totals', () => {
    render(<FinancialMatrix />)

    expect(screen.getByTestId('matrix-table-view')).toBeInTheDocument()
    expect(screen.queryByTestId('matrix-cards-view')).not.toBeInTheDocument()
    expect(screen.getByText('Matriz de Consolidación Financiera')).toBeInTheDocument()
    expect(screen.getByText('Total Egresos')).toBeInTheDocument()
    expect(screen.getAllByText('Total Ingresos')[0]).toBeInTheDocument()
    expect(screen.getByText('Capacidad de Ahorro / Margen')).toBeInTheDocument()
  })

  it('switches to Deudas Terceros view when clicking the P2P tab', () => {
    render(<FinancialMatrix />)
    const p2pTabBtn = screen.getByRole('button', { name: /Deudas Terceros/i })
    fireEvent.click(p2pTabBtn)

    expect(screen.getByText('Consolidación de Cuentas y Tarjetas con Terceros')).toBeInTheDocument()
  })

  it('toggles between table view and cards view when clicking toggle buttons', () => {
    render(<FinancialMatrix />)

    const cardsToggleBtn = screen.getByRole('button', { name: /Tarjetas/i })
    fireEvent.click(cardsToggleBtn)

    expect(screen.getByTestId('matrix-cards-view')).toBeInTheDocument()
    expect(screen.queryByTestId('matrix-table-view')).not.toBeInTheDocument()
    expect(screen.getByTestId('matrix-card-cat-1')).toBeInTheDocument()
    expect(screen.getByTestId('matrix-card-cat-2')).toBeInTheDocument()

    // Switch back to table
    const tableToggleBtn = screen.getByRole('button', { name: /Tabla/i })
    fireEvent.click(tableToggleBtn)

    expect(screen.getByTestId('matrix-table-view')).toBeInTheDocument()
    expect(screen.queryByTestId('matrix-cards-view')).not.toBeInTheDocument()
  })

  it('navigates periods when clicking previous and next buttons', () => {
    render(<FinancialMatrix />)

    const nextBtn = screen.getByRole('button', { name: /Mes siguiente/i })
    fireEvent.click(nextBtn)

    // Verify matrix still renders properly after period shift
    expect(screen.getByTestId('matrix-table-view')).toBeInTheDocument()
  })

  it('shows subcategories breakdown in cards view', () => {
    render(<FinancialMatrix />)

    const cardsToggleBtn = screen.getByRole('button', { name: /Tarjetas/i })
    fireEvent.click(cardsToggleBtn)

    expect(screen.getByTestId('matrix-card-subcats-cat-1')).toBeInTheDocument()
    expect(screen.getByText('Banco')).toBeInTheDocument()
  })

  it('expands category in table view when clicked to show subcategory rows', () => {
    render(<FinancialMatrix />)

    // Subcategory row initially not rendered
    expect(screen.queryByTestId('matrix-subcat-row-cat-1-banco')).not.toBeInTheDocument()

    // Click category row / expand button
    const expandBtn = screen.getByRole('button', { name: /Expandir Créditos/i })
    fireEvent.click(expandBtn)

    expect(screen.getByTestId('matrix-subcat-row-cat-1-banco')).toBeInTheDocument()
    expect(screen.getByText('Banco')).toBeInTheDocument()
  })

  it('expands and collapses all subcategories using toggle all button with aria-expanded', () => {
    render(<FinancialMatrix />)

    const toggleAllBtn = screen.getByRole('button', { name: /Desglosar subcategorías/i })
    expect(toggleAllBtn).toHaveAttribute('aria-expanded', 'false')
    fireEvent.click(toggleAllBtn)

    expect(screen.getByTestId('matrix-subcat-row-cat-1-banco')).toBeInTheDocument()
    expect(toggleAllBtn).toHaveAttribute('aria-expanded', 'true')

    // Click again to collapse
    const collapseAllBtn = screen.getByRole('button', { name: /Contraer subcategorías/i })
    fireEvent.click(collapseAllBtn)

    expect(screen.queryByTestId('matrix-subcat-row-cat-1-banco')).not.toBeInTheDocument()
    expect(collapseAllBtn).toHaveAttribute('aria-expanded', 'false')
  })

  it('renders tabular numeric cells with right alignment and monospace font', () => {
    render(<FinancialMatrix />)

    // Expand category to check row data cells
    const expandBtn = screen.getByRole('button', { name: /Expandir Créditos/i })
    expect(expandBtn).toHaveAttribute('aria-expanded', 'false')
    fireEvent.click(expandBtn)
    expect(expandBtn).toHaveAttribute('aria-expanded', 'true')

    // Check table headers have text-right and font-mono / tabular-nums
    const tableHeaders = screen.getAllByRole('columnheader')
    // The first header is the category name (sticky, left-aligned)
    const categoryColHeader = tableHeaders[0]
    expect(categoryColHeader).toHaveClass('text-left')
    expect(categoryColHeader).toHaveClass('sticky')
    expect(categoryColHeader).toHaveClass('border-r')

    // Subsequent period headers should have text-right font-mono tabular-nums
    const periodHeader = tableHeaders[1]
    expect(periodHeader).toHaveClass('text-right')
    expect(periodHeader).toHaveClass('font-mono')
    expect(periodHeader).toHaveClass('tabular-nums')

    // Total header
    const totalHeader = tableHeaders[tableHeaders.length - 1]
    expect(totalHeader).toHaveClass('text-right')
    expect(totalHeader).toHaveClass('font-mono')
    expect(totalHeader).toHaveClass('tabular-nums')
  })

  it('opens item detail modal when clicking a subcategory item or detail button in the matrix table', () => {
    render(<FinancialMatrix />)

    // Expand category
    const expandBtn = screen.getByRole('button', { name: /Expandir Créditos/i })
    fireEvent.click(expandBtn)

    // Subcategory row should be visible
    const subcatRow = screen.getByTestId('matrix-subcat-row-cat-1-banco')
    expect(subcatRow).toBeInTheDocument()

    // Click the subcategory item / detail button
    const detailBtn = screen.getByRole('button', { name: /Ver detalle de Banco/i })
    fireEvent.click(detailBtn)

    // Modal dialog should appear with item details
    const dialog = screen.getByRole('dialog')
    expect(dialog).toBeInTheDocument()
    expect(within(dialog).getByRole('heading', { name: 'Banco' })).toBeInTheDocument()
    expect(within(dialog).getByText('Créditos')).toBeInTheDocument()
    expect(within(dialog).getByText('Total en Horizonte')).toBeInTheDocument()

    // Close modal
    const closeBtn = screen.getByRole('button', { name: /Cerrar detalle/i })
    fireEvent.click(closeBtn)
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('opens item detail modal when clicking an item in Deudas Terceros (P2P) view', () => {
    // Add a P2P obligation
    useObligationsStore.setState(prev => ({
      ...prev,
      obligations: {
        ...prev.obligations,
        'obl-p2p': {
          id: 'obl-p2p',
          categoryId: 'cat-1',
          subcategory: 'Isis Paris',
          detail: 'Zapatos',
          totalAmountCents: toMoney(500000),
          totalInstallments: 3,
          currentInstallment: 1,
          installmentAmountCents: toMoney(100000),
          startDate: '2026-01-01',
          dueDay: 10,
          status: 'PENDING',
          type: 'P2P_DEBT',
          p2pMetadata: {
            role: 'LENT_MY_CARD',
            thirdPartyName: 'Isis Paris',
            cardIssuer: 'Banco Falabella',
            productDescription: 'Zapatos',
            baseInstallmentAmountCents: toMoney(100000),
            totalMonthlyChargeCents: toMoney(100000),
          },
          createdAt: '',
          updatedAt: '',
        },
      },
    }))

    render(<FinancialMatrix />)

    // Go to P2P tab
    const p2pTabBtn = screen.getByRole('button', { name: /Deudas Terceros/i })
    fireEvent.click(p2pTabBtn)

    // Click on the P2P person detail button
    const detailBtn = screen.getByRole('button', { name: /Ver detalle de Isis Paris/i })
    fireEvent.click(detailBtn)

    // Verify modal is open with P2P details
    const dialog = screen.getByRole('dialog')
    expect(dialog).toBeInTheDocument()
    expect(within(dialog).getByRole('heading', { name: 'Isis Paris' })).toBeInTheDocument()
    expect(within(dialog).getByText(/Presté mi tarjeta/i)).toBeInTheDocument()
    expect(within(dialog).getByText(/Banco Falabella/i)).toBeInTheDocument()
  })

  it('renders the status colors legend bar in the toolbar', () => {
    render(<FinancialMatrix />)

    const legend = screen.getByTestId('matrix-status-legend')
    expect(legend).toBeInTheDocument()
    expect(within(legend).getByText(/Estados de Montos/i)).toBeInTheDocument()
    expect(within(legend).getByText('Pagado')).toBeInTheDocument()
    expect(within(legend).getByText('Vencido')).toBeInTheDocument()
    expect(within(legend).getByText('Por vencer')).toBeInTheDocument()
    expect(within(legend).getByText('Plazo')).toBeInTheDocument()
    expect(within(legend).getByText('Otro')).toBeInTheDocument()
  })

  it('applies status color styling and indicators to amounts in the matrix table', () => {
    const currentPeriod = getLocalPeriod()

    // Add installment with PAID status in the visible current period
    useObligationsStore.setState(prev => ({
      ...prev,
      installments: {
        ...prev.installments,
        'inst-paid': {
          id: 'inst-paid',
          obligationId: 'obl-1',
          installmentNumber: 2,
          amountCents: toMoney(50000),
          dueDate: `${currentPeriod}-05`,
          status: 'PAID',
          paidDate: `${currentPeriod}-04`,
          period: currentPeriod,
        },
      },
    }))

    render(<FinancialMatrix />)

    // Expand category to view subcategories
    const expandBtn = screen.getByRole('button', { name: /Expandir Créditos/i })
    fireEvent.click(expandBtn)

    const subcatRow = screen.getByTestId('matrix-subcat-row-cat-1-banco')
    expect(subcatRow).toBeInTheDocument()

    // Find the paid amount badge in the row
    const paidBadge = within(subcatRow).getByTitle(/Pagado/i)
    expect(paidBadge).toBeInTheDocument()
    expect(paidBadge).toHaveClass('text-emerald-300')
  })

  it('renders DIRECT_LOAN_TAKEN in Deudas Terceros with Le debo badge and filters by A quién le debo', () => {
    const currentPeriod = getLocalPeriod()
    useObligationsStore.setState(prev => ({
      ...prev,
      obligations: {
        ...prev.obligations,
        'obl-p2p-rec': {
          id: 'obl-p2p-rec',
          categoryId: 'cat-1',
          subcategory: 'Isis Paris',
          detail: 'Zapatos',
          totalAmountCents: toMoney(100000),
          totalInstallments: 1,
          currentInstallment: 1,
          installmentAmountCents: toMoney(100000),
          startDate: `${currentPeriod}-01`,
          dueDay: 10,
          status: 'PENDING',
          type: 'P2P_DEBT',
          p2pMetadata: {
            role: 'LENT_MY_CARD',
            thirdPartyName: 'Isis Paris',
            productDescription: 'Zapatos',
            baseInstallmentAmountCents: toMoney(100000),
            totalMonthlyChargeCents: toMoney(100000),
          },
          createdAt: '',
          updatedAt: '',
        },
        'obl-p2p-pay': {
          id: 'obl-p2p-pay',
          categoryId: 'cat-1',
          subcategory: 'María González',
          detail: 'Préstamo efectivo',
          totalAmountCents: toMoney(200000),
          totalInstallments: 1,
          currentInstallment: 1,
          installmentAmountCents: toMoney(200000),
          startDate: `${currentPeriod}-01`,
          dueDay: 15,
          status: 'PENDING',
          type: 'P2P_DEBT',
          p2pMetadata: {
            role: 'DIRECT_LOAN_TAKEN',
            thirdPartyName: 'María González',
            productDescription: 'Préstamo efectivo',
            baseInstallmentAmountCents: toMoney(200000),
            totalMonthlyChargeCents: toMoney(200000),
          },
          createdAt: '',
          updatedAt: '',
        },
      },
      installments: {
        ...prev.installments,
        'inst-p2p-pay': {
          id: 'inst-p2p-pay',
          obligationId: 'obl-p2p-pay',
          installmentNumber: 1,
          amountCents: toMoney(200000),
          dueDate: `${currentPeriod}-15`,
          status: 'PENDING',
        },
      },
    }))

    render(<FinancialMatrix />)

    fireEvent.click(screen.getByRole('button', { name: /Deudas Terceros/i }))

    expect(screen.getByText('💸 Me prestaron · Le debo')).toBeInTheDocument()
    expect(screen.getByText('💳 Presté tarjeta · Me deben')).toBeInTheDocument()

    // Filter to A quién le debo
    fireEvent.click(screen.getByRole('button', { name: /A quién le debo \(1\)/i }))
    const table = screen.getByRole('table')
    expect(within(table).getByText('María González')).toBeInTheDocument()
    expect(within(table).queryByText('Isis Paris')).not.toBeInTheDocument()
  })

  it('covers prev period, horizon change, custom period badge, category/subcat row clicks, and real/estimated incomes', () => {
    const currentPeriod = getLocalPeriod()
    useSettingsStore.setState(s => ({
      preferences: { ...s.preferences, budgetPeriod: { mode: 'CUSTOM_DAY', startDay: 15 } },
    }))
    useIncomeStore.setState({
      incomes: {
        'inc-real': {
          id: 'inc-real',
          description: 'Sueldo Real',
          amountCents: toMoney(500000),
          type: 'FIXED',
          status: 'REAL',
          period: currentPeriod,
          createdAt: '',
        },
        'inc-est': {
          id: 'inc-est',
          description: 'Bono Est',
          amountCents: toMoney(100000),
          type: 'VARIABLE',
          status: 'ESTIMATED',
          period: currentPeriod,
          createdAt: '',
        },
      },
      isLoaded: true,
    })
    useObligationsStore.setState(prev => ({
      ...prev,
      obligations: {
        ...prev.obligations,
        'obl-exp': {
          id: 'obl-exp',
          categoryId: 'cat-2',
          subcategory: 'Internet',
          detail: 'Fibra',
          type: 'EXPENSE',
          totalAmountCents: toMoney(30000),
          totalInstallments: 1,
          currentInstallment: 1,
          installmentAmountCents: toMoney(30000),
          startDate: `${currentPeriod}-01`,
          dueDay: 10,
          status: 'PENDING',
          createdAt: '',
          updatedAt: '',
        },
        'obl-p2p-cat': {
          id: 'obl-p2p-cat',
          categoryId: 'cat-1',
          subcategory: 'Loan P2P',
          detail: 'Zapatillas',
          type: 'P2P_DEBT',
          totalAmountCents: toMoney(80000),
          totalInstallments: 1,
          currentInstallment: 1,
          installmentAmountCents: toMoney(80000),
          startDate: `${currentPeriod}-01`,
          dueDay: 12,
          status: 'PENDING',
          p2pMetadata: {
            role: 'LENT_MY_CARD',
            thirdPartyName: 'Loan P2P',
            productDescription: 'Zapatillas',
            cardIssuer: 'BCI',
            baseInstallmentAmountCents: toMoney(80000),
            totalMonthlyChargeCents: toMoney(80000),
          },
          createdAt: '',
          updatedAt: '',
        },
      },
      installments: {
        ...prev.installments,
        'inst-exp': {
          id: 'inst-exp',
          obligationId: 'obl-exp',
          installmentNumber: 1,
          amountCents: toMoney(30000),
          dueDate: `${currentPeriod}-10`,
          status: 'PENDING',
        },
        'inst-p2p-cat': {
          id: 'inst-p2p-cat',
          obligationId: 'obl-p2p-cat',
          installmentNumber: 1,
          amountCents: toMoney(80000),
          dueDate: `${currentPeriod}-12`,
          status: 'PENDING',
        },
      },
    }))

    render(<FinancialMatrix />)
    expect(screen.getByTitle('Ciclo de período personalizado activo')).toBeInTheDocument()

    // Prev button and horizon selector
    fireEvent.click(screen.getByRole('button', { name: /Mes anterior/i }))
    fireEvent.change(screen.getByLabelText(/Cantidad de meses a proyectar/i), {
      target: { value: '12' },
    })
    fireEvent.click(screen.getByRole('button', { name: /Mes siguiente/i }))

    // Click category row directly & subcategory row directly in table view
    fireEvent.click(screen.getByText('Créditos'))
    const loanDetailBtn = screen.getByRole('button', { name: /Ver detalle de Loan P2P/i })
    fireEvent.click(loanDetailBtn.closest('tr')!)
    expect(screen.getByRole('dialog')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: /Cerrar detalle/i }))

    // Expand Servicios to show EXPENSE badge
    fireEvent.click(screen.getByRole('button', { name: /Expandir Servicios/i }))
    expect(screen.getAllByText(/Gasto/i).length).toBeGreaterThanOrEqual(1)

    // Switch to Cards view and test keyboard expand/collapse & subcategory open
    fireEvent.click(screen.getByRole('button', { name: /Vista tarjetas/i }))
    const catHeader = screen.getByRole('button', { name: /categoria|categoría créditos/i })
    fireEvent.keyDown(catHeader, { key: 'Enter' })
    fireEvent.keyDown(catHeader, { key: ' ' })
    const loanCardBtn = screen.getByRole('button', { name: /Ver detalle de Loan P2P/i })
    fireEvent.click(loanCardBtn)
    expect(screen.getByRole('dialog')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: /Cerrar detalle/i }))
    fireEvent.keyDown(loanCardBtn, { key: 'Enter' })
    expect(screen.getByRole('dialog')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: /Cerrar detalle/i }))

    // Switch to P2P view: filters, person select, cards view, empty filter state, and back to Categorías
    fireEvent.click(screen.getByRole('button', { name: /Deudas Terceros/i }))
    fireEvent.click(screen.getByRole('button', { name: /Me deben/i }))
    fireEvent.click(screen.getByRole('button', { name: /Todos/i }))

    // P2P cards view click and keyboard
    const p2pCard = screen.getByRole('button', { name: /Ver detalle de Loan P2P/i })
    fireEvent.click(p2pCard)
    expect(screen.getByRole('dialog')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: /Cerrar detalle/i }))
    fireEvent.keyDown(p2pCard, { key: 'Enter' })
    expect(screen.getByRole('dialog')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: /Cerrar detalle/i }))

    // Person filter dropdown
    const personSelect = screen.getByLabelText(/Filtrar por persona o acreedor/i)
    fireEvent.change(personSelect, { target: { value: 'loan p2p' } })
    expect(screen.getByRole('button', { name: /Ver detalle de Loan P2P/i })).toBeInTheDocument()

    // No match state when combining PAYABLE with a RECEIVABLE person
    fireEvent.click(screen.getByRole('button', { name: /A quién le debo/i }))
    expect(screen.getByText(/No hay registros para el filtro seleccionado/i)).toBeInTheDocument()

    // Switch back to Categorías and table
    fireEvent.click(screen.getByRole('button', { name: /Categorías/i }))
    fireEvent.click(screen.getByRole('button', { name: /Vista tabla/i }))
    expect(screen.getByTestId('matrix-table-view')).toBeInTheDocument()

    useSettingsStore.getState().resetPreferences()
  })

  it('renders empty states for P2P view and empty category rows', () => {
    useObligationsStore.setState({
      categories: {
        'cat-empty': { id: 'cat-empty', name: 'Vacía', color: 'slate', createdAt: '', updatedAt: '' },
      },
      obligations: {},
      installments: {},
      isLoaded: true,
    })
    useIncomeStore.setState({ incomes: {}, isLoaded: true })

    render(<FinancialMatrix />)
    fireEvent.click(screen.getByRole('button', { name: /Expandir Vacía/i }))
    expect(screen.getByText(/Sin subcategorías registradas para esta categoría/i)).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: /Deudas Terceros/i }))
    expect(screen.getByText(/No hay deudas o préstamos con terceros/i)).toBeInTheDocument()
  })

  it('reconciles own margin horizontally, displays third-party passthrough row, toggles card grouping, and renders cash rollover rows (FIN-03/FIN-06/FIN-07)', () => {
    const currentPeriod = getLocalPeriod()
    useIncomeStore.setState({
      incomes: {
        'inc-now': {
          id: 'inc-now',
          description: 'Sueldo',
          amountCents: toMoney(1000000),
          type: 'FIXED',
          status: 'REAL',
          period: currentPeriod,
          createdAt: '',
        },
      },
      isLoaded: true,
    })
    useObligationsStore.setState({
      categories: {
        'cat-1': { id: 'cat-1', name: 'Créditos', color: 'rose', createdAt: '', updatedAt: '' },
      },
      obligations: {
        'obl-own': {
          id: 'obl-own',
          type: 'DEBT',
          categoryId: 'cat-1',
          subcategory: 'Banco',
          detail: 'Cuota',
          totalAmountCents: toMoney(100000),
          totalInstallments: 1,
          currentInstallment: 1,
          installmentAmountCents: toMoney(100000),
          startDate: `${currentPeriod}-05`,
          dueDay: 5,
          status: 'PENDING',
          createdAt: '',
          updatedAt: '',
        },
        'obl-rec': {
          id: 'obl-rec',
          type: 'P2P_DEBT',
          categoryId: 'cat-1',
          subcategory: 'Amigo',
          detail: 'Presté',
          totalAmountCents: toMoney(250000),
          totalInstallments: 1,
          currentInstallment: 1,
          installmentAmountCents: toMoney(250000),
          p2pMetadata: {
            role: 'LENT_MY_CARD',
            thirdPartyName: 'Amigo',
            productDescription: 'TV',
            baseInstallmentAmountCents: toMoney(250000),
            totalMonthlyChargeCents: toMoney(250000),
          },
          startDate: `${currentPeriod}-06`,
          dueDay: 6,
          status: 'PENDING',
          createdAt: '',
          updatedAt: '',
        },
      },
      installments: {
        'i-own': {
          id: 'i-own',
          obligationId: 'obl-own',
          installmentNumber: 1,
          amountCents: toMoney(100000),
          dueDate: `${currentPeriod}-05`,
          status: 'PENDING',
        },
        'i-rec': {
          id: 'i-rec',
          obligationId: 'obl-rec',
          installmentNumber: 1,
          amountCents: toMoney(250000),
          dueDate: `${currentPeriod}-06`,
          status: 'PENDING',
        },
      },
      isLoaded: true,
    })
    useAccountsStore.setState({
      accounts: {
        'a-chk': {
          id: 'a-chk',
          name: 'Cta Cte',
          type: 'BANK_CHECKING',
          initialBalanceCents: toMoney(500000),
          reconciledAt: `${currentPeriod}-01`,
          createdAt: '',
          updatedAt: '',
        },
      },
      goals: {},
      transfers: {
        'tr-1': {
          id: 'tr-1',
          fromAccountId: 'a-chk',
          amountCents: toMoney(200000),
          transferDate: `${currentPeriod}-10`,
          period: currentPeriod,
          type: 'SAVINGS_CONTRIBUTION',
          description: 'Ahorro',
          createdAt: '',
        },
      },
      isLoaded: true,
    })

    render(<FinancialMatrix />)

    // Passthrough row rendered separately
    expect(screen.getByTestId('matrix-third-party-passthrough-row')).toBeInTheDocument()
    // Cash rollover rows rendered
    expect(screen.getByTestId('matrix-cash-opening-row')).toBeInTheDocument()
    expect(screen.getByTestId('matrix-cash-transfers-row')).toBeInTheDocument()
    expect(screen.getByTestId('matrix-cash-closing-row')).toBeInTheDocument()

    // Toggle credit card grouping mode
    const byCatBtn = screen.getByRole('button', { name: 'Por Categoría' })
    const byPayBtn = screen.getByRole('button', { name: 'Por Medio de Pago' })
    fireEvent.click(byCatBtn)
    expect(byCatBtn).toHaveAttribute('aria-pressed', 'true')
    fireEvent.click(byPayBtn)
    expect(byPayBtn).toHaveAttribute('aria-pressed', 'true')

    // Margin reconciles strictly: 1.000.000 - 100.000 = +900.000 (excludes 250.000 P2P receivable)
    expect(screen.getAllByText('+$900.000').length).toBeGreaterThanOrEqual(2)

    useAccountsStore.getState().resetAccounts()
  })
})
