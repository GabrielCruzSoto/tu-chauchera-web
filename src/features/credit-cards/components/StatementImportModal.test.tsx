import { describe, it, expect, beforeEach, vi } from 'vitest'
import { render, screen, fireEvent, waitFor, createEvent } from '@testing-library/react'
import React from 'react'
import { StatementImportModal } from './StatementImportModal'
import { useCreditCardStore } from '../store/creditCardSlice'
import { toMoney } from '@/shared/types/money'
import type { CreditCardAccount, CreditCardPurchase } from '@/shared/types/domain'
import type { ParsedStatementResult, ParsedStatementTransaction } from '../parsers/statementParser'

vi.mock('../parsers/pdfReader', () => ({
  extractTextFromPdf: vi.fn(),
}))

vi.mock('../parsers/statementParser', () => ({
  parseStatementText: vi.fn(),
}))

import { extractTextFromPdf } from '../parsers/pdfReader'
import { parseStatementText } from '../parsers/statementParser'

const mockExtractTextFromPdf = vi.mocked(extractTextFromPdf)
const mockParseStatementText = vi.mocked(parseStatementText)

function makeTx(overrides: Partial<ParsedStatementTransaction> = {}): ParsedStatementTransaction {
  return {
    id: 'tx-1',
    date: '2026-04-15',
    description: 'FALABELLA PARQUE ARAUCO',
    currentInstallment: 1,
    totalInstallments: 1,
    amountCents: toMoney(45990),
    isThirdParty: false,
    selected: true,
    ...overrides,
  }
}

function makeAccount(overrides: Partial<CreditCardAccount> = {}): CreditCardAccount {
  return {
    id: 'acc-1',
    institution: 'CMR Falabella',
    accountName: 'Mastercard Elite',
    creditLimitCents: toMoney(2000000),
    hasInternationalLimit: false,
    closingDay: 20,
    dueDay: 5,
    plastics: [
      {
        id: 'plastic-1',
        accountId: 'acc-1',
        holderName: 'Gabriel Cruz',
        lastFourDigits: '1234',
        type: 'TITULAR',
        createdAt: '2026-01-01',
        updatedAt: '2026-01-01',
      },
      {
        id: 'plastic-2',
        accountId: 'acc-1',
        holderName: 'Laura Soto',
        lastFourDigits: '5678',
        type: 'ADICIONAL',
        createdAt: '2026-01-01',
        updatedAt: '2026-01-01',
      },
    ],
    paidPeriods: [],
    createdAt: '2026-01-01',
    updatedAt: '2026-01-01',
    ...overrides,
  }
}

function makeMockPdfFile(name: string, type: string): File {
  const file = new File(['%PDF-1.4 fake'], name, { type })
  Object.defineProperty(file, 'arrayBuffer', {
    value: vi.fn().mockResolvedValue(new ArrayBuffer(8)),
  })
  return file
}

