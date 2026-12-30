import React from 'react'
import { render, screen, fireEvent } from '@testing-library/react'
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { PrivacyPolicyPage } from './PrivacyPolicyPage'

describe('PrivacyPolicyPage Component', () => {
  const mockOnBack = vi.fn()

  beforeEach(() => {
    vi.clearAllMocks()
    window.scrollTo = vi.fn()
    Object.assign(navigator, {
      clipboard: {
        writeText: vi.fn().mockImplementation(() => Promise.resolve()),
      },
    })
  })

  it('renders main title, badges and key sections', () => {
    render(<PrivacyPolicyPage onBack={mockOnBack} />)

    expect(
      screen.getByRole('heading', { level: 1, name: /política de privacidad de tu chauchera/i }),
    ).toBeInTheDocument()
    expect(screen.getByText(/Vigente \(v1\.0\.0\)/i)).toBeInTheDocument()
    expect(screen.getByText(/Local-First & Zero-Backend/i)).toBeInTheDocument()
    expect(screen.getAllByText(/Cifrado AES-256-GCM/i).length).toBeGreaterThanOrEqual(1)

    // Table of contents and section titles
    expect(screen.getAllByText(/1\. Introducción y Responsable/i).length).toBeGreaterThanOrEqual(1)
    expect(
      screen.getByText(
        /1\.5 Compromiso de Mantenimiento Técnico y Exención de Responsabilidad Legal/i,
      ),
    ).toBeInTheDocument()
    expect(screen.getAllByText(/2\. Datos Personales Recopilados/i).length).toBeGreaterThanOrEqual(
      1,
    )
    expect(
      screen.getAllByText(/5\. Arquitectura Técnica y Seguridad/i).length,
    ).toBeGreaterThanOrEqual(1)
  })

  it('calls onBack when clicking Volver button', () => {
    render(<PrivacyPolicyPage onBack={mockOnBack} />)

    const backBtn = screen.getByRole('button', { name: /volver a la aplicación/i })
    expect(backBtn).toBeInTheDocument()

    fireEvent.click(backBtn)
    expect(mockOnBack).toHaveBeenCalledTimes(1)
  })

  it('copies link to clipboard when clicking Copiar Enlace', async () => {
    render(<PrivacyPolicyPage onBack={mockOnBack} />)

    const copyBtn = screen.getByRole('button', { name: /copiar enlace/i })
    fireEvent.click(copyBtn)

    expect(navigator.clipboard.writeText).toHaveBeenCalledWith(
      expect.stringContaining('/privacidad'),
    )
    expect(await screen.findByText('✓ Copiado')).toBeInTheDocument()
  })

  it('handles markdown download trigger', () => {
    const createObjectURLMock = vi.fn(() => 'blob:mock-url')
    const revokeObjectURLMock = vi.fn()
    global.URL.createObjectURL = createObjectURLMock
    global.URL.revokeObjectURL = revokeObjectURLMock

    render(<PrivacyPolicyPage onBack={mockOnBack} />)

    const downloadBtn = screen.getByRole('button', { name: /descargar documento en markdown/i })
    expect(downloadBtn).toBeInTheDocument()

    fireEvent.click(downloadBtn)
    expect(createObjectURLMock).toHaveBeenCalled()
    expect(revokeObjectURLMock).toHaveBeenCalledWith('blob:mock-url')
  })

  it('scrolls to section when clicking an item from table of contents', () => {
    const scrollIntoViewMock = vi.fn()
    const targetElem = document.createElement('div')
    targetElem.id = 'seccion-5'
    targetElem.scrollIntoView = scrollIntoViewMock
    document.body.appendChild(targetElem)

    render(<PrivacyPolicyPage onBack={mockOnBack} />)

    const tocItemBtn = screen.getByRole('button', { name: /5\. Arquitectura Técnica y Seguridad/i })
    fireEvent.click(tocItemBtn)

    expect(scrollIntoViewMock).toHaveBeenCalledWith({ behavior: 'smooth', block: 'start' })
    document.body.removeChild(targetElem)
  })

  it('handles clipboard error, missing onNavigateToTerms fallback, and inline/block markdown variants', async () => {
    Object.assign(navigator, {
      clipboard: {
        writeText: vi.fn().mockRejectedValue(new Error('denied')),
      },
    })

    const { unmount } = render(<PrivacyPolicyPage onBack={mockOnBack} />)
    fireEvent.click(screen.getByRole('button', { name: /copiar enlace/i }))
    await Promise.resolve()
    expect(screen.queryByText('✓ Copiado')).not.toBeInTheDocument()
    expect(screen.getAllByRole('link', { name: /condiciones del servicio/i })[0]).toHaveAttribute(
      'href',
      '/terminos',
    )
    unmount()

    // With onNavigateToTerms callback
    const onTerms = vi.fn()
    const { unmount: unmount2 } = render(
      <PrivacyPolicyPage onBack={mockOnBack} onNavigateToTerms={onTerms} />,
    )
    fireEvent.click(screen.getAllByRole('button', { name: /condiciones del servicio/i })[0]!)
    expect(onTerms).toHaveBeenCalledTimes(1)
    unmount2()

    // Verify fenced code block, danger quote, warning quote, ordered list, and inline link branches
    vi.resetModules()
    vi.doMock('../content/privacyPolicyContent', () => ({
      PRIVACY_POLICY_MD: [
        '# Titulo',
        '## 1. Seccion',
        'Texto con **negrita**, `codigo` y [enlace](https://example.com).',
        '1. Item uno',
        '```',
        'const x = 1',
        '```',
        '> ⚠️ DECLARACIÓN EXPRESA de prueba',
        '```',
        'const y = 2',
        '```',
        '> 🚫 PROHIBICIÓN ESTRICTA de prueba',
        '> cita normal',
        '- Bullet',
        '```',
        'const z = 3',
        '```',
      ].join('\n'),
    }))
    try {
      const { PrivacyPolicyPage: MockedPrivacy } = await import('./PrivacyPolicyPage')
      render(<MockedPrivacy onBack={mockOnBack} />)
      expect(screen.getByText('const x = 1')).toBeInTheDocument()
      expect(screen.getByRole('link', { name: 'enlace' })).toHaveAttribute(
        'href',
        'https://example.com',
      )
      expect(screen.getByText(/DECLARACIÓN EXPRESA/i)).toBeInTheDocument()
      expect(screen.getByText(/PROHIBICIÓN ESTRICTA/i)).toBeInTheDocument()
    } finally {
      vi.doUnmock('../content/privacyPolicyContent')
      vi.resetModules()
    }
  })
})
