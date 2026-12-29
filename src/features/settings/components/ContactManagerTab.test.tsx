import { describe, it, expect, beforeEach } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import { ContactManagerTab } from './ContactManagerTab'
import { useObligationsStore } from '@/features/obligations/store/obligationsSlice'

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
})
