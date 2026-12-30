import { describe, it, expect, beforeEach } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import { CategoryManagerTab } from './CategoryManagerTab'
import { useObligationsStore } from '@/features/obligations/store/obligationsSlice'

import type { Money } from '@/shared/types/domain'

describe('CategoryManagerTab', () => {
  beforeEach(() => {
    // Reset categories and obligations to initial state
    useObligationsStore.setState({
      categories: {
        'cat-bancos': {
          id: 'cat-bancos',
          name: 'Bancos & Créditos',
          color: 'emerald',
          createdAt: '2026-01-01T00:00:00.000Z',
          updatedAt: '2026-01-01T00:00:00.000Z',
        },
        'cat-servicios': {
          id: 'cat-servicios',
          name: 'Servicios Básicos',
          color: 'sky',
          createdAt: '2026-01-01T00:00:00.000Z',
          updatedAt: '2026-01-01T00:00:00.000Z',
        },
      },
      obligations: {
        'ob-1': {
          id: 'ob-1',
          categoryId: 'cat-bancos',
          subcategory: 'Banco Estado',
          detail: 'Crédito Consumo',
          type: 'DEBT',
          totalAmountCents: 500000 as Money,
          totalInstallments: 12,
          currentInstallment: 1,
          installmentAmountCents: 45000 as Money,
          startDate: '2026-01-01',
          dueDay: 5,
          status: 'PENDING',
          createdAt: '2026-01-01T00:00:00.000Z',
          updatedAt: '2026-01-01T00:00:00.000Z',
        },
      },
    })
  })

  it('renders existing categories and their usage count', () => {
    render(<CategoryManagerTab />)

    expect(screen.getByText('Bancos & Créditos')).toBeInTheDocument()
    expect(screen.getByText('Servicios Básicos')).toBeInTheDocument()
    expect(screen.getByText('1 obligación asociada')).toBeInTheDocument()
    expect(screen.getByText('0 obligaciones asociadas')).toBeInTheDocument()
  })

  it('creates a new category when form is submitted', () => {
    render(<CategoryManagerTab />)

    const input = screen.getByPlaceholderText(/ej\. gimnasio/i)
    fireEvent.change(input, { target: { value: 'Streaming & Juegos' } })

    const submitBtn = screen.getByRole('button', { name: /agregar/i })
    fireEvent.click(submitBtn)

    expect(screen.getByText('Streaming & Juegos')).toBeInTheDocument()
    expect(screen.getByText(/creada exitosamente/i)).toBeInTheDocument()
  })

  it('blocks deletion of a category that has active obligations', () => {
    render(<CategoryManagerTab />)

    const categoryRows = screen.getByTestId('category-row-cat-bancos')
    const deleteBtn = categoryRows.querySelector('button:last-child')!

    fireEvent.click(deleteBtn)

    expect(
      screen.getByText(/no se puede eliminar la categoría.*porque está en uso/i),
    ).toBeInTheDocument()
    // Bancos should still exist in store
    expect(useObligationsStore.getState().categories['cat-bancos']).toBeDefined()
  })

  it('allows deletion of a category with 0 obligations', () => {
    render(<CategoryManagerTab />)

    const categoryRow = screen.getByTestId('category-row-cat-servicios')
    const deleteBtn = categoryRow.querySelector('button:last-child')!

    fireEvent.click(deleteBtn)

    expect(screen.getByText(/eliminada exitosamente/i)).toBeInTheDocument()
    expect(useObligationsStore.getState().categories['cat-servicios']).toBeUndefined()
  })

  it('validates empty name, duplicate name, and dismisses alerts', () => {
    render(<CategoryManagerTab />)

    // Empty name
    fireEvent.click(screen.getByRole('button', { name: /agregar/i }))
    expect(screen.getByRole('alert')).toHaveTextContent(/no puede estar vacío/i)
    fireEvent.click(screen.getByRole('button', { name: /cerrar mensaje de error/i }))
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()

    // Duplicate name (case-insensitive)
    fireEvent.change(screen.getByPlaceholderText(/ej\. gimnasio/i), {
      target: { value: 'servicios básicos' },
    })
    fireEvent.click(screen.getByRole('button', { name: /agregar/i }))
    expect(screen.getByRole('alert')).toHaveTextContent(/ya existe una categoría/i)
  })

  it('edits category name and color, cancels edit, and deletes while editing', () => {
    render(<CategoryManagerTab />)

    const serviciosRow = screen.getByTestId('category-row-cat-servicios')
    fireEvent.click(serviciosRow.querySelector('button:first-child')!)
    expect(screen.getByText(/editar categoría/i)).toBeInTheDocument()

    // Cancel edit
    fireEvent.click(screen.getByRole('button', { name: /cancelar edición/i }))
    expect(screen.getByText(/nueva categoría/i)).toBeInTheDocument()

    // Edit again, pick a color, save
    fireEvent.click(serviciosRow.querySelector('button:first-child')!)
    const colorButtons = screen.getByRole('group', { name: /color de identificación/i }).querySelectorAll('button')
    if (colorButtons[1]) fireEvent.click(colorButtons[1])
    fireEvent.change(screen.getByPlaceholderText(/ej\. gimnasio/i), {
      target: { value: 'Servicios Hogar' },
    })
    fireEvent.click(screen.getByRole('button', { name: /^guardar$/i }))
    expect(screen.getByText('Servicios Hogar')).toBeInTheDocument()

    // Delete the category while editing it
    const updatedRow = screen.getByTestId('category-row-cat-servicios')
    fireEvent.click(updatedRow.querySelector('button:first-child')!)
    fireEvent.click(updatedRow.querySelector('button:last-child')!)
    expect(useObligationsStore.getState().categories['cat-servicios']).toBeUndefined()
    expect(screen.getByText(/nueva categoría/i)).toBeInTheDocument()
  })

  it('handles category without explicit color and allows dismissing success toast', () => {
    useObligationsStore.setState({
      categories: {
        'cat-nocolor': {
          id: 'cat-nocolor',
          name: 'Sin Color',
          color: '',
          createdAt: '2026-01-01T00:00:00.000Z',
          updatedAt: '2026-01-01T00:00:00.000Z',
        },
      },
      obligations: {},
    })

    render(<CategoryManagerTab />)
    const row = screen.getByTestId('category-row-cat-nocolor')
    fireEvent.click(row.querySelector('button:first-child')!)
    expect(screen.getByDisplayValue('Sin Color')).toBeInTheDocument()

    fireEvent.change(screen.getByPlaceholderText(/ej\. gimnasio/i), {
      target: { value: 'Otro Color' },
    })
    fireEvent.click(screen.getByRole('button', { name: /^guardar$/i }))

    // Creating a new category shows the dismissible success toast
    fireEvent.change(screen.getByPlaceholderText(/ej\. gimnasio/i), {
      target: { value: 'Nueva Toast' },
    })
    fireEvent.click(screen.getByRole('button', { name: /agregar/i }))
    expect(screen.getByRole('status')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: /cerrar mensaje de confirmación/i }))
    expect(screen.queryByRole('status')).not.toBeInTheDocument()
  })
})