describe('StatementImportModal', () => {
  const account1 = makeAccount()
  const account2 = makeAccount({
    id: 'acc-2',
    institution: 'Tenpo',
    accountName: 'Tarjeta Tenpo',
    plastics: [
      {
        id: 'plastic-3',
        accountId: 'acc-2',
        holderName: 'Gabriel Tenpo',
        lastFourDigits: '9999',
        type: 'TITULAR',
        createdAt: '2026-01-01',
        updatedAt: '2026-01-01',
      },
    ],
  })

  const existingPurchase: CreditCardPurchase = {
    id: 'existing-1',
    accountId: 'acc-1',
    plasticId: 'plastic-1',
    description: 'DUPLICADA STORE',
    purchaseDate: '2026-04-10',
    firstInstallmentPeriod: '2026-05',
    totalAmountCents: toMoney(15000),
    totalInstallments: 1,
    payerType: 'PROPIO',
    createdAt: '2026-04-10',
    updatedAt: '2026-04-10',
  }

  const ongoingPurchase: CreditCardPurchase = {
    id: 'ongoing-1',
    accountId: 'acc-1',
    plasticId: 'plastic-1',
    description: 'NOTEBOOK CUOTAS',
    purchaseDate: '2026-02-01',
    firstInstallmentPeriod: '2026-03',
    totalAmountCents: toMoney(300000),
    totalInstallments: 6,
    payerType: 'TERCERO',
    thirdPartyReceivable: {
      id: 'rec-ongoing-1',
      purchaseId: 'ongoing-1',
      thirdPartyName: 'Carlos',
      totalOwedCents: toMoney(300000),
      amountCollectedCents: toMoney(0),
      status: 'PENDIENTE',
      repayments: [],
    },
    createdAt: '2026-02-01',
    updatedAt: '2026-02-01',
  }

  beforeEach(() => {
    vi.clearAllMocks()
    useCreditCardStore.setState({
      accounts: {
        [account1.id]: account1,
        [account2.id]: account2,
      },
      purchases: {
        [existingPurchase.id]: existingPurchase,
        [ongoingPurchase.id]: ongoingPurchase,
      },
      isLoaded: true,
    })
  })

  it('returns null when isOpen is false', () => {
    const { container } = render(<StatementImportModal isOpen={false} onClose={vi.fn()} />)
    expect(container.firstChild).toBeNull()
  })

  it('shows warning when there are no registered accounts', () => {
    useCreditCardStore.setState({ accounts: {}, purchases: {}, isLoaded: true })
    render(<StatementImportModal isOpen={true} onClose={vi.fn()} />)

    expect(
      screen.getByText(/Debes registrar al menos una tarjeta de crédito antes de importar/i),
    ).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Analizar Movimientos/i })).toBeDisabled()
    expect(screen.getByText(/Importador de Estado de Cuenta/i)).toBeInTheDocument()
  })

  it('calls onClose from header close button and Cancelar button', () => {
    const onClose = vi.fn()
    render(<StatementImportModal isOpen={true} onClose={onClose} />)

    fireEvent.click(screen.getByRole('button', { name: /Cerrar importador de estado de cuenta/i }))
    expect(onClose).toHaveBeenCalledTimes(1)

    fireEvent.click(screen.getByRole('button', { name: 'Cancelar' }))
    expect(onClose).toHaveBeenCalledTimes(2)
  })

  it('allows selecting a different target account', () => {
    render(<StatementImportModal isOpen={true} onClose={vi.fn()} />)

    const select = screen.getByLabelText(/Tarjeta de Crédito Destino/i)
    fireEvent.change(select, { target: { value: 'acc-2' } })
    expect(select).toHaveValue('acc-2')
    expect(screen.getByText(/Importador de Estado de Cuenta \(Tenpo\)/i)).toBeInTheDocument()
  })

  it('shows custom error message for unsupported statement text', () => {
    const unsupportedResult: ParsedStatementResult = {
      institution: 'UNSUPPORTED',
      isSupported: false,
      errorMessage: 'Banco no soportado',
      transactions: [],
    }
    mockParseStatementText.mockReturnValue(unsupportedResult)

    render(<StatementImportModal isOpen={true} onClose={vi.fn()} />)

    const textarea = screen.getByLabelText(/Pegar texto de movimientos/i)
    fireEvent.change(textarea, { target: { value: 'Estado de cuenta Banco X' } })
    fireEvent.click(screen.getByRole('button', { name: /Analizar Movimientos/i }))

    expect(screen.getByText(/Banco no soportado/i)).toBeInTheDocument()
  })

  it('shows fallback error message when unsupported result has no errorMessage', () => {
    mockParseStatementText.mockReturnValue({
      institution: 'BANCO_FALABELLA',
      isSupported: false,
      transactions: [],
    })

    render(<StatementImportModal isOpen={true} onClose={vi.fn()} />)

    const textarea = screen.getByLabelText(/Pegar texto de movimientos/i)
    fireEvent.change(textarea, { target: { value: 'Texto raro' } })
    fireEvent.click(screen.getByRole('button', { name: /Analizar Movimientos/i }))

    expect(
      screen.getByText(/La institución o formato del estado de cuenta no está soportado/i),
    ).toBeInTheDocument()
  })

  it('shows error message when no recognizable transactions are found', () => {
    mockParseStatementText.mockReturnValue({
      institution: 'BANCO_FALABELLA',
      isSupported: true,
      transactions: [],
    })

    render(<StatementImportModal isOpen={true} onClose={vi.fn()} />)

    const textarea = screen.getByLabelText(/Pegar texto de movimientos/i)
    fireEvent.change(textarea, { target: { value: 'Cabecera sin compras' } })
    fireEvent.click(screen.getByRole('button', { name: /Analizar Movimientos/i }))

    expect(
      screen.getByText(/No se encontraron líneas de compra reconocibles en el PDF/i),
    ).toBeInTheDocument()
  })

  it('parses manual text into preview with duplicate, ongoing, plastic matching, and interactive edits', () => {
    const onClose = vi.fn()
    mockParseStatementText.mockReturnValue({
      institution: 'BANCO_FALABELLA',
      isSupported: true,
      transactions: [
        makeTx({
          id: 'tx-new-matched',
          date: '2026-04-15',
          description: 'TIENDA UNO',
          amountCents: toMoney(60000),
          totalInstallments: 3,
          currentInstallment: 1,
          firstInstallmentPeriod: '2026-05',
          suggestedPlasticLastFour: '5678',
          selected: true,
        }),
        makeTx({
          id: 'tx-new-unmatched',
          date: '2026-04-16',
          description: 'CAFE DOS',
          amountCents: toMoney(5000),
          totalInstallments: 1,
          currentInstallment: 1,
          suggestedPlasticLastFour: '0000',
          selected: true,
        }),
        makeTx({
          id: 'tx-dup',
          date: '2026-04-10',
          description: 'DUPLICADA STORE',
          amountCents: toMoney(15000),
          totalInstallments: 1,
          currentInstallment: 1,
          selected: true,
        }),
        makeTx({
          id: 'tx-ongoing',
          date: '2026-04-12',
          description: 'NOTEBOOK CUOTAS',
          amountCents: toMoney(300000),
          totalInstallments: 6,
          currentInstallment: 2,
          firstInstallmentPeriod: '2026-03',
          selected: true,
        }),
      ],
    })

    render(<StatementImportModal isOpen={true} onClose={onClose} />)

    fireEvent.change(screen.getByLabelText(/Pegar texto de movimientos/i), {
      target: { value: '15/04/2026 TIENDA UNO 01/03 $ 60.000' },
    })
    fireEvent.click(screen.getByRole('button', { name: /Analizar Movimientos/i }))

    // Summary counts
    expect(screen.getByText(/Transacciones detectadas:/i)).toBeInTheDocument()
    expect(screen.getByText(/Seleccionadas para importar: 2/i)).toBeInTheDocument()

    // Duplicate & ongoing badges
    expect(screen.getByText(/Ya registrada/i)).toBeInTheDocument()
    expect(screen.getByText(/Cuota en curso/i)).toBeInTheDocument()
    expect(screen.getByText(/1ª Cuota: 2026-05/i)).toBeInTheDocument()
    expect(screen.getAllByText(/\/mes\)/i)).toHaveLength(2)

    // Check matched plastic was pre-selected on first row
    const plasticSelects = screen.getAllByRole('combobox')
    expect(plasticSelects[0]).toHaveValue('plastic-2')
    expect(plasticSelects[1]).toHaveValue('plastic-1')

    // Change plastic on second row
    fireEvent.change(plasticSelects[1]!, { target: { value: 'plastic-2' } })
    expect(plasticSelects[1]).toHaveValue('plastic-2')

    // Toggle payer on first row to TERCERO and fill name
    const ownButtons = screen.getAllByRole('button', { name: /Propio/i })
    fireEvent.click(ownButtons[0]!)
    const thirdPartyInput = screen.getByDisplayValue('')
    fireEvent.change(thirdPartyInput, { target: { value: 'Ana Pérez' } })
    expect(thirdPartyInput).toHaveValue('Ana Pérez')

    // Toggle payer on ongoing row (currently TERCERO) back to PROPIO
    const thirdPartyButtons = screen.getAllByRole('button', { name: /Tercero/i })
    fireEvent.click(thirdPartyButtons[1]!)

    // Toggle selection checkbox on second row off
    const checkboxes = screen.getAllByRole('checkbox')
    expect(checkboxes[0]).toBeChecked()
    expect(checkboxes[1]).toBeChecked()
    expect(checkboxes[2]).not.toBeChecked()
    expect(checkboxes[3]).not.toBeChecked()
    fireEvent.click(checkboxes[1]!)
    expect(screen.getByText(/Seleccionadas para importar: 1/i)).toBeInTheDocument()

    // Go back to edit text and re-analyze
    fireEvent.click(screen.getByRole('button', { name: /Volver a editar texto/i }))
    expect(screen.getByLabelText(/Pegar texto de movimientos/i)).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: /Analizar Movimientos/i }))

    // Confirm import of the 2 newly matched rows (fresh parse)
    fireEvent.click(screen.getByRole('button', { name: /Confirmar e Importar 2 Compras/i }))
    expect(onClose).toHaveBeenCalledTimes(1)

    const allPurchases = Object.values(useCreditCardStore.getState().purchases)
    expect(allPurchases.some(p => p.description === 'TIENDA UNO')).toBe(true)
    expect(allPurchases.some(p => p.description === 'CAFE DOS')).toBe(true)
  })

  it('disables confirm button when all preview rows are deselected', () => {
    mockParseStatementText.mockReturnValue({
      institution: 'BANCO_FALABELLA',
      isSupported: true,
      transactions: [makeTx({ id: 'tx-only', selected: true })],
    })

    render(<StatementImportModal isOpen={true} onClose={vi.fn()} />)
    fireEvent.change(screen.getByLabelText(/Pegar texto de movimientos/i), {
      target: { value: '15/04/2026 FALABELLA $45.990' },
    })
    fireEvent.click(screen.getByRole('button', { name: /Analizar Movimientos/i }))

    const checkbox = screen.getByRole('checkbox')
    fireEvent.click(checkbox)
    expect(screen.getByRole('button', { name: /Confirmar e Importar 0 Compras/i })).toBeDisabled()
  })

  it('renders single plastic label and fallback Titular when account has no plastics', () => {
    const emptyPlasticAccount = makeAccount({ id: 'acc-no-plastic', plastics: [] })
    useCreditCardStore.setState({
      accounts: {
        [account2.id]: account2,
        [emptyPlasticAccount.id]: emptyPlasticAccount,
      },
      purchases: {},
      isLoaded: true,
    })
    mockParseStatementText.mockReturnValue({
      institution: 'TENPO',
      isSupported: true,
      transactions: [makeTx({ id: 'tx-single', description: 'UBER TRIP', selected: true })],
    })

    const { rerender } = render(<StatementImportModal isOpen={true} onClose={vi.fn()} />)
    fireEvent.change(screen.getByLabelText(/Pegar texto de movimientos/i), {
      target: { value: '21/07/2026 UBER TRIP $5.696' },
    })
    fireEvent.click(screen.getByRole('button', { name: /Analizar Movimientos/i }))
    expect(screen.getByText('Gabriel Tenpo')).toBeInTheDocument()

    // Test account with 0 plastics
    useCreditCardStore.setState({
      accounts: { [emptyPlasticAccount.id]: emptyPlasticAccount },
      purchases: {},
      isLoaded: true,
    })
    rerender(<StatementImportModal isOpen={true} onClose={vi.fn()} />)
    expect(screen.getByText('Titular')).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: /Confirmar e Importar 1 Compras/i }))
    const imported = Object.values(useCreditCardStore.getState().purchases)
    expect(imported).toHaveLength(1)
    expect(imported[0]?.plasticId).toBeTruthy()
  })

  it('handles PDF file upload success, MIME-type match, invalid extension, empty upload, and error', async () => {
    const consoleErrorSpy = vi.spyOn(console, 'error').mockImplementation(() => undefined)
    render(<StatementImportModal isOpen={true} onClose={vi.fn()} />)

    const fileInput = document.querySelector('input[type="file"]') as HTMLInputElement
    expect(fileInput).not.toBeNull()

    // Empty file list
    fireEvent.change(fileInput, { target: { files: [] } })

    // Invalid file type
    const txtFile = new File(['hello'], 'notes.txt', { type: 'text/plain' })
    fireEvent.change(fileInput, { target: { files: [txtFile] } })
    expect(screen.getByText(/Por favor sube un archivo con formato PDF/i)).toBeInTheDocument()

    // Error while reading PDF
    mockExtractTextFromPdf.mockRejectedValueOnce(new Error('Encrypted PDF'))
    const badPdf = makeMockPdfFile('locked.pdf', 'application/pdf')
    fireEvent.change(fileInput, { target: { files: [badPdf] } })
    await waitFor(() => {
      expect(screen.getByText(/Error al leer el archivo PDF/i)).toBeInTheDocument()
    })
    expect(consoleErrorSpy).toHaveBeenCalled()

    // Valid PDF via MIME type without .pdf extension, with deferred promise to check loading state
    let resolvePdf!: (value: string) => void
    mockExtractTextFromPdf.mockImplementationOnce(
      () =>
        new Promise(resolve => {
          resolvePdf = resolve
        }),
    )
    mockParseStatementText.mockReturnValue({
      institution: 'BANCO_FALABELLA',
      isSupported: true,
      transactions: [makeTx({ id: 'tx-pdf', description: 'COMPRA PDF' })],
    })
    const validMimePdf = makeMockPdfFile('statement', 'application/pdf')
    const refreshedFileInput = document.querySelector('input[type="file"]') as HTMLInputElement
    fireEvent.change(refreshedFileInput, { target: { files: [validMimePdf] } })

    await waitFor(() => {
      expect(
        screen.getByText(/Leyendo y procesando archivo PDF localmente/i),
      ).toBeInTheDocument()
    })
    resolvePdf('15/04/2026 COMPRA PDF $10.000')
    await waitFor(() => {
      expect(screen.getByText('COMPRA PDF')).toBeInTheDocument()
    })

    consoleErrorSpy.mockRestore()
  })

  it('handles drag over, drag leave (inside and outside), empty drop, and PDF drop', async () => {
    mockExtractTextFromPdf.mockResolvedValueOnce('15/04/2026 DROP PURCHASE $12.000')
    mockParseStatementText.mockReturnValue({
      institution: 'BANCO_FALABELLA',
      isSupported: true,
      transactions: [makeTx({ id: 'tx-drop', description: 'DROP PURCHASE' })],
    })

    render(<StatementImportModal isOpen={true} onClose={vi.fn()} />)
    const dropPrompt = screen.getByText(/Arrastra tu archivo PDF aquí/i)
    const dropzone = dropPrompt.parentElement as HTMLDivElement

    // dragOver activates dragging state
    fireEvent.dragOver(dropzone)
    expect(screen.getByText(/¡Suelta tu archivo PDF aquí!/i)).toBeInTheDocument()

    // second dragOver when already dragging keeps state
    fireEvent.dragOver(dropzone)
    expect(screen.getByText(/¡Suelta tu archivo PDF aquí!/i)).toBeInTheDocument()

    // dragLeave to child inside dropzone keeps dragging state
    const innerText = screen.getByText(/¡Suelta tu archivo PDF aquí!/i)
    const innerLeaveEvent = createEvent.dragLeave(dropzone)
    Object.defineProperty(innerLeaveEvent, 'relatedTarget', { value: innerText })
    fireEvent(dropzone, innerLeaveEvent)
    expect(screen.getByText(/¡Suelta tu archivo PDF aquí!/i)).toBeInTheDocument()

    // dragLeave outside resets dragging state
    const outerLeaveEvent = createEvent.dragLeave(dropzone)
    Object.defineProperty(outerLeaveEvent, 'relatedTarget', { value: document.body })
    fireEvent(dropzone, outerLeaveEvent)
    expect(screen.getByText(/Arrastra tu archivo PDF aquí/i)).toBeInTheDocument()

    // drop with no files
    fireEvent.drop(dropzone, { dataTransfer: { files: [] } })
    expect(mockExtractTextFromPdf).not.toHaveBeenCalled()

    // drop with valid PDF file
    const droppedPdf = makeMockPdfFile('cartola.pdf', '')
    fireEvent.drop(dropzone, { dataTransfer: { files: [droppedPdf] } })
    await waitFor(() => {
      expect(screen.getByText('DROP PURCHASE')).toBeInTheDocument()
    })
  })
})
