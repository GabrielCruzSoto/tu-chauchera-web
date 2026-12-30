import React from 'react'
import { render, screen, fireEvent } from '@testing-library/react'
import { describe, it, expect, beforeEach, vi } from 'vitest'
import {
  MatrixItemDetailModal,
  type MatrixItemDetailPayload,
} from '../components/MatrixItemDetailModal'
import { useObligationsStore } from '@/features/obligations/store/obligationsSlice'
import { useCreditCardStore } from '@/features/credit-cards/store/creditCardSlice'
import { toMoney } from '@/shared/types/money'

describe('MatrixItemDetailModal', () => {
  const mockItem: MatrixItemDetailPayload = {
    id: 'cat-1-isis-paris',
    name: 'Isis Paris',
    categoryName: 'Deudas con terceros',
    categoryColor: 'emerald',
    totalInRange: 1100000,
    periods: ['2026-08', '2026-09', '2026-10', '2026-11', '2026-12', '2027-01'],
    cells: {
      '2026-08': 500000,
      '2026-09': 200000,
      '2026-10': 200000,
      '2026-11': 200000,
      '2026-12': 0,
      '2027-01': 0,
    },
    obligationId: 'obl-isis',
    type: 'P2P_DEBT',
    p2pRole: 'LENT_MY_CARD',
    thirdPartyName: 'Isis Paris',
    cardIssuer: 'Banco de Chile',
    productDescription: 'Ropa y calzado',
    detail: 'Compra en cuotas tienda Paris',
  }

  beforeEach(() => {
    useObligationsStore.setState({
      categories: {
        'cat-1': {
          id: 'cat-1',
          name: 'Deudas con terceros',
          color: 'emerald',
          createdAt: '',
          updatedAt: '',
        },
      },
      obligations: {
        'obl-isis': {
          id: 'obl-isis',
          categoryId: 'cat-1',
          subcategory: 'Isis Paris',
          detail: 'Compra en cuotas tienda Paris',
          totalAmountCents: toMoney(1100000),
          totalInstallments: 4,
          currentInstallment: 1,
          installmentAmountCents: toMoney(200000),
          startDate: '2026-08-05',
          dueDay: 5,
          status: 'PENDING',
          type: 'P2P_DEBT',
          p2pMetadata: {
            role: 'LENT_MY_CARD',
            thirdPartyName: 'Isis Paris',
            cardIssuer: 'Banco de Chile',
            productDescription: 'Ropa y calzado',
            baseInstallmentAmountCents: toMoney(200000),
            totalMonthlyChargeCents: toMoney(200000),
          },
          createdAt: '',
          updatedAt: '',
        },
      },
      installments: {
        'inst-1': {
          id: 'inst-1',
          obligationId: 'obl-isis',
          installmentNumber: 1,
          amountCents: toMoney(500000),
          dueDate: '2026-08-05',
          status: 'PAID',
          paidDate: '2026-08-04',
          period: '2026-08',
        },
        'inst-2': {
          id: 'inst-2',
          obligationId: 'obl-isis',
          installmentNumber: 2,
          amountCents: toMoney(200000),
          dueDate: '2026-09-05',
          status: 'PENDING',
        },
      },
      isLoaded: true,
    })
  })

  it('renders modal with item name, category badge and financial breakdown when open', () => {
    const handleClose = vi.fn()
    render(<MatrixItemDetailModal isOpen={true} onClose={handleClose} item={mockItem} />)

    expect(screen.getByRole('dialog')).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Isis Paris' })).toBeInTheDocument()
    expect(screen.getByText('Deudas con terceros')).toBeInTheDocument()
    expect(screen.getByText(/Presté mi tarjeta/i)).toBeInTheDocument()
    expect(screen.getByText(/Ropa y calzado/i)).toBeInTheDocument()
    expect(screen.getByText(/Banco de Chile/i)).toBeInTheDocument()
    expect(screen.getByText('Total en Horizonte')).toBeInTheDocument()
  })

  it('calls onClose when clicking close button or pressing Escape', () => {
    const handleClose = vi.fn()
    render(<MatrixItemDetailModal isOpen={true} onClose={handleClose} item={mockItem} />)

    const closeBtn = screen.getByRole('button', { name: /Cerrar detalle/i })
    fireEvent.click(closeBtn)
    expect(handleClose).toHaveBeenCalledTimes(1)

    // Press Escape
    fireEvent.keyDown(window, { key: 'Escape' })
    expect(handleClose).toHaveBeenCalledTimes(2)
  })

  it('does not render when isOpen is false', () => {
    const handleClose = vi.fn()
    render(<MatrixItemDetailModal isOpen={false} onClose={handleClose} item={mockItem} />)

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('renders monthly matrix distribution and installments schedule', () => {
    const handleClose = vi.fn()
    render(<MatrixItemDetailModal isOpen={true} onClose={handleClose} item={mockItem} />)

    expect(screen.getByText('Proyección Mes a Mes en la Matriz')).toBeInTheDocument()
    expect(screen.getByText('2026-08')).toBeInTheDocument()
    expect(screen.getByText('2026-09')).toBeInTheDocument()
    expect(screen.getByText(/Cronograma Completo de Cuotas/i)).toBeInTheDocument()
  })

  it('copies WhatsApp message when clicking copy button', async () => {
    const writeTextMock = vi.fn().mockResolvedValue(undefined)
    Object.assign(navigator, {
      clipboard: {
        writeText: writeTextMock,
      },
    })

    render(<MatrixItemDetailModal isOpen={true} onClose={vi.fn()} item={mockItem} />)

    const whatsappBtn = screen.getByRole('button', { name: /Copiar WhatsApp/i })
    fireEvent.click(whatsappBtn)

    expect(writeTextMock).toHaveBeenCalledTimes(1)
    expect(writeTextMock).toHaveBeenCalledWith(expect.stringContaining('Isis Paris'))
  })

  it('closes on backdrop click, resolves via obligationIds and subcategory fallback, and renders role badges', () => {
    const onClose = vi.fn()
    const { rerender } = render(
      <MatrixItemDetailModal isOpen={true} onClose={onClose} item={null} />,
    )
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()

    // obligationIds resolution + USED_THEIR_CARD payable WhatsApp + variable range + principal/interest/surcharges
    useObligationsStore.setState({
      obligations: {
        'obl-var': {
          id: 'obl-var',
          categoryId: 'cat-1',
          subcategory: 'Tarjeta Ajena',
          detail: 'Compra laptop',
          totalAmountCents: toMoney(600000),
          totalInstallments: 2,
          currentInstallment: 1,
          installmentAmountCents: toMoney(300000),
          startDate: '2026-08-01',
          dueDay: 10,
          status: 'PENDING',
          type: 'P2P_DEBT',
          p2pMetadata: {
            role: 'USED_THEIR_CARD',
            thirdPartyName: 'Carlos',
            productDescription: 'Compra laptop',
            principalAmountCents: toMoney(550000),
            interestAmountCents: toMoney(50000),
            installmentScheduleMode: 'VARIABLE',
            customInstallmentAmountsCents: [toMoney(250000), toMoney(350000)],
            surcharges: {
              includeMaintenanceFee: true,
              includeOneTimeCommission: false,
              maintenanceFeeAmountCents: toMoney(3000),
            },
            baseInstallmentAmountCents: toMoney(300000),
            totalMonthlyChargeCents: toMoney(300000),
          },
          createdAt: '',
          updatedAt: '',
        },
        'obl-loan-given': {
          id: 'obl-loan-given',
          categoryId: 'cat-1',
          subcategory: 'Préstamo Dado',
          detail: '',
          totalAmountCents: toMoney(100000),
          totalInstallments: 1,
          currentInstallment: 1,
          installmentAmountCents: toMoney(100000),
          startDate: '2026-08-01',
          dueDay: 15,
          status: 'PENDING',
          type: 'P2P_DEBT',
          p2pMetadata: {
            role: 'DIRECT_LOAN_GIVEN',
            thirdPartyName: 'Lucía',
            productDescription: 'Préstamo personal',
            surcharges: {
              includeMaintenanceFee: true,
              includeOneTimeCommission: false,
            },
            baseInstallmentAmountCents: toMoney(100000),
            totalMonthlyChargeCents: toMoney(100000),
          },
          createdAt: '',
          updatedAt: '',
        },
      },
      installments: {},
    })

    const varItem: MatrixItemDetailPayload = {
      id: 'var-1',
      name: 'Tarjeta Ajena',
      categoryName: 'P2P',
      totalInRange: 600000,
      periods: ['2026-08', '2026-09'],
      cells: { '2026-08': 250000, '2026-09': 350000 },
      obligationIds: ['missing-id', 'obl-var'],
      thirdPartyName: 'Carlos',
    }
    const writeTextMock = vi.fn().mockResolvedValue(undefined)
    Object.assign(navigator, { clipboard: { writeText: writeTextMock } })

    rerender(<MatrixItemDetailModal isOpen={true} onClose={onClose} item={varItem} />)
    expect(screen.getByText(/Usé tarjeta ajena/i)).toBeInTheDocument()
    expect(screen.getByText(/Cuotas variables/i)).toBeInTheDocument()
    expect(screen.getByText(/Capital Prestado/i)).toBeInTheDocument()
    expect(screen.getByText(/Intereses Acordados/i)).toBeInTheDocument()
    expect(screen.getByText(/Recargo Mantención/i)).toBeInTheDocument()
    expect(screen.getByText(/A quién le debo:/i)).toBeInTheDocument()

    // WhatsApp payable wording
    fireEvent.click(screen.getByRole('button', { name: /Copiar WhatsApp/i }))
    expect(writeTextMock).toHaveBeenCalledWith(expect.stringContaining('mi compromiso de pago'))

    // Backdrop click closes
    fireEvent.click(screen.getByRole('dialog'))
    expect(onClose).toHaveBeenCalledTimes(1)

    // Non-Escape key ignored
    fireEvent.keyDown(window, { key: 'Enter' })
    expect(onClose).toHaveBeenCalledTimes(1)

    // Fallback search by subcategory name (DIRECT_LOAN_GIVEN + Included maintenance fee)
    rerender(
      <MatrixItemDetailModal
        isOpen={true}
        onClose={onClose}
        item={{
          id: 'given-1',
          name: 'Préstamo Dado',
          categoryName: 'P2P',
          totalInRange: 100000,
          periods: ['2026-08'],
          cells: { '2026-08': 100000 },
        }}
      />,
    )
    expect(screen.getByText(/Préstamo otorgado/i)).toBeInTheDocument()
    expect(screen.getByText('Incluido')).toBeInTheDocument()

    // DIRECT_LOAN_TAKEN, generic P2P, EXPENSE, and default bank badges
    rerender(
      <MatrixItemDetailModal
        isOpen={true}
        onClose={onClose}
        item={{
          id: 'taken-1',
          name: 'Préstamo Tomado',
          categoryName: 'P2P',
          totalInRange: 50000,
          periods: ['2026-08'],
          cells: { '2026-08': 50000 },
          p2pRole: 'DIRECT_LOAN_TAKEN',
          thirdPartyName: 'Sofía',
        }}
      />,
    )
    expect(screen.getByText(/Préstamo recibido/i)).toBeInTheDocument()

    rerender(
      <MatrixItemDetailModal
        isOpen={true}
        onClose={onClose}
        item={{
          id: 'p2p-gen',
          name: 'Otro P2P',
          categoryName: 'P2P',
          totalInRange: 50000,
          periods: [],
          cells: {},
          type: 'P2P_DEBT',
          thirdPartyName: 'Martín',
        }}
      />,
    )
    expect(screen.getByText(/Deuda con terceros/i)).toBeInTheDocument()
    expect(screen.getByText(/Persona \/ Tercero:/i)).toBeInTheDocument()

    rerender(
      <MatrixItemDetailModal
        isOpen={true}
        onClose={onClose}
        item={{
          id: 'exp-1',
          name: 'Internet',
          categoryName: 'Servicios',
          totalInRange: 30000,
          periods: ['2026-08'],
          cells: { '2026-08': 30000 },
          type: 'EXPENSE',
        }}
      />,
    )
    expect(screen.getByText(/Gasto Recurrente/i)).toBeInTheDocument()
    expect(screen.getByText(/Gasto Fijo \/ Mensual/i)).toBeInTheDocument()

    rerender(
      <MatrixItemDetailModal
        isOpen={true}
        onClose={onClose}
        item={{
          id: 'bank-1',
          name: 'Crédito Auto',
          categoryName: 'Bancos',
          totalInRange: 0,
          periods: ['2026-08'],
          cells: { '2026-08': 0 },
        }}
      />,
    )
    expect(screen.getByText(/Crédito \/ Deuda/i)).toBeInTheDocument()
    expect(screen.getByText('Al día')).toBeInTheDocument()
  })

  it('resolves credit card account directly and via purchaseId', () => {
    useObligationsStore.setState({ obligations: {}, installments: {} })
    useCreditCardStore.setState({
      accounts: {
        'cc-1': {
          id: 'cc-1',
          institution: 'Banco Itaú',
          accountName: 'Black',
          creditLimitCents: toMoney(5000000),
          closingDay: 20,
          dueDay: 5,
          plastics: [],
          createdAt: '',
          updatedAt: '',
        },
      },
      purchases: {
        'pur-1': {
          id: 'pur-1',
          accountId: 'cc-1',
          plasticId: 'pl-1',
          description: 'TV',
          purchaseDate: '2026-08-01',
          totalAmountCents: toMoney(300000),
          totalInstallments: 3,
          firstInstallmentPeriod: '2026-08',
          payerType: 'PROPIO',
          createdAt: '',
          updatedAt: '',
        },
      },
    })

    const { rerender } = render(
      <MatrixItemDetailModal
        isOpen={true}
        onClose={vi.fn()}
        item={{
          id: 'cc-item',
          name: 'Itaú Black',
          categoryName: 'Tarjetas',
          totalInRange: 100000,
          periods: ['2026-08'],
          cells: { '2026-08': 100000 },
          cardAccountId: 'cc-1',
        }}
      />,
    )
    expect(screen.getByText(/Tarjeta de Crédito/i)).toBeInTheDocument()
    expect(screen.getByText(/Banco Itaú - Black/i)).toBeInTheDocument()

    rerender(
      <MatrixItemDetailModal
        isOpen={true}
        onClose={vi.fn()}
        item={{
          id: 'pur-item',
          name: 'TV',
          categoryName: 'Tarjetas',
          totalInRange: 300000,
          periods: ['2026-08'],
          cells: { '2026-08': 100000 },
          purchaseId: 'pur-1',
        }}
      />,
    )
    expect(screen.getByText(/Banco Itaú - Black/i)).toBeInTheDocument()
  })
})
