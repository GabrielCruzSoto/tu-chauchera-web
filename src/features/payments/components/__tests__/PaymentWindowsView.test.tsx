import { describe, it, expect } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import React from 'react'
import { PaymentWindowsView } from '../PaymentWindowsView'
import { toMoney } from '@/shared/types/money'
import { useObligationsStore } from '@/features/obligations/store/obligationsSlice'
import { useIncomeStore } from '@/features/income/store/incomeSlice'

describe('PaymentWindowsView', () => {
  it('renders financial health KPIs, payment windows, and debt strategies', () => {
    // Setup test state
    useIncomeStore.setState({
      incomes: {
        'inc-1': {
          id: 'inc-1',
          description: 'Sueldo',
          amountCents: toMoney(1000000), // $1.000.000
          type: 'FIXED',
          period: '2026-10',
          createdAt: '2026-10-01',
        },
      },
      isLoaded: true,
    })

    useObligationsStore.setState({
      obligations: {
        'obl-1': {
          id: 'obl-1',
          type: 'DEBT',
          categoryId: 'cat-1',
          subcategory: 'Crédito Banco',
          detail: 'Crédito cuota 1',
          totalAmountCents: toMoney(2000000),
          totalInstallments: 10,
          currentInstallment: 1,
          installmentAmountCents: toMoney(200000), // $200.000 (20% burden)
          startDate: '2026-10-05',
          dueDay: 5,
          status: 'PENDING',
          createdAt: '2026-10-01',
          updatedAt: '2026-10-01',
        },
      },
      installments: {
        'inst-1': {
          id: 'inst-1',
          obligationId: 'obl-1',
          installmentNumber: 1,
          dueDate: '2026-10-05',
          amountCents: toMoney(200000),
          status: 'PENDING',
          period: '2026-10',
        },
      },
      categories: {},
      isLoaded: true,
    })

    render(<PaymentWindowsView currentPeriod="2026-10" />)

    // Check KPIs
    expect(screen.getByText(/Dinero Comprometido al Cobrar/i)).toBeInTheDocument()
    expect(screen.getByText(/Carga Financiera/i)).toBeInTheDocument()
    expect(screen.getByText(/Saludable \(<30%\)/i)).toBeInTheDocument()
    // Both Total DTI and Structural DTI are 20% when only FIXED+REAL income exists
    expect(screen.getAllByText('20%').length).toBeGreaterThanOrEqual(2)

    // Check Windows & Prioritization elements
    expect(screen.getByText(/Ventana Sueldo \/ Fin e Inicio de Mes/i)).toBeInTheDocument()
    expect(screen.getAllByText(/Crédito Banco/i).length).toBeGreaterThanOrEqual(1)

    // Check Debt Prioritization buttons
    const snowballBtn = screen.getByRole('button', { name: /Bola de Nieve/i })
    expect(snowballBtn).toBeInTheDocument()
    fireEvent.click(snowballBtn)
    expect(screen.getByText(/Foco Principal/i)).toBeInTheDocument()

    const avalancheBtn = screen.getByRole('button', { name: /Avalancha/i })
    fireEvent.click(avalancheBtn)
    expect(screen.getByText(/Foco Principal/i)).toBeInTheDocument()
  })

  it('renders caution burden level and paid items with interest rate', () => {
    useIncomeStore.setState({
      incomes: {
        'inc-c': {
          id: 'inc-c',
          description: 'Sueldo',
          amountCents: toMoney(1000000),
          type: 'FIXED',
          period: '2026-10',
          createdAt: '2026-10-01',
        },
      },
      isLoaded: true,
    })

    useObligationsStore.setState({
      obligations: {
        'obl-c1': {
          id: 'obl-c1',
          type: 'DEBT',
          categoryId: 'cat-1',
          subcategory: 'Crédito Consumo',
          detail: 'Banco A',
          totalAmountCents: toMoney(3200000),
          totalInstallments: 10,
          currentInstallment: 1,
          installmentAmountCents: toMoney(320000), // 32% CAUTION
          startDate: '2026-10-05',
          dueDay: 5,
          annualRatePercentage: 18.5,
          status: 'PENDING',
          createdAt: '2026-10-01',
          updatedAt: '2026-10-01',
        },
        'obl-c2': {
          id: 'obl-c2',
          type: 'EXPENSE',
          categoryId: 'cat-2',
          subcategory: 'Arriendo',
          detail: 'Depto',
          totalAmountCents: toMoney(500000),
          totalInstallments: 1,
          currentInstallment: 1,
          installmentAmountCents: toMoney(500000),
          startDate: '2026-10-01',
          dueDay: 1,
          status: 'PAID',
          createdAt: '2026-10-01',
          updatedAt: '2026-10-01',
        },
      },
      installments: {
        'inst-c1': {
          id: 'inst-c1',
          obligationId: 'obl-c1',
          installmentNumber: 1,
          dueDate: '2026-10-05',
          amountCents: toMoney(320000),
          status: 'PENDING',
          period: '2026-10',
        },
        'inst-c2': {
          id: 'inst-c2',
          obligationId: 'obl-c2',
          installmentNumber: 1,
          dueDate: '2026-10-01',
          amountCents: toMoney(500000),
          status: 'PAID',
          period: '2026-10',
        },
      },
      categories: {},
      isLoaded: true,
    })

    render(<PaymentWindowsView currentPeriod="2026-10" />)
    expect(screen.getByText(/Alerta \(30% - 35%\)/i)).toBeInTheDocument()
    expect(screen.getByText(/18.5% anual/i)).toBeInTheDocument()
    expect(screen.getAllByText('Pagado').length).toBeGreaterThanOrEqual(1)
  })

  it('renders critical burden level, zero income label, negative disposable, and secondary priority debts', () => {
    useIncomeStore.setState({
      incomes: {
        'inc-low': {
          id: 'inc-low',
          description: 'Sueldo',
          amountCents: toMoney(400000),
          type: 'FIXED',
          period: '2026-10',
          createdAt: '2026-10-01',
        },
      },
      isLoaded: true,
    })

    useObligationsStore.setState({
      obligations: {
        'obl-cr1': {
          id: 'obl-cr1',
          type: 'DEBT',
          categoryId: 'cat-1',
          subcategory: 'Deuda Mayor',
          detail: 'Banco X',
          totalAmountCents: toMoney(2000000),
          totalInstallments: 5,
          currentInstallment: 1,
          installmentAmountCents: toMoney(400000),
          startDate: '2026-10-05',
          dueDay: 5,
          annualRatePercentage: 24,
          status: 'PENDING',
          createdAt: '2026-10-01',
          updatedAt: '2026-10-01',
        },
        'obl-cr2': {
          id: 'obl-cr2',
          type: 'DEBT',
          categoryId: 'cat-1',
          subcategory: 'Deuda Menor',
          detail: 'Banco Y',
          totalAmountCents: toMoney(500000),
          totalInstallments: 5,
          currentInstallment: 1,
          installmentAmountCents: toMoney(100000),
          startDate: '2026-10-20',
          dueDay: 20,
          annualRatePercentage: 12,
          status: 'PENDING',
          createdAt: '2026-10-01',
          updatedAt: '2026-10-01',
        },
      },
      installments: {
        'inst-cr1': {
          id: 'inst-cr1',
          obligationId: 'obl-cr1',
          installmentNumber: 1,
          dueDate: '2026-10-05',
          amountCents: toMoney(400000),
          status: 'PENDING',
          period: '2026-10',
        },
        'inst-cr2': {
          id: 'inst-cr2',
          obligationId: 'obl-cr2',
          installmentNumber: 1,
          dueDate: '2026-10-20',
          amountCents: toMoney(100000),
          status: 'PENDING',
          period: '2026-10',
        },
      },
      categories: {},
      isLoaded: true,
    })

    const { rerender } = render(<PaymentWindowsView currentPeriod="2026-10" />)
    expect(screen.getByText(/Crítico \(>35%\)/i)).toBeInTheDocument()
    expect(screen.getByText('#2 Prioridad')).toBeInTheDocument()

    useIncomeStore.setState({ incomes: {}, isLoaded: true })
    rerender(<PaymentWindowsView currentPeriod="2026-10" />)
    expect(screen.getByText(/Sin ingresos registrados/i)).toBeInTheDocument()
  })

  it('shows structural DTI alert when variable income hides over-indebtedness and displays receivables badge (FIN-03/FIN-07)', () => {
    useIncomeStore.setState({
      incomes: {
        'inc-fixed': {
          id: 'inc-fixed',
          description: 'Sueldo Fijo',
          amountCents: toMoney(1000000),
          type: 'FIXED',
          status: 'REAL',
          period: '2026-10',
          createdAt: '2026-10-01',
        },
        'inc-bonus': {
          id: 'inc-bonus',
          description: 'Bono Puntual',
          amountCents: toMoney(1000000),
          type: 'VARIABLE',
          status: 'REAL',
          period: '2026-10',
          createdAt: '2026-10-01',
        },
      },
      isLoaded: true,
    })

    useObligationsStore.setState({
      obligations: {
        'obl-debt': {
          id: 'obl-debt',
          type: 'DEBT',
          categoryId: 'cat-1',
          subcategory: 'Crédito',
          detail: '',
          totalAmountCents: toMoney(400000),
          totalInstallments: 1,
          currentInstallment: 1,
          installmentAmountCents: toMoney(400000),
          startDate: '2026-10-05',
          dueDay: 5,
          status: 'PENDING',
          createdAt: '2026-10-01',
          updatedAt: '2026-10-01',
        },
        'obl-rec': {
          id: 'obl-rec',
          type: 'P2P_DEBT',
          categoryId: 'cat-1',
          subcategory: 'Préstamo a Amigo',
          detail: '',
          totalAmountCents: toMoney(300000),
          totalInstallments: 1,
          currentInstallment: 1,
          installmentAmountCents: toMoney(300000),
          p2pMetadata: {
            role: 'DIRECT_LOAN_GIVEN',
            thirdPartyName: 'Amigo',
            productDescription: 'Préstamo',
            baseInstallmentAmountCents: toMoney(300000),
            totalMonthlyChargeCents: toMoney(300000),
          },
          startDate: '2026-10-10',
          dueDay: 10,
          status: 'PENDING',
          createdAt: '2026-10-01',
          updatedAt: '2026-10-01',
        },
      },
      installments: {
        'i-debt': {
          id: 'i-debt',
          obligationId: 'obl-debt',
          installmentNumber: 1,
          dueDate: '2026-10-05',
          amountCents: toMoney(400000),
          status: 'PENDING',
          period: '2026-10',
        },
        'i-rec': {
          id: 'i-rec',
          obligationId: 'obl-rec',
          installmentNumber: 1,
          dueDate: '2026-10-10',
          amountCents: toMoney(300000),
          status: 'PENDING',
          period: '2026-10',
        },
      },
      categories: {},
      isLoaded: true,
    })

    render(<PaymentWindowsView currentPeriod="2026-10" />)
    // Total DTI = 400k / 2M = 20%, but Structural DTI = 400k / 1M = 40% (alert)
    expect(screen.getByText('20%')).toBeInTheDocument()
    expect(screen.getByText('40%')).toBeInTheDocument()
    expect(screen.getByRole('alert')).toHaveTextContent(/Alerta estructural/i)
    expect(screen.getByText(/Por cobrar terceros \(fuera de DTI\)/i)).toBeInTheDocument()
  })
})
