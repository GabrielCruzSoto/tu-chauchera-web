import { describe, it, expect, vi, beforeEach } from 'vitest'

const renderMock = vi.fn()
const createRootMock = vi.fn(() => ({ render: renderMock }))

vi.mock('react-dom/client', () => ({
  createRoot: createRootMock,
}))

vi.mock('./app/App', () => ({
  default: () => null,
}))

vi.mock('./index.css', () => ({}))

describe('main entrypoint', () => {
  beforeEach(() => {
    vi.resetModules()
    vi.clearAllMocks()
    document.body.innerHTML = ''
    delete (window as unknown as { __dev?: unknown }).__dev
  })

  it('throws when #root element is missing', async () => {
    await expect(import('./main')).rejects.toThrow(
      '[Tu Chauchera] Root element #root not found in DOM',
    )
    expect(createRootMock).not.toHaveBeenCalled()
  })

  it('mounts App into #root and exposes __dev.unlock in DEV mode', async () => {
    const root = document.createElement('div')
    root.id = 'root'
    document.body.appendChild(root)

    await import('./main')

    expect(createRootMock).toHaveBeenCalledWith(root)
    expect(renderMock).toHaveBeenCalledTimes(1)

    const dev = (window as unknown as { __dev?: { unlock: () => void } }).__dev
    expect(dev).toBeDefined()
    dev?.unlock()

    const { useAuthStore } = await import('./store/authSlice')
    expect(useAuthStore.getState().isAuthenticated).toBe(true)
    expect(useAuthStore.getState().isUnlocked).toBe(true)
    expect(useAuthStore.getState().user?.email).toBe('gabriel@tuchauchera.cl')
  })
})
