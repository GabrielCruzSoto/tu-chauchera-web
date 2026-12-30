import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import type { ReactElement } from 'react'
import { ErrorBoundary } from './ErrorBoundary'

function Thrower({ message }: { message: string }): ReactElement {
  throw new Error(message)
}

describe('ErrorBoundary', () => {
  const originalLocation = window.location

  beforeEach(() => {
    vi.restoreAllMocks()
    sessionStorage.clear()
    localStorage.clear()
    Object.defineProperty(window, 'location', {
      configurable: true,
      value: {
        ...originalLocation,
        reload: vi.fn(),
        href: 'http://localhost/',
      },
    })
  })

  afterEach(() => {
    Object.defineProperty(window, 'location', {
      configurable: true,
      value: originalLocation,
    })
  })

  it('renders children when no error occurs', () => {
    render(
      <ErrorBoundary>
        <div>Contenido seguro</div>
      </ErrorBoundary>,
    )
    expect(screen.getByText('Contenido seguro')).toBeInTheDocument()
  })

  it('catches errors, renders fallback UI with message, and reloads on reset click', () => {
    const consoleSpy = vi.spyOn(console, 'error').mockImplementation(() => {})

    render(
      <ErrorBoundary>
        <Thrower message="Fallo crítico de prueba" />
      </ErrorBoundary>,
    )

    expect(screen.getByText('Algo salió mal')).toBeInTheDocument()
    expect(screen.getByText('Fallo crítico de prueba')).toBeInTheDocument()
    expect(consoleSpy).toHaveBeenCalled()

    fireEvent.click(screen.getByRole('button', { name: 'Recargar aplicación' }))
    expect(window.location.reload).toHaveBeenCalledTimes(1)
  })

  it('clears storage and redirects to / on session reset click and hides empty error message', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    sessionStorage.setItem('k', 'v')
    localStorage.setItem('k2', 'v2')

    render(
      <ErrorBoundary>
        <Thrower message="" />
      </ErrorBoundary>,
    )

    expect(screen.getByText('Algo salió mal')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Reiniciar sesión' }))
    expect(sessionStorage.getItem('k')).toBeNull()
    expect(localStorage.getItem('k2')).toBeNull()
    expect(window.location.href).toBe('/')
  })
})
